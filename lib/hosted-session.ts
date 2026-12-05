/**
 * How the hosted verification page talks to the SebeVerify API.
 *
 * Kept free of React and Next.js imports so it can be unit tested with
 * plain Node (see hosted-session.test.ts).
 */

/** Document type values the API uses. */
export type BackendDocumentType = "national-id" | "passport";

/** Document type values the hosted page UI uses. */
export type UiDocumentType = "national_id" | "passport";

/**
 * How the hosted page can call the API.
 *
 * - `session-token`: the merchant's server started the session and gave us a
 *   short-lived token for it. The page never sees the merchant's API key.
 * - `none`: no session token, so the page runs in local mock mode.
 */
export type HostedAuth =
  | {
      kind: "session-token";
      projectId: string;
      sessionId: string;
      clientToken: string;
    }
  | { kind: "none" };

export function parseHostedAuth(input: {
  projectId?: string | null;
  sessionId?: string | null;
  clientToken?: string | null;
}): HostedAuth {
  const projectId = input.projectId?.trim();
  if (!projectId) return { kind: "none" };

  const clientToken = input.clientToken?.trim();
  const sessionId = input.sessionId?.trim();
  // A token is tied to one session, so it is useless without the session ID.
  if (clientToken && sessionId) {
    return { kind: "session-token", projectId, sessionId, clientToken };
  }

  return { kind: "none" };
}

/** Headers that prove who is uploading the images. */
export function uploadAuthHeaders(auth: HostedAuth): Record<string, string> {
  return auth.kind === "session-token" ? { "X-Session-Token": auth.clientToken } : {};
}

/** Reads a document type from a URL. Accepts both spellings. */
export function parseDocumentType(value: string | null | undefined): UiDocumentType | null {
  switch (value?.trim().toLowerCase()) {
    case "national-id":
    case "national_id":
      return "national_id";
    case "passport":
      return "passport";
    default:
      return null;
  }
}

export function toBackendDocumentType(type: UiDocumentType): BackendDocumentType {
  return type === "passport" ? "passport" : "national-id";
}

/** URL params that must never leave the page (analytics, logs, ...). */
const SECRET_PARAMS = ["clientToken"];

/** Returns the URL with secret params removed. Leaves bad URLs as they are. */
export function redactSecretParams(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  let changed = false;
  for (const name of SECRET_PARAMS) {
    if (parsed.searchParams.has(name)) {
      parsed.searchParams.delete(name);
      changed = true;
    }
  }
  return changed ? parsed.toString() : url;
}
