// Run with: pnpm test  (uses Node's built-in test runner; Node 22.18+ runs .ts directly)
import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import init, { createVerificationSession } from "./index.ts";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
  delete (globalThis as { window?: unknown }).window;
});

function mockFetch(handler: (url: string, init: RequestInit) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string | URL, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  }) as typeof fetch;
  return calls;
}

/** Makes start() take the phone path, which sets window.location.href. */
function fakePhone() {
  const win = { location: { href: "" } };
  (globalThis as { window?: unknown }).window = win;
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" },
    configurable: true,
  });
  return win;
}

const session = {
  sessionId: "11111111-2222-4333-8444-555555555555",
  clientToken: "tok.abc.def",
  documentType: "passport" as const,
};

describe("createVerificationSession (server side)", () => {
  test("returns sessionId, clientToken and documentType", async () => {
    const calls = mockFetch(() =>
      Response.json(
        {
          session_id: session.sessionId,
          client_token: session.clientToken,
          document_type: "passport",
          expires_at: "2026-12-05T15:00:00Z",
        },
        { status: 201 },
      ),
    );

    const result = await createVerificationSession({
      apiKey: "svk_secret",
      projectId: "proj-1",
      backendUrl: "http://api.test/",
      documentType: "passport",
    });

    assert.deepEqual(result, {
      sessionId: session.sessionId,
      clientToken: session.clientToken,
      documentType: "passport",
      expiresAt: "2026-12-05T15:00:00Z",
      backendUrl: "http://api.test",
      projectId: "proj-1",
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "http://api.test/projects/proj-1/verification/session/start");
    assert.equal((calls[0].init.headers as Record<string, string>)["X-API-Key"], "svk_secret");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { document_type: "passport" });
  });

  test("defaults to national-id", async () => {
    const calls = mockFetch(() =>
      Response.json({ session_id: "s", client_token: "t" }, { status: 201 }),
    );
    const result = await createVerificationSession({
      apiKey: "k",
      projectId: "p",
      backendUrl: "http://api.test",
    });
    assert.equal(result.documentType, "national-id");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { document_type: "national-id" });
  });

  test("fails clearly when the API sends no client_token", async () => {
    mockFetch(() => Response.json({ session_id: "s" }, { status: 201 }));
    await assert.rejects(
      createVerificationSession({ apiKey: "k", projectId: "p", backendUrl: "http://api.test" }),
      /did not return a client_token/,
    );
  });

  test("passes on the API error", async () => {
    mockFetch(() => Response.json({ detail: "Invalid API key" }, { status: 401 }));
    await assert.rejects(
      createVerificationSession({ apiKey: "bad", projectId: "p", backendUrl: "http://api.test" }),
      /Invalid API key \(401\)/,
    );
  });
});

describe("browser SDK", () => {
  const base = {
    projectId: "proj-1",
    redirectUrl: "https://shop.test/done",
    webAppUrl: "https://verify.test",
  };

  test("start(session) opens the page with the token and no API key", async () => {
    const win = fakePhone();
    await init(base).start(session);

    const url = new URL(win.location.href);
    assert.equal(url.origin + url.pathname, `https://verify.test/verify/${session.sessionId}`);
    assert.equal(url.searchParams.get("clientToken"), session.clientToken);
    assert.equal(url.searchParams.get("documentType"), "passport");
    assert.equal(url.searchParams.get("projectId"), "proj-1");
    assert.equal(url.searchParams.get("returnUrl"), "https://shop.test/done");
    assert.equal(url.searchParams.get("apiKey"), null);
  });

  test("start() without a session fails with a clear message", async () => {
    fakePhone();
    // Plain JS callers can still forget the session.
    const sdk = init(base) as unknown as { start(): Promise<void> };
    await assert.rejects(sdk.start(), /createVerificationSession/);
  });

  test("start(session) checks the session", async () => {
    fakePhone();
    const sdk = init(base);
    await assert.rejects(sdk.start({ ...session, clientToken: "" }), /clientToken is required/);
    await assert.rejects(
      sdk.start({ ...session, documentType: "driver" as never }),
      /documentType must be/,
    );
  });
});
