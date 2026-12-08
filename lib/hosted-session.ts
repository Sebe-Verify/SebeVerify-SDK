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

/**
 * Mock mode fakes the whole backend: photos go to an in-memory store and the
 * page says "submitted". It is only for trying the UI locally. In a real
 * deployment a link without a session must show an error instead, or the
 * user would think they were verified when nothing was sent.
 *
 * On in `next dev`. Elsewhere only with NEXT_PUBLIC_ENABLE_MOCK_MODE=true.
 * The env values are read literally so Next.js can inline them in the browser.
 */
export function isMockModeAllowed(
  env: { nodeEnv?: string; flag?: string } = {
    nodeEnv: process.env.NODE_ENV,
    flag: process.env.NEXT_PUBLIC_ENABLE_MOCK_MODE,
  },
): boolean {
  return env.nodeEnv === "development" || env.flag === "true";
}

/** True when the page can't run: no usable session and mock mode is off. */
export function isInvalidLink(auth: HostedAuth, mockModeAllowed: boolean): boolean {
  return auth.kind === "none" && !mockModeAllowed;
}

/** What the laptop page learns while the phone does the work. */
export type SessionProgress = {
  /** True once the phone has sent the photos. */
  submitted: boolean;
  sessionStatus: "ACTIVE" | "EXPIRED" | "EXHAUSTED";
};

/**
 * The request that asks the API whether the phone has sent the photos.
 * Null when there is no session token (mock mode): then there is nothing
 * to ask.
 */
export function sessionProgressRequest(
  backendUrl: string,
  auth: HostedAuth,
): { url: string; headers: Record<string, string> } | null {
  if (auth.kind !== "session-token") return null;
  const base = backendUrl.replace(/\/+$/, "");
  return {
    url: `${base}/projects/${encodeURIComponent(auth.projectId)}/verification/session/progress`,
    headers: uploadAuthHeaders(auth),
  };
}

/** Reads the API's answer. Null when it is not the shape we expect. */
export function parseSessionProgress(body: unknown): SessionProgress | null {
  if (!body || typeof body !== "object") return null;
  const { submitted, session_status } = body as Record<string, unknown>;
  if (typeof submitted !== "boolean") return null;
  if (session_status !== "ACTIVE" && session_status !== "EXPIRED" && session_status !== "EXHAUSTED") {
    return null;
  }
  return { submitted, sessionStatus: session_status };
}

/** Face moves the server can ask for (SERVER_LIVENESS_PLAN.md §5). */
export type ServerMove = "turn_left" | "turn_right" | "blink" | "smile";

const SERVER_MOVES: readonly ServerMove[] = ["turn_left", "turn_right", "blink", "smile"];

/**
 * Moves the server picked for one selfie. The page shows them in this order,
 * takes one photo per move and sends `id` with the upload. The server checks
 * the photos against the moves; the browser only coaches.
 */
export type LivenessChallenge = {
  id: string;
  moves: ServerMove[];
  expiresAt: string;
};

/** The request that asks the API for a liveness challenge. Null in mock mode. */
export function livenessChallengeRequest(
  backendUrl: string,
  auth: HostedAuth,
): { url: string; headers: Record<string, string> } | null {
  if (auth.kind !== "session-token") return null;
  const base = backendUrl.replace(/\/+$/, "");
  return {
    url: `${base}/projects/${encodeURIComponent(auth.projectId)}/verification/session/liveness-challenge`,
    headers: uploadAuthHeaders(auth),
  };
}

/** Reads the API's answer. Null when it is not the shape we expect. */
export function parseLivenessChallenge(body: unknown): LivenessChallenge | null {
  if (!body || typeof body !== "object") return null;
  const { challenge_id, moves, expires_at } = body as Record<string, unknown>;
  if (typeof challenge_id !== "string" || !challenge_id) return null;
  if (typeof expires_at !== "string") return null;
  if (!Array.isArray(moves) || moves.length === 0) return null;
  if (!moves.every((m): m is ServerMove => SERVER_MOVES.includes(m as ServerMove))) return null;
  return { id: challenge_id, moves, expiresAt: expires_at };
}

/**
 * True when the upload was refused because of the liveness challenge
 * (expired, already used, replaced, or missing). The fix is to redo the
 * selfie with a new challenge, not to send the same photos again.
 * Matches the API's messages in services/liveness_challenge.py.
 */
export function isLivenessChallengeError(status: number, detail: string): boolean {
  if (![400, 409, 410].includes(status)) return false;
  const text = detail.toLowerCase();
  return text.includes("liveness challenge") || text.includes("one liveness photo per move");
}

/** Files the upload must contain (the API's `required_inputs`). */
export interface RequiredInputs {
  documentImage: boolean;
  documentImageBack: boolean;
  personImage: boolean;
  livenessImagesMin: number;
}

/**
 * What this session asks of the user, from GET .../verification/session.
 * The server fixes the checks when the merchant starts the session; the
 * page only follows them, so editing the page can't skip a check.
 */
export interface SessionPlan {
  /** document_ocr, face_match, liveness. */
  checks: string[];
  /** id_extraction, face_verification, full_kyc, liveness, or null. */
  bundle: string | null;
  /** Null when no check reads an ID (liveness only), or not fixed yet (mock). */
  documentType: UiDocumentType | null;
  requiredInputs: RequiredInputs;
}

/** GET request for the session's plan. Null in mock mode. */
export function sessionPlanRequest(
  backendUrl: string,
  auth: HostedAuth,
): { url: string; headers: Record<string, string> } | null {
  if (auth.kind !== "session-token") return null;
  const base = backendUrl.replace(/\/+$/, "");
  return {
    url: `${base}/projects/${encodeURIComponent(auth.projectId)}/verification/session`,
    headers: uploadAuthHeaders(auth),
  };
}

const KNOWN_CHECKS = ["document_ocr", "face_match", "liveness"];

/** Reads the API's answer. Null when it is not the shape we expect. */
export function parseSessionPlan(body: unknown): SessionPlan | null {
  if (!body || typeof body !== "object") return null;
  const { checks, bundle, document_type, required_inputs } = body as Record<string, unknown>;
  if (!Array.isArray(checks) || checks.length === 0) return null;
  if (!checks.every((c) => typeof c === "string" && KNOWN_CHECKS.includes(c))) return null;
  if (!required_inputs || typeof required_inputs !== "object") return null;
  const r = required_inputs as Record<string, unknown>;
  if (
    typeof r.document_image !== "boolean" ||
    typeof r.document_image_back !== "boolean" ||
    typeof r.person_image !== "boolean" ||
    typeof r.liveness_images_min !== "number"
  ) {
    return null;
  }
  return {
    checks: checks as string[],
    bundle: typeof bundle === "string" ? bundle : null,
    documentType: typeof document_type === "string" ? parseDocumentType(document_type) : null,
    requiredInputs: {
      documentImage: r.document_image,
      documentImageBack: r.document_image_back,
      personImage: r.person_image,
      livenessImagesMin: r.liveness_images_min,
    },
  };
}

/**
 * Mock mode only (local development): a plan from `?checks=liveness` or
 * `?checks=document_ocr,face_match,liveness`, so each product's steps can
 * be tried without a server. Null when the param is missing or wrong.
 * The document type is picked by the user later, so the back of the card
 * is decided then (see needsBack in flow-steps.ts).
 */
export function mockSessionPlan(checksParam: string | null | undefined): SessionPlan | null {
  const checks = (checksParam ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  if (checks.length === 0 || !checks.every((c) => KNOWN_CHECKS.includes(c))) return null;
  const has = (c: string) => checks.includes(c);
  const ordered = KNOWN_CHECKS.filter(has);
  return {
    checks: ordered,
    bundle: null,
    documentType: null,
    requiredInputs: {
      documentImage: has("document_ocr") || has("face_match"),
      documentImageBack: false,
      personImage: has("face_match") || has("liveness"),
      livenessImagesMin: has("liveness") ? 3 : 0,
    },
  };
}
