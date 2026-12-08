import { create } from "zustand";
import {
  apiCompleteMockSession,
  apiUpdateMockSession,
  isMockSessionId,
} from "@/lib/mock-api-client";
import {
  isInvalidLink,
  isLivenessChallengeError,
  isMockModeAllowed,
  parseHostedAuth,
  toBackendDocumentType,
  uploadAuthHeaders,
  type LivenessChallenge,
  type SessionPlan,
} from "@/lib/hosted-session";
import { needsBack, needsId, needsSelfie, nextStep, previousStep } from "@/lib/flow-steps";

export type VerificationStep =
  | "intro"
  | "doc-select"
  | "id-camera-prep"
  | "id-front"
  | "id-back"
  | "review"
  | "selfie"
  | "submitting"
  | "submitted"
  | "error"
  // The link has no usable session (and mock mode is off), so nothing can be sent.
  | "invalid-link";

export type DocumentType = "passport" | "national_id";

export interface VerificationData {
  sessionId: string | null;
  documentType: DocumentType | null;
  frontImage: string | null;
  backImage: string | null;
  selfieImage: string | null;
  livenessImages: string[];
  submittedAt: string | null;
}

interface VerificationState {
  sessionId: string | null;
  currentStep: VerificationStep;
  documentType: DocumentType | null;
  frontImage: string | null;
  backImage: string | null;
  selfieImage: string | null;
  livenessImages: string[];
  // The face moves the server picked for this selfie. Its id goes with the
  // upload, so the server can check the photos against the moves.
  livenessChallenge: LivenessChallenge | null;
  // Shown on the selfie screen when the face moves must be done again.
  selfieNotice: string | null;
  // The checks this session runs and the photos they need, from the API.
  // Null: full KYC (mock mode, or an API without the session lookup).
  sessionPlan: SessionPlan | null;
  // True until the page knows the plan (from the API, mock mode, or a failed
  // lookup). Screens that depend on it show a placeholder meanwhile, so they
  // never show full KYC first and then switch.
  sessionPlanLoading: boolean;
  submittedAt: string | null;
  errorMessage: string | null;
  errorDebug: string | null;

  // Prevents duplicate submissions (double-tap, fast retries)
  isSubmitting: boolean;

  // SDK config (set from verify page query params)
  projectId: string | null;
  // Short-lived token for this one session, made by the merchant's server.
  // Sent as X-Session-Token on upload.
  clientToken: string | null;
  // Set when the merchant's server started the session: the API fixed the
  // document type then, so the user can't pick another one.
  lockedDocumentType: DocumentType | null;

  // Set once when doc type is selected; sent with the upload
  documentId: string | null;
  // session_id returned by backend /verification/session/start
  backendSessionId: string | null;
  // request_id returned by backend /verification/image (used for status polling)
  requestId: string | null;

  setSessionId: (id: string) => void;
  setStep: (step: VerificationStep) => void;
  setDocumentType: (type: DocumentType) => void;
  setDocumentId: (id: string) => void;
  setFrontImage: (image: string) => void;
  setBackImage: (image: string) => void;
  setSelfieImage: (image: string) => void;
  setLivenessImages: (images: string[]) => void;
  setLivenessChallenge: (challenge: LivenessChallenge | null) => void;
  setSelfieNotice: (notice: string | null) => void;
  setSessionPlan: (plan: SessionPlan | null) => void;
  setSessionPlanLoading: (loading: boolean) => void;
  /** Go to the next screen for this session's checks. Sends the photos after the last one. */
  goNext: () => void;
  setError: (message: string) => void;
  setApiConfig: (config: {
    projectId?: string;
    clientToken?: string;
    lockedDocumentType?: DocumentType | null;
  }) => void;
  getVerificationData: () => VerificationData;
  submitVerification: () => Promise<void>;
  retrySubmission: () => void;
  reset: () => void;
  resetFlow: () => void;
  goBack: () => void;
}

// Module-level abort controller so in-flight fetches and polling are cancelled
// whenever the user navigates away or a new submission starts.
let submissionAbortController: AbortController | null = null;

export const useVerificationStore = create<VerificationState>((set, get) => ({
  sessionId: null,
  currentStep: "intro",
  documentType: null,
  frontImage: null,
  backImage: null,
  selfieImage: null,
  livenessImages: [],
  livenessChallenge: null,
  selfieNotice: null,
  sessionPlan: null,
  sessionPlanLoading: true,
  submittedAt: null,
  errorMessage: null,
  errorDebug: null,
  isSubmitting: false,
  projectId: null,
  clientToken: null,
  lockedDocumentType: null,
  documentId: null,
  backendSessionId: null,
  requestId: null,

  setSessionId: (id) => set({ sessionId: id }),

  setStep: (step) => set({ currentStep: step }),

  setDocumentType: (requested) => {
    const existing = get().documentId;
    // The session's document type is fixed by the API, so ignore other picks.
    const type = get().lockedDocumentType ?? requested;
    set({
      documentType: type,
      // Generate once; stable across the whole verification attempt
      documentId: existing ?? crypto.randomUUID(),
    });
    const sid = get().sessionId;
    if (isMockSessionId(sid)) {
      void apiUpdateMockSession(sid!, { documentType: type });
    }
  },

  setDocumentId: (id) => set({ documentId: id }),

  setFrontImage: (image) => {
    set({ frontImage: image });
    const sid = get().sessionId;
    if (isMockSessionId(sid)) {
      void apiUpdateMockSession(sid!, { frontImage: image });
    }
  },

  setBackImage: (image) => {
    set({ backImage: image });
    const sid = get().sessionId;
    if (isMockSessionId(sid)) {
      void apiUpdateMockSession(sid!, { backImage: image });
    }
  },

  setSelfieImage: (image) => {
    set({ selfieImage: image });
    const sid = get().sessionId;
    if (isMockSessionId(sid)) {
      void apiUpdateMockSession(sid!, { selfieImage: image });
    }
  },

  setLivenessImages: (images) => {
    set({ livenessImages: images });
  },

  setLivenessChallenge: (challenge) => set({ livenessChallenge: challenge }),

  setSelfieNotice: (notice) => set({ selfieNotice: notice }),

  setSessionPlan: (plan) => {
    set({ sessionPlan: plan });
    // The server's document type wins over the one in the link.
    if (plan?.documentType) {
      set({ lockedDocumentType: plan.documentType, documentType: plan.documentType });
    }
  },

  setSessionPlanLoading: (loading) => set({ sessionPlanLoading: loading }),

  goNext: () => {
    const { currentStep, sessionPlan, documentType } = get();
    const next = nextStep(currentStep, sessionPlan, documentType);
    if (next === "submitting") {
      void get().submitVerification();
    } else if (next) {
      set({ currentStep: next });
    }
  },

  setError: (message) =>
    set({ errorMessage: message, errorDebug: null, currentStep: "error", isSubmitting: false }),

  setApiConfig: ({ projectId, clientToken, lockedDocumentType }) => {
    set({
      projectId: projectId || null,
      clientToken: clientToken || null,
      lockedDocumentType: lockedDocumentType ?? null,
      ...(lockedDocumentType ? { documentType: lockedDocumentType } : {}),
    });
  },

  getVerificationData: () => {
    const state = get();
    return {
      sessionId: state.sessionId,
      documentType: state.documentType,
      frontImage: state.frontImage,
      backImage: state.backImage,
      selfieImage: state.selfieImage,
      livenessImages: state.livenessImages,
      submittedAt: state.submittedAt,
    };
  },

  submitVerification: async () => {
    // Guard: prevent duplicate submissions from double-taps or race conditions
    if (get().isSubmitting) return;

    // Cancel any previous in-flight submission before starting a new one
    submissionAbortController?.abort();
    submissionAbortController = new AbortController();
    const { signal } = submissionAbortController;

    set({ currentStep: "submitting", isSubmitting: true });
    const state = get();
    let sid = state.sessionId;

    const auth = parseHostedAuth({
      projectId: state.projectId,
      sessionId: sid,
      clientToken: state.clientToken,
    });
    const hasProjectMode = auth.kind !== "none";

    try {
      // Never pretend to submit in a real deployment. The page checks this on
      // load too; this guards against any path that skips that check.
      if (isInvalidLink(auth, isMockModeAllowed())) {
        throw new Error(
          "This verification link is missing its session, so your photos could not be sent. Go back and start again.",
        );
      }

      if (auth.kind === "session-token") {
        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";
        const projectId = auth.projectId;

        const plan = state.sessionPlan;
        if (needsId(plan) && !state.frontImage) {
          throw new Error("The photo of your ID is missing. Go back and take it again.");
        }
        if (needsBack(plan, state.documentType) && !state.backImage) {
          throw new Error("The photo of the back of your ID is missing. Go back and take it again.");
        }
        if (needsSelfie(plan) && !state.selfieImage) {
          throw new Error("Your selfie is missing. Go back and take it again.");
        }

        // A liveness-only session reads no ID, so it has no document type.
        const backendDocType = needsId(plan)
          ? toBackendDocumentType(state.lockedDocumentType ?? state.documentType ?? "national_id")
          : null;
        const docId = state.documentId ?? crypto.randomUUID();

        // The merchant's server started the session and gave us its token,
        // so the browser never calls session/start and never sees an API key.
        const backendSessionId = auth.sessionId;
        set({ backendSessionId });

        // Upload images + liveness frames
        let formData: FormData;
        try {
          formData = buildFormData(state, backendDocType, docId);
        } catch (buildErr) {
          throw new Error(
            `Failed to encode images for upload: ${buildErr instanceof Error ? buildErr.message : String(buildErr)}`,
          );
        }
        formData.append("session_id", backendSessionId);

        const uploadUrl = `${backendUrl}/projects/${projectId}/verification/image`;
        let submitRes: Response;
        try {
          submitRes = await fetch(uploadUrl, {
            method: "POST",
            headers: uploadAuthHeaders(auth),
            body: formData,
            signal,
          });
        } catch (fetchErr) {
          const msg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
          throw Object.assign(
            new Error(`Upload blocked — ${msg}`),
            {
              debug: [
                `URL: POST ${uploadUrl}`,
                `Origin: ${typeof window !== "undefined" ? window.location.origin : "unknown"}`,
                `Cause: ${msg}`,
                `Tip: If using HTTPS (ngrok), the browser blocks HTTP-localhost requests.`,
                `     Open Chrome DevTools → Console/Network for the full error.`,
              ].join("\n"),
            },
          );
        }
        if (!submitRes.ok) {
          const body = await submitRes.text();
          const detail = extractApiError(body, submitRes.status, "Unable to upload verification images");
          if (isLivenessChallengeError(submitRes.status, detail)) {
            // The face moves timed out or were already used. Sending the same
            // photos again can't work: redo the selfie with new moves. The ID
            // photos are kept.
            set({
              livenessChallenge: null,
              selfieImage: null,
              livenessImages: [],
              selfieNotice: "That took a little too long. Please do the face moves again.",
              currentStep: "selfie",
            });
            return;
          }
          throw new Error(detail);
        }
        const { request_id: requestId } = (await submitRes.json()) as {
          request_id: string;
        };
        set({ requestId });

        // Images accepted — the backend processes and runs verification asynchronously.
        // The result is delivered to the merchant via webhook; no polling needed here.
      } else {
        // Mock mode — local dev only
        try {
          if (!isMockSessionId(sid)) {
            const res = await fetch("/api/mock/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
            });
            const json = (await res.json()) as { sessionId: string };
            sid = json.sessionId;
            set({ sessionId: sid });
          }

          await apiUpdateMockSession(sid!, {
            documentType: state.documentType ?? undefined,
            frontImage: state.frontImage ?? undefined,
            backImage: state.backImage ?? undefined,
            selfieImage: state.selfieImage ?? undefined,
            livenessImages:
              state.livenessImages.length > 0 ? state.livenessImages : undefined,
          });
          await apiCompleteMockSession(sid!);
        } catch (e) {
          console.error("Mock submit failed:", e);
          // Mock failures are non-fatal — fall through to submitted state
        }
      }

      // Brief pause for mock mode so the submitting spinner is visible
      if (!hasProjectMode) {
        await new Promise<void>((resolve) =>
          setTimeout(resolve, state.sessionId ? 400 : 2000),
        );
      }

      // Don't transition to submitted if the submission was aborted
      if (signal.aborted) return;

      const submittedAt = new Date().toISOString();
      set({ submittedAt, currentStep: "submitted" });
    } catch (e) {
      // User navigated away mid-submission — not an error worth showing
      if ((e as Error).name === "AbortError") return;

      console.error("[SebeVerify] Submit failed:", e);
      set({
        errorMessage: e instanceof Error ? e.message : "Verification submission failed",
        errorDebug: (e as { debug?: string }).debug ?? null,
        currentStep: "error",
      });
    } finally {
      set({ isSubmitting: false });
      submissionAbortController = null;
    }
  },

  // Retry after a backend failure — clears error state and resubmits using the
  // already-captured images. Does NOT wipe frontImage/backImage/selfieImage.
  retrySubmission: () => {
    set({ errorMessage: null, errorDebug: null });
    void get().submitVerification();
  },

  // Full reset — clears everything including API config. Used when navigating to a
  // fresh verify URL (verify-page-client calls this before wiring new URL params).
  reset: () => {
    submissionAbortController?.abort();
    submissionAbortController = null;
    set({
      sessionId: null,
      currentStep: "intro",
      documentType: null,
      frontImage: null,
      backImage: null,
      selfieImage: null,
      livenessImages: [],
      livenessChallenge: null,
      selfieNotice: null,
      sessionPlan: null,
      sessionPlanLoading: true,
      submittedAt: null,
      errorMessage: null,
      errorDebug: null,
      isSubmitting: false,
      projectId: null,
      clientToken: null,
      lockedDocumentType: null,
      documentId: null,
      backendSessionId: null,
      requestId: null,
    });
  },

  // Partial reset — clears captured images and flow state but keeps the API config
  // (projectId, clientToken, sessionId, locked document type) so a
  // retry within the same session
  // stays in project mode instead of falling through to mock mode.
  resetFlow: () => {
    submissionAbortController?.abort();
    submissionAbortController = null;
    set((s) => ({
      currentStep: "intro",
      documentType: s.lockedDocumentType,
      frontImage: null,
      backImage: null,
      selfieImage: null,
      livenessImages: [],
      livenessChallenge: null,
      selfieNotice: null,
      submittedAt: null,
      errorMessage: null,
      errorDebug: null,
      isSubmitting: false,
      documentId: null,
      backendSessionId: null,
      requestId: null,
      // Preserve: sessionId, projectId, clientToken, lockedDocumentType, sessionPlan
      sessionPlan: s.sessionPlan,
      sessionId: s.sessionId,
      projectId: s.projectId,
      clientToken: s.clientToken,
      lockedDocumentType: s.lockedDocumentType,
    }));
  },

  goBack: () => {
    const { currentStep, documentType, sessionPlan } = get();

    // Cannot navigate back from terminal or in-progress states
    if (
      currentStep === "error" ||
      currentStep === "submitting" ||
      currentStep === "submitted" ||
      currentStep === "invalid-link"
    ) {
      return;
    }

    const previous = previousStep(currentStep, sessionPlan, documentType);
    if (previous) set({ currentStep: previous });
  },
}));

function buildFormData(
  state: {
    frontImage: string | null;
    backImage: string | null;
    selfieImage: string | null;
    livenessImages: string[];
    livenessChallenge: LivenessChallenge | null;
  },
  backendDocumentType: string | null,
  documentId: string,
) {
  const formData = new FormData();
  if (backendDocumentType) formData.append("document_type", backendDocumentType);
  formData.append("document_id", documentId);

  if (state.frontImage) {
    formData.append("document_image", dataURLtoBlob(state.frontImage), "front.jpg");
  }

  if (state.selfieImage) {
    formData.append("person_image", dataURLtoBlob(state.selfieImage), "selfie.jpg");
  }

  if (state.backImage) {
    formData.append("document_image_back", dataURLtoBlob(state.backImage), "back.jpg");
  }

  state.livenessImages.forEach((img, idx) => {
    formData.append("liveness_images", dataURLtoBlob(img), `liveness_${idx}.jpg`);
  });

  if (state.livenessChallenge) {
    formData.append("liveness_challenge_id", state.livenessChallenge.id);
  }

  return formData;
}

function extractApiError(body: string, status: number, fallback: string): string {
  const trimmed = body.trim();
  // HTML error pages (nginx, Next.js, etc.) — never show raw HTML to users
  if (trimmed.startsWith("<")) return `${fallback} (${status})`;
  try {
    const json = JSON.parse(trimmed);
    const detail = json?.detail ?? json?.message ?? json?.error;
    if (typeof detail === "string" && detail.length > 0) return detail;
    if (typeof detail === "object") return JSON.stringify(detail);
  } catch {
    // plain text
  }
  if (trimmed.length > 0 && trimmed.length < 200) return trimmed;
  return `${fallback} (${status})`;
}

function dataURLtoBlob(dataURL: string): Blob {
  const base64Data = dataURL.replace(/^data:image\/\w+;base64,/, "");
  const byteCharacters = atob(base64Data);
  // Uint8Array.from avoids the intermediate JS number array, halving peak memory use
  const byteArray = Uint8Array.from(byteCharacters, (c) => c.charCodeAt(0));
  return new Blob([byteArray], { type: "image/jpeg" });
}
