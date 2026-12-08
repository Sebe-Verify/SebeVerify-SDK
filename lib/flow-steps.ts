/**
 * Which screens the hosted page shows, in which order, for the session's
 * checks (SELECTABLE_CHECKS_PLAN.md §4.9).
 *
 * - Full KYC: intro, ID (pick, prepare, front, back, review), selfie, send.
 * - ID Data Extraction: intro, ID, send. No front camera, no selfie.
 * - Face Verification: intro, ID (front only), selfie, send.
 * - Liveness: intro, selfie, send. No ID.
 *
 * With no plan (mock mode, or an older API that has no session lookup) the
 * page runs full KYC, as before.
 *
 * Kept free of React so it can be unit tested with plain Node.
 */

import type { SessionPlan, UiDocumentType } from "./hosted-session";

export type FlowStep =
  | "intro"
  | "doc-select"
  | "id-camera-prep"
  | "id-front"
  | "id-back"
  | "review"
  | "selfie"
  | "submitting"
  | "submitted";

export function needsId(plan: SessionPlan | null): boolean {
  return plan ? plan.requiredInputs.documentImage : true;
}

export function needsSelfie(plan: SessionPlan | null): boolean {
  return plan ? plan.requiredInputs.personImage : true;
}

/** A selfie-only check (liveness): the intro already shows the selfie tips,
 *  so its button opens the camera and the selfie briefing is skipped. */
export function introOpensCamera(plan: SessionPlan | null): boolean {
  return !needsId(plan) && needsSelfie(plan);
}

/** True when the back of the ID card must be photographed. */
export function needsBack(plan: SessionPlan | null, documentType: UiDocumentType | null): boolean {
  if (!needsId(plan)) return false;
  // No plan: full KYC, which reads the back of a national ID.
  if (!plan) return documentType !== "passport";
  // The server fixed the document type, so its answer is exact.
  if (plan.documentType) return plan.requiredInputs.documentImageBack;
  // Mock plan: only the ID reading check uses the back.
  return plan.checks.includes("document_ocr") && documentType === "national_id";
}

export function flowSteps(
  plan: SessionPlan | null,
  documentType: UiDocumentType | null,
): FlowStep[] {
  const steps: FlowStep[] = ["intro"];
  if (needsId(plan)) {
    steps.push("doc-select", "id-camera-prep", "id-front");
    if (needsBack(plan, documentType)) steps.push("id-back");
    steps.push("review");
  }
  if (needsSelfie(plan)) steps.push("selfie");
  steps.push("submitting", "submitted");
  return steps;
}

/** The screen after `current`, or null at the end or for a screen not in this flow. */
export function nextStep(
  current: string,
  plan: SessionPlan | null,
  documentType: UiDocumentType | null,
): FlowStep | null {
  const steps = flowSteps(plan, documentType);
  const i = steps.indexOf(current as FlowStep);
  return i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
}

/** The screen before `current`, or null on the first screen. */
export function previousStep(
  current: string,
  plan: SessionPlan | null,
  documentType: UiDocumentType | null,
): FlowStep | null {
  const steps = flowSteps(plan, documentType);
  const i = steps.indexOf(current as FlowStep);
  return i > 0 ? steps[i - 1] : null;
}

export type StepGroup = "ID" | "Selfie" | "Send";

const GROUP_OF: Partial<Record<FlowStep, StepGroup>> = {
  "doc-select": "ID",
  "id-camera-prep": "ID",
  "id-front": "ID",
  "id-back": "ID",
  review: "ID",
  selfie: "Selfie",
  submitting: "Send",
};

/** The breadcrumb names at the top of the page, for this session. */
export function stepGroups(plan: SessionPlan | null): StepGroup[] {
  const groups: StepGroup[] = [];
  if (needsId(plan)) groups.push("ID");
  if (needsSelfie(plan)) groups.push("Selfie");
  groups.push("Send");
  return groups;
}

export function groupOf(step: string): StepGroup | null {
  return GROUP_OF[step as FlowStep] ?? null;
}

export interface IntroContent {
  title: string;
  lede: string;
  showId: boolean;
  showSelfie: boolean;
  duration: string;
  /** Names exactly what is collected and why. */
  consent: string;
}

/** Intro screen text for this session. */
export function introFor(plan: SessionPlan | null): IntroContent {
  const id = needsId(plan);
  const selfie = needsSelfie(plan);
  if (id && selfie) {
    return {
      title: "Let's verify your identity",
      lede: "Have your ID ready, then follow the steps.",
      showId: true,
      showSelfie: true,
      duration: "About 2 minutes",
      consent:
        "By continuing, you agree that SebeVerify may process images of your ID and face to verify your identity.",
    };
  }
  if (id) {
    return {
      title: "Let's scan your ID",
      lede: "Have your ID ready, then follow the steps.",
      showId: true,
      showSelfie: false,
      duration: "About 1 minute",
      consent:
        "By continuing, you agree that SebeVerify may process images of your ID to read the details on it.",
    };
  }
  return {
    title: "Take a quick selfie",
    lede: "Follow the moves on screen. No ID needed.",
    showId: false,
    showSelfie: true,
    duration: "Under a minute",
    consent:
      "By continuing, you agree that SebeVerify may process images of your face to check that a real person is taking part.",
  };
}

/** Text above the selfie camera. */
export function selfieIntroFor(plan: SessionPlan | null): { title: string; lede: string } {
  const compares = plan ? plan.checks.includes("face_match") : true;
  return {
    title: needsId(plan) ? "Now, a quick selfie" : "A quick selfie",
    lede: compares ? "We'll match it to the photo on your ID." : "We'll check it's a real person.",
  };
}

/** The laptop page that sends the user to their phone. */
export function handoffFor(plan: SessionPlan | null): {
  lede: string;
  steps: { kind: "scan" | "id" | "selfie"; text: string }[];
} {
  const id = needsId(plan);
  const selfie = needsSelfie(plan);
  const steps: { kind: "scan" | "id" | "selfie"; text: string }[] = [
    { kind: "scan", text: "Scan the code with your phone" },
  ];
  if (id) steps.push({ kind: "id", text: "Take photos of your ID" });
  if (selfie) steps.push({ kind: "selfie", text: "Take a quick selfie" });
  return {
    lede: id ? "Your phone takes sharper photos of your ID." : "Your phone's front camera takes a clearer selfie.",
    steps,
  };
}
