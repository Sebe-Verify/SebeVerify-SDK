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
declare class SebeVerifySDK {
    private config;
    private eventListeners;
    private sessionId;
    private modalElement;
    private webAppUrl;
    constructor(config: SebeVerifyConfig);
    on(event: EventType, callback: EventCallback): this;
    off(event: EventType, callback: EventCallback): this;
    private emit;
    private buildVerificationUrl;
    private createModal;
    private closeModal;
    private isMobile;
    /**
     * Opens the verification flow for a session your server made with
     * `createVerificationSession()`.
     */
    start(session: VerificationSessionHandle): Promise<void>;
    destroy(): void;
}
export default function init(config: SebeVerifyConfig): SebeVerifySDK;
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
export declare function createVerificationSession(config: CreateVerificationSessionOptions): Promise<CreateVerificationSessionResult>;
