// Run with: pnpm test  (uses Node's built-in test runner)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  isInvalidLink,
  isLivenessChallengeError,
  isMockModeAllowed,
  livenessChallengeRequest,
  parseLivenessChallenge,
  parseDocumentType,
  parseHostedAuth,
  parseSessionProgress,
  redactSecretParams,
  sessionProgressRequest,
  toBackendDocumentType,
  uploadAuthHeaders,
} from "./hosted-session.ts";

describe("parseHostedAuth", () => {
  test("uses the session token when there is one", () => {
    const auth = parseHostedAuth({
      projectId: "p",
      sessionId: "s",
      clientToken: "t",
    });
    assert.deepEqual(auth, { kind: "session-token", projectId: "p", sessionId: "s", clientToken: "t" });
    assert.deepEqual(uploadAuthHeaders(auth), { "X-Session-Token": "t" });
  });

  test("a token without a session ID is not enough", () => {
    assert.equal(parseHostedAuth({ projectId: "p", clientToken: "t" }).kind, "none");
  });

  test("no project means mock mode", () => {
    assert.equal(parseHostedAuth({ clientToken: "t", sessionId: "s" }).kind, "none");
    assert.deepEqual(uploadAuthHeaders({ kind: "none" }), {});
  });
});

describe("document types", () => {
  test("reads both spellings", () => {
    assert.equal(parseDocumentType("national-id"), "national_id");
    assert.equal(parseDocumentType("national_id"), "national_id");
    assert.equal(parseDocumentType("Passport"), "passport");
    assert.equal(parseDocumentType("driver"), null);
    assert.equal(parseDocumentType(null), null);
  });

  test("maps to the API values", () => {
    assert.equal(toBackendDocumentType("national_id"), "national-id");
    assert.equal(toBackendDocumentType("passport"), "passport");
  });
});

describe("redactSecretParams", () => {
  test("drops the token, keeps the rest", () => {
    const out = redactSecretParams(
      "https://v.test/s?projectId=p&clientToken=t&returnUrl=x",
    );
    assert.equal(out, "https://v.test/s?projectId=p&returnUrl=x");
  });

  test("leaves other URLs alone", () => {
    assert.equal(redactSecretParams("https://v.test/a?b=1"), "https://v.test/a?b=1");
    assert.equal(redactSecretParams("not a url"), "not a url");
  });
});

describe("mock mode", () => {
  test("is on in next dev", () => {
    assert.equal(isMockModeAllowed({ nodeEnv: "development" }), true);
  });

  test("is off in a production build unless the flag is set", () => {
    assert.equal(isMockModeAllowed({ nodeEnv: "production" }), false);
    assert.equal(isMockModeAllowed({ nodeEnv: "production", flag: "1" }), false);
    assert.equal(isMockModeAllowed({ nodeEnv: "production", flag: "true" }), true);
  });
});

describe("isInvalidLink", () => {
  const token = parseHostedAuth({ projectId: "p", sessionId: "s", clientToken: "t" });
  const none = parseHostedAuth({ projectId: "p", sessionId: "s" });

  test("a link without a session token is invalid when mock mode is off", () => {
    assert.equal(isInvalidLink(none, false), true);
  });

  test("a link without a session token runs in mock mode when it is on", () => {
    assert.equal(isInvalidLink(none, true), false);
  });

  test("a link with a session token is always fine", () => {
    assert.equal(isInvalidLink(token, false), false);
    assert.equal(isInvalidLink(token, true), false);
  });
});

describe("session progress", () => {
  const auth = parseHostedAuth({ projectId: "p 1", sessionId: "s", clientToken: "t" });

  test("asks the API with the session token only", () => {
    assert.deepEqual(sessionProgressRequest("https://api.example.com/", auth), {
      url: "https://api.example.com/projects/p%201/verification/session/progress",
      headers: { "X-Session-Token": "t" },
    });
  });

  test("mock mode has nothing to ask", () => {
    assert.equal(sessionProgressRequest("https://api.example.com", { kind: "none" }), null);
  });

  test("reads the answer", () => {
    assert.deepEqual(parseSessionProgress({ submitted: true, session_status: "ACTIVE" }), {
      submitted: true,
      sessionStatus: "ACTIVE",
    });
    assert.equal(parseSessionProgress({ submitted: "yes", session_status: "ACTIVE" }), null);
    assert.equal(parseSessionProgress({ submitted: false, session_status: "DONE" }), null);
    assert.equal(parseSessionProgress(null), null);
  });
});

describe("liveness challenge", () => {
  const auth = parseHostedAuth({ projectId: "p 1", sessionId: "s", clientToken: "t" });

  test("asks the API with the session token", () => {
    assert.deepEqual(livenessChallengeRequest("https://api.example.com/", auth), {
      url: "https://api.example.com/projects/p%201/verification/session/liveness-challenge",
      headers: { "X-Session-Token": "t" },
    });
  });

  test("mock mode has nothing to ask", () => {
    assert.equal(livenessChallengeRequest("https://api.example.com", { kind: "none" }), null);
  });

  test("reads a good answer", () => {
    assert.deepEqual(
      parseLivenessChallenge({
        challenge_id: "c1",
        moves: ["blink", "turn_left", "smile"],
        expires_at: "2026-12-08T10:00:00Z",
      }),
      { id: "c1", moves: ["blink", "turn_left", "smile"], expiresAt: "2026-12-08T10:00:00Z" },
    );
  });

  test("refuses a bad answer", () => {
    assert.equal(parseLivenessChallenge(null), null);
    assert.equal(parseLivenessChallenge({ challenge_id: "c1", moves: [], expires_at: "x" }), null);
    assert.equal(parseLivenessChallenge({ challenge_id: "c1", moves: ["wink"], expires_at: "x" }), null);
    assert.equal(parseLivenessChallenge({ moves: ["blink"], expires_at: "x" }), null);
  });

  test("knows when the challenge is the problem", () => {
    assert.equal(
      isLivenessChallengeError(410, "The liveness challenge has expired. Ask for a new one and redo the face moves."),
      true,
    );
    assert.equal(isLivenessChallengeError(409, "This liveness challenge was already used."), true);
    assert.equal(isLivenessChallengeError(400, "Send exactly one liveness photo per move in the challenge."), true);
    assert.equal(isLivenessChallengeError(410, "Verification session expired"), false);
    assert.equal(isLivenessChallengeError(500, "liveness challenge"), false);
  });
});
