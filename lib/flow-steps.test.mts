// Run with: pnpm test  (uses Node's built-in test runner)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  flowSteps,
  groupOf,
  introFor,
  needsBack,
  nextStep,
  previousStep,
  stepGroups,
} from "./flow-steps.ts";
import { mockSessionPlan, parseSessionPlan, type SessionPlan } from "./hosted-session.ts";

function plan(
  checks: string[],
  documentType: "national_id" | "passport" | null,
  inputs: Partial<SessionPlan["requiredInputs"]> = {},
): SessionPlan {
  const has = (c: string) => checks.includes(c);
  return {
    checks,
    bundle: null,
    documentType,
    requiredInputs: {
      documentImage: has("document_ocr") || has("face_match"),
      documentImageBack: has("document_ocr") && documentType === "national_id",
      personImage: has("face_match") || has("liveness"),
      livenessImagesMin: has("liveness") ? 3 : 0,
      ...inputs,
    },
  };
}

const FULL = ["document_ocr", "face_match", "liveness"];

describe("flowSteps", () => {
  test("no plan runs full KYC, as before", () => {
    assert.deepEqual(flowSteps(null, "national_id"), [
      "intro", "doc-select", "id-camera-prep", "id-front", "id-back", "review", "selfie", "submitting", "submitted",
    ]);
    assert.ok(!flowSteps(null, "passport").includes("id-back"));
  });

  test("liveness never asks for an ID", () => {
    assert.deepEqual(flowSteps(plan(["liveness"], null), null), [
      "intro", "selfie", "submitting", "submitted",
    ]);
  });

  test("ID only has no selfie", () => {
    assert.deepEqual(flowSteps(plan(["document_ocr"], "national_id"), "national_id"), [
      "intro", "doc-select", "id-camera-prep", "id-front", "id-back", "review", "submitting", "submitted",
    ]);
  });

  test("face verification takes the front of a national ID only", () => {
    const steps = flowSteps(plan(["face_match", "liveness"], "national_id"), "national_id");
    assert.ok(!steps.includes("id-back"));
    assert.ok(steps.includes("selfie"));
  });

  test("full KYC with a national ID takes the back", () => {
    assert.ok(flowSteps(plan(FULL, "national_id"), "national_id").includes("id-back"));
    assert.ok(!flowSteps(plan(FULL, "passport"), "passport").includes("id-back"));
  });
});

describe("next and previous", () => {
  test("liveness goes from the intro straight to the selfie and back", () => {
    const p = plan(["liveness"], null);
    assert.equal(nextStep("intro", p, null), "selfie");
    assert.equal(previousStep("selfie", p, null), "intro");
  });

  test("ID only sends the photos after the review", () => {
    assert.equal(nextStep("review", plan(["document_ocr"], "passport"), "passport"), "submitting");
  });

  test("a passport skips the back both ways", () => {
    assert.equal(nextStep("id-front", null, "passport"), "review");
    assert.equal(previousStep("review", null, "passport"), "id-front");
    assert.equal(nextStep("id-front", null, "national_id"), "id-back");
  });

  test("nothing before the intro, nothing after the end", () => {
    assert.equal(previousStep("intro", null, null), null);
    assert.equal(nextStep("submitted", null, null), null);
    assert.equal(nextStep("error", null, null), null);
  });
});

describe("needsBack with a mock plan", () => {
  test("only when the ID is read and it is a national ID", () => {
    const mock = mockSessionPlan("document_ocr");
    assert.equal(needsBack(mock, "national_id"), true);
    assert.equal(needsBack(mock, "passport"), false);
    assert.equal(needsBack(mockSessionPlan("face_match,liveness"), "national_id"), false);
  });
});

describe("step groups", () => {
  test("follow the checks", () => {
    assert.deepEqual(stepGroups(null), ["ID", "Selfie", "Send"]);
    assert.deepEqual(stepGroups(plan(["liveness"], null)), ["Selfie", "Send"]);
    assert.deepEqual(stepGroups(plan(["document_ocr"], "passport")), ["ID", "Send"]);
    assert.equal(groupOf("review"), "ID");
    assert.equal(groupOf("intro"), null);
  });
});

describe("introFor", () => {
  test("names only what is collected", () => {
    assert.match(introFor(null).consent, /ID and face/);
    const id = introFor(plan(["document_ocr"], "passport"));
    assert.equal(id.showId, true);
    assert.doesNotMatch(id.consent, /face/);
    assert.doesNotMatch(id.lede, /selfie/);
    const live = introFor(plan(["liveness"], null));
    assert.equal(live.showId, false);
    assert.doesNotMatch(live.consent, /ID/);
    assert.doesNotMatch(live.title, /ID/);
    assert.equal(introFor(null).showSelfie, true);
  });
});

describe("parseSessionPlan", () => {
  test("reads the API's answer", () => {
    const parsed = parseSessionPlan({
      session_id: "s",
      checks: ["liveness"],
      bundle: "liveness",
      document_type: null,
      required_inputs: {
        document_image: false,
        document_image_back: false,
        person_image: true,
        liveness_images_min: 3,
      },
    });
    assert.deepEqual(parsed, {
      checks: ["liveness"],
      bundle: "liveness",
      documentType: null,
      requiredInputs: {
        documentImage: false,
        documentImageBack: false,
        personImage: true,
        livenessImagesMin: 3,
      },
    });
    const id = parseSessionPlan({
      checks: ["document_ocr"],
      document_type: "national-id",
      required_inputs: {
        document_image: true,
        document_image_back: true,
        person_image: false,
        liveness_images_min: 0,
      },
    });
    assert.equal(id?.documentType, "national_id");
  });

  test("refuses other shapes", () => {
    assert.equal(parseSessionPlan(null), null);
    assert.equal(parseSessionPlan({ checks: [] }), null);
    assert.equal(parseSessionPlan({ checks: ["magic"], required_inputs: {} }), null);
    assert.equal(parseSessionPlan({ checks: ["liveness"], required_inputs: { document_image: "yes" } }), null);
  });

  test("mock plans come from ?checks=", () => {
    assert.equal(mockSessionPlan(null), null);
    assert.equal(mockSessionPlan("liveness,magic"), null);
    assert.deepEqual(mockSessionPlan(" liveness ")?.checks, ["liveness"]);
    assert.equal(mockSessionPlan("liveness")?.requiredInputs.documentImage, false);
  });
});

describe("introOpensCamera", () => {
  test("only when the selfie is the only step", async () => {
    const { introOpensCamera } = await import("./flow-steps.ts");
    assert.equal(introOpensCamera(plan(["liveness"], null)), true);
    assert.equal(introOpensCamera(plan(["face_match", "liveness"], "national_id")), false);
    assert.equal(introOpensCamera(plan(["document_ocr"], "passport")), false);
    assert.equal(introOpensCamera(null), false);
  });
});

describe("selfie and laptop text", () => {
  test("liveness never mentions an ID", async () => {
    const { handoffFor, selfieIntroFor } = await import("./flow-steps.ts");
    const live = plan(["liveness"], null);
    assert.doesNotMatch(selfieIntroFor(live).lede, /ID/);
    assert.equal(selfieIntroFor(live).title, "A quick selfie");
    assert.match(selfieIntroFor(null).lede, /photo on your ID/);
    const handoff = handoffFor(live);
    assert.deepEqual(handoff.steps.map((s) => s.kind), ["scan", "selfie"]);
    assert.doesNotMatch(handoff.lede, /ID/);
    assert.deepEqual(
      handoffFor(plan(["document_ocr"], "passport")).steps.map((s) => s.kind),
      ["scan", "id"],
    );
  });
});
