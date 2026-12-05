/**
 * SebeVerify Web SDK
 * Embeddable identity verification SDK for merchants.
 *
 * Safe flow (use this):
 *   1. On YOUR SERVER, call `createVerificationSession()` with your secret API
 *      key. It returns `sessionId`, `clientToken` and `documentType`.
 *   2. Send only those values to the browser.
 *   3. In the browser, call `init({ projectId, redirectUrl }).start(session)`.
 *
 * The browser never sees your API key. The client token works only for that
 * one session and expires with it.
 */

const DEFAULT_WEB_APP_URL = "https://sebe-verify-sdk.vercel.app";

export type VerificationDocumentType = "national-id" | "passport";

export interface SebeVerifyConfig {
  projectId: string;
  /** Where to send the user after verification finishes (absolute http/https URL) */
  redirectUrl: string;
  /** Override the SebeVerify-hosted web app URL (only needed for self-host / dev / staging) */
  webAppUrl?: string;
}

export interface SebeVerifyResult {
  sessionId: string;
  status: "submitted" | "failed" | "cancelled" | "pending";
  submissionData?: {
    documentType: string;
    submittedAt: string;
    message: string;
  };
  requestId?: string;
}

/**
 * What `start()` needs from the session your server created with
 * `createVerificationSession()`. You can pass that whole result: it holds no
 * secrets.
 */
export interface VerificationSessionHandle {
  sessionId: string;
  /** Short-lived token for this one session. Safe to give to the browser. */
  clientToken: string;
  /** The document type the session was started with. The user can't change it. */
  documentType: VerificationDocumentType;
}

type EventType = "started" | "mobile_opened" | "error" | "cancelled";
type EventCallback = (data?: SebeVerifyResult | Error) => void;

function assertAbsoluteHttpUrl(value: string, field: string): void {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw new Error(`${field} must be an absolute http(s) URL, got "${value}"`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error(`${field} must be an http(s) URL, got "${u.protocol}"`);
  }
}

type ModalElement = HTMLDivElement & { __cleanup?: () => void };

const STYLE_ID = "svsdk-styles";

const svg = (body: string, size = 20, stroke = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const ICON_X = svg('<path d="M18 6 6 18M6 6l12 12"/>', 18);
const ICON_SHIELD = svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>', 26, 1.75);
const ICON_ID = svg('<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16c.6-1.4 1.7-2 3-2s2.4.6 3 2M14 10h5M14 13h3"/>', 19, 1.75);
const ICON_FACE = svg('<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>', 19, 1.75);
const ICON_ARROW = svg('<path d="M5 12h14M12 5l7 7-7 7"/>', 18, 2.4);
const ICON_LOCK = svg('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', 12, 2);

/**
 * Scoped styles for the modal. Every selector is prefixed with .svsdk- so nothing leaks
 * into the merchant's page, and the host page's CSS is reset inside the dialog.
 * Uses the system font stack: no request to an external font service.
 */
function injectModalStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
.svsdk-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(14,19,34,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:svsdk-fade .2s ease-out both}
.svsdk-dialog,.svsdk-dialog *{box-sizing:border-box;margin:0;padding:0;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:normal;text-transform:none;line-height:normal}
.svsdk-dialog{position:relative;width:100%;max-width:400px;max-height:calc(100vh - 32px);overflow:auto;padding:32px 28px 20px;border-radius:24px;background:#fff;color:#0E1322;text-align:center;box-shadow:0 1px 2px rgba(14,19,34,.06),0 24px 48px -16px rgba(14,19,34,.35);animation:svsdk-in .28s cubic-bezier(.2,.8,.2,1) both}
.svsdk-close{position:absolute;top:14px;right:14px;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border:none;border-radius:50%;background:transparent;color:#636878;cursor:pointer;transition:background .15s,color .15s}
.svsdk-close:hover{background:#EFEEEA;color:#0E1322}
.svsdk-badge{display:flex;align-items:center;justify-content:center;width:56px;height:56px;margin:0 auto 18px;border-radius:16px;background:#fff;border:1px solid #E4E3DD;box-shadow:0 1px 0 rgba(14,19,34,.05),inset 0 -1px 0 rgba(14,19,34,.04);color:#0E1322}
.svsdk-title{font-size:22px;font-weight:650;letter-spacing:-.02em;line-height:1.2;margin-bottom:8px}
.svsdk-desc{font-size:15px;line-height:1.5;color:#636878;margin-bottom:22px}
.svsdk-list{list-style:none;text-align:left;border:1px solid #E4E3DD;border-radius:16px;margin-bottom:22px;overflow:hidden}
.svsdk-list li{display:flex;align-items:center;gap:12px;padding:12px 14px}
.svsdk-list li+li{border-top:1px solid #EDECE7}
.svsdk-list strong{display:block;font-size:14.5px;font-weight:600;color:#0E1322}
.svsdk-list small{display:block;margin-top:2px;font-size:13px;color:#636878}
.svsdk-tile{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:38px;height:38px;border-radius:11px;background:#fff;border:1px solid #E4E3DD;box-shadow:0 1px 0 rgba(14,19,34,.05),inset 0 -1px 0 rgba(14,19,34,.04);color:#0E1322}
.svsdk-cta{display:flex;align-items:center;justify-content:center;gap:8px;height:52px;border-radius:14px;background:#2C5BFF;color:#fff!important;text-decoration:none!important;font-size:16px;font-weight:600;box-shadow:0 1px 2px rgba(14,19,34,.14),inset 0 1px 0 rgba(255,255,255,.14);transition:background .15s,transform .12s}
.svsdk-cta span{display:flex}
.svsdk-cta:hover{background:#1A43E0}
.svsdk-cta:active{transform:scale(.985)}
.svsdk-secondary{display:block;width:100%;height:44px;margin-top:6px;border:none;border-radius:12px;background:transparent;color:#3F4456;font-size:15px;font-weight:500;cursor:pointer;transition:background .15s}
.svsdk-secondary:hover{background:#F3F3F0}
.svsdk-dialog :focus-visible{outline:2px solid #2C5BFF;outline-offset:2px}
.svsdk-foot{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:14px;padding-top:14px;border-top:1px solid #EDECE7;font-size:12px;color:#636878}
.svsdk-foot strong{font-weight:600}
@keyframes svsdk-fade{from{opacity:0}to{opacity:1}}
@keyframes svsdk-in{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.svsdk-overlay,.svsdk-dialog{animation:none}}
`;
  document.head.appendChild(style);
}

class SebeVerifySDK {
  private config: SebeVerifyConfig;
  private eventListeners: Map<EventType, EventCallback[]> = new Map();
  private sessionId: string | null = null;
  private modalElement: HTMLDivElement | null = null;
  private webAppUrl: string;

  constructor(config: SebeVerifyConfig) {
    if (!config.projectId) throw new Error("projectId is required");
    if (!config.redirectUrl) throw new Error("redirectUrl is required");
    assertAbsoluteHttpUrl(config.redirectUrl, "redirectUrl");

    const webAppUrl = config.webAppUrl || DEFAULT_WEB_APP_URL;
    assertAbsoluteHttpUrl(webAppUrl, "webAppUrl");

    this.config = config;
    this.webAppUrl = webAppUrl.replace(/\/$/, "");
  }

  on(event: EventType, callback: EventCallback): this {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback);
    return this;
  }

  off(event: EventType, callback: EventCallback): this {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) listeners.splice(index, 1);
    }
    return this;
  }

  private emit(event: EventType, data?: SebeVerifyResult | Error): void {
    const listeners = this.eventListeners.get(event) || [];
    listeners.forEach((callback) => {
      try {
        callback(data);
      } catch (e) {
        console.error(`Error in ${event} handler:`, e);
      }
    });
  }

  private buildVerificationUrl(session: VerificationSessionHandle): string {
    const qs = new URLSearchParams({
      returnUrl: this.config.redirectUrl,
      projectId: this.config.projectId,
      clientToken: session.clientToken,
      documentType: session.documentType,
    });
    return `${this.webAppUrl}/verify/${encodeURIComponent(session.sessionId)}?${qs.toString()}`;
  }

  private createModal(verificationUrl: string): void {
    if (this.modalElement) return;

    injectModalStyles();

    const overlay = document.createElement("div");
    overlay.className = "svsdk-overlay";

    const dialog = document.createElement("div");
    dialog.className = "svsdk-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "svsdk-title");
    dialog.setAttribute("aria-describedby", "svsdk-desc");

    dialog.innerHTML = `
      <button type="button" class="svsdk-close" aria-label="Close">${ICON_X}</button>
      <div class="svsdk-badge" aria-hidden="true">${ICON_SHIELD}</div>
      <h2 id="svsdk-title" class="svsdk-title">Verify your identity</h2>
      <p id="svsdk-desc" class="svsdk-desc">To continue, we need to confirm it's really you. It takes about 2 minutes.</p>
      <ul class="svsdk-list" aria-label="What you'll need">
        <li><span class="svsdk-tile" aria-hidden="true">${ICON_ID}</span><span><strong>Your ID document</strong><small>National ID card or passport</small></span></li>
        <li><span class="svsdk-tile" aria-hidden="true">${ICON_FACE}</span><span><strong>A quick selfie</strong><small>To match you with your ID</small></span></li>
      </ul>
      <a class="svsdk-cta">Continue<span aria-hidden="true">${ICON_ARROW}</span></a>
      <button type="button" class="svsdk-secondary">Not now</button>
      <p class="svsdk-foot">${ICON_LOCK}<span>Secured by <strong>SebeVerify</strong></span></p>
    `;

    // Set the URL as a property, never via innerHTML, so it can't inject markup
    const cta = dialog.querySelector<HTMLAnchorElement>(".svsdk-cta")!;
    cta.href = verificationUrl;
    const closeBtn = dialog.querySelector<HTMLButtonElement>(".svsdk-close")!;
    const cancelBtn = dialog.querySelector<HTMLButtonElement>(".svsdk-secondary")!;

    overlay.appendChild(dialog);

    const close = () => {
      this.closeModal();
      this.emit("cancelled");
    };

    closeBtn.addEventListener("click", close);
    cancelBtn.addEventListener("click", close);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });

    const focusables = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      // Keep keyboard focus inside the dialog
      if (e.key === "Tab") {
        const items = focusables();
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeydown);

    // Lock page scroll while open, and give focus back to the trigger afterwards
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    (overlay as ModalElement).__cleanup = () => {
      document.removeEventListener("keydown", onKeydown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
    };

    document.body.appendChild(overlay);
    this.modalElement = overlay;
    cta.focus({ preventScroll: true });
  }

  private closeModal(): void {
    if (!this.modalElement) return;
    const cleanup = (this.modalElement as ModalElement).__cleanup;
    if (cleanup) cleanup();
    this.modalElement.remove();
    this.modalElement = null;
  }

  private isMobile(): boolean {
    if (typeof window === "undefined") return false;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
  }

  /**
   * Opens the verification flow for a session your server made with
   * `createVerificationSession()`.
   */
  async start(session: VerificationSessionHandle): Promise<void> {
    try {
      if (!session) {
        throw new Error(
          "start() needs a session. Create one on your server with createVerificationSession() and pass it to start(session).",
        );
      }
      if (!session.sessionId) throw new Error("session.sessionId is required");
      if (!session.clientToken) throw new Error("session.clientToken is required");
      if (session.documentType !== "national-id" && session.documentType !== "passport") {
        throw new Error(
          `session.documentType must be "national-id" or "passport", got "${session.documentType}"`,
        );
      }

      this.emit("started");
      this.sessionId = session.sessionId;

      const verificationUrl = this.buildVerificationUrl(session);

      if (this.isMobile()) {
        window.location.href = verificationUrl;
        this.emit("mobile_opened");
        return;
      }

      this.createModal(verificationUrl);
    } catch (error) {
      this.closeModal();
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      this.emit("error", new Error(errorMessage));
      throw error;
    }
  }

  destroy(): void {
    this.closeModal();
    this.eventListeners.clear();
    this.sessionId = null;
  }
}

export default function init(config: SebeVerifyConfig): SebeVerifySDK {
  return new SebeVerifySDK(config);
}

export { SebeVerifySDK };

/**
 * SERVER ONLY. Starts a verification session for one end user.
 *
 * Call this from your own server (an API route, a controller), never from
 * browser code: it needs your secret API key. Then send the result to the
 * browser and pass it to `start(session)`. The result holds no secrets: the
 * `clientToken` only works for this one session and expires with it.
 *
 * ```ts
 * // On your server
 * const session = await createVerificationSession({
 *   apiKey: process.env.SEBEVERIFY_API_KEY!,
 *   projectId: process.env.SEBEVERIFY_PROJECT_ID!,
 *   backendUrl: "https://api.sebeverify.com",
 *   documentType: "national-id",
 * });
 * // Save session.sessionId next to your user, so you can match the webhook.
 * return Response.json(session);
 * ```
 */
export interface CreateVerificationSessionOptions {
  /** Your secret API key. Keep it on your server. */
  apiKey: string;
  projectId: string;
  /** SebeVerify API base URL. */
  backendUrl: string;
  /** Which document the user will show. Fixed for the whole session. Default: "national-id". */
  documentType?: VerificationDocumentType;
}

export interface CreateVerificationSessionResult extends VerificationSessionHandle {
  /** When the session (and its client token) stops working, as an ISO date. */
  expiresAt: string;
  backendUrl: string;
  projectId: string;
}

export async function createVerificationSession(
  config: CreateVerificationSessionOptions,
): Promise<CreateVerificationSessionResult> {
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    console.warn(
      "[SebeVerify] createVerificationSession() runs in a browser. It needs your secret API key, " +
        "so call it from your server and send only the result to the browser.",
    );
  }
  if (!config.apiKey) throw new Error("apiKey is required");
  if (!config.projectId) throw new Error("projectId is required");
  if (!config.backendUrl) throw new Error("backendUrl is required");

  const documentType: VerificationDocumentType = config.documentType || "national-id";
  const backendUrl = config.backendUrl.replace(/\/$/, "");
  const url = `${backendUrl}/projects/${encodeURIComponent(config.projectId)}/verification/session/start`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": config.apiKey,
    },
    body: JSON.stringify({ document_type: documentType }),
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ detail: "Failed to create verification session" }));
    const errorDetail =
      typeof error?.detail === "string"
        ? error.detail
        : JSON.stringify(error?.detail ?? error);
    throw new Error(
      `${errorDetail || "Failed to create verification session"} (${response.status})`,
    );
  }

  const data = (await response.json()) as {
    session_id: string;
    client_token?: string | null;
    document_type?: VerificationDocumentType;
    expires_at?: string;
  };

  if (!data.client_token) {
    throw new Error(
      "The SebeVerify API did not return a client_token. It is too old for this SDK version.",
    );
  }

  return {
    sessionId: data.session_id,
    clientToken: data.client_token,
    documentType: data.document_type ?? documentType,
    expiresAt: data.expires_at ?? "",
    backendUrl,
    projectId: config.projectId,
  };
}
