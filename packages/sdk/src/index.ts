/**
 * SebeVerify Web SDK
 * Embeddable identity verification SDK for merchants
 */

const DEFAULT_WEB_APP_URL = "https://sebe-verify-sdk.vercel.app";

export interface SebeVerifyConfig {
  apiKey: string;
  projectId: string;
  /** Where to send the user after verification finishes (absolute http/https URL) */
  redirectUrl: string;
  /** Override the SebeVerify-hosted web app URL (only needed for self-host / dev / staging) */
  webAppUrl?: string;
  /**
   * Absolute URL the SDK will POST `{ sessionId }` to before opening the
   * verification flow. Use this to register the session on your backend so
   * webhooks can be linked back to the current user. The request includes
   * browser cookies (credentials: "include"), so any session-cookie auth on
   * your endpoint works automatically.
   */
  registerSessionUrl?: string;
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

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // RFC4122 v4 fallback for browsers without crypto.randomUUID (Safari < 15.4)
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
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
    if (!config.apiKey) throw new Error("apiKey is required");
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

  private buildVerificationUrl(sessionId: string): string {
    const qs = new URLSearchParams({
      returnUrl: this.config.redirectUrl,
      projectId: this.config.projectId,
      apiKey: this.config.apiKey,
    });
    return `${this.webAppUrl}/verify/${sessionId}?${qs.toString()}`;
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

  async start(): Promise<void> {
    try {
      this.emit("started");

      const sessionId = generateUuid();
      this.sessionId = sessionId;

      if (this.config.registerSessionUrl) {
        const res = await fetch(this.config.registerSessionUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ sessionId }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(
            body.error ?? `Session registration failed (${res.status})`,
          );
        }
      }

      const verificationUrl = this.buildVerificationUrl(sessionId);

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
 * Optional server-side helper for Next.js API routes that want to bootstrap a
 * backend session before redirecting the user. Most merchants don't need this —
 * the embedded SDK handles session creation automatically.
 */
export interface CreateVerificationSessionOptions {
  apiKey: string;
  projectId: string;
  backendUrl: string;
  documentType?: string;
  documentId?: string;
}

export interface CreateVerificationSessionResult {
  sessionId: string;
  backendUrl: string;
  projectId: string;
}

export async function createVerificationSession(
  config: CreateVerificationSessionOptions,
): Promise<CreateVerificationSessionResult> {
  const documentType = config.documentType || "national-id";
  const documentId =
    config.documentId ||
    `user_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

  const url = `${config.backendUrl}/projects/${config.projectId}/verification/session/start`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": config.apiKey,
    },
    body: JSON.stringify({
      document_type: documentType,
      document_id: documentId,
    }),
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

  const data = (await response.json()) as { session_id: string };

  return {
    sessionId: data.session_id,
    backendUrl: config.backendUrl,
    projectId: config.projectId,
  };
}
