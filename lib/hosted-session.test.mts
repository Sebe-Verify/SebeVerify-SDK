// Run with: pnpm test  (uses Node's built-in test runner)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  parseDocumentType,
  parseHostedAuth,
  redactSecretParams,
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
      "https://v.test/verify/s?projectId=p&clientToken=t&returnUrl=x",
    );
    assert.equal(out, "https://v.test/verify/s?projectId=p&returnUrl=x");
  });

  test("leaves other URLs alone", () => {
    assert.equal(redactSecretParams("https://v.test/a?b=1"), "https://v.test/a?b=1");
    assert.equal(redactSecretParams("not a url"), "not a url");
  });
});
