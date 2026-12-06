"use client";

import { useCallback, useEffect, useState } from "react";
import { VerificationFlow } from "@/components/verification/verification-flow";
import { VerifyRouteGate } from "@/components/verification/verify-route-gate";
import { useVerificationStore } from "@/lib/verification-store";
import {
  isInvalidLink,
  isMockModeAllowed,
  parseDocumentType,
  parseHostedAuth,
} from "@/lib/hosted-session";

function readQuery() {
  if (typeof window === "undefined")
    return {
      session: null as string | null,
      returnUrl: null as string | null,
      projectId: null as string | null,
      clientToken: null as string | null,
      documentType: null as string | null,
    };
  const params = new URLSearchParams(window.location.search);
  return {
    session: params.get("session"),
    returnUrl: params.get("returnUrl") || params.get("return_url"),
    projectId: params.get("projectId"),
    // Short-lived token for this one session, made by the merchant's server.
    clientToken: params.get("clientToken"),
    documentType: params.get("documentType"),
  };
}

/**
 * Validates that a returnUrl is a safe absolute HTTP/HTTPS URL.
 * Rejects relative paths, javascript: URIs, and malformed values.
 */
function isValidReturnUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function buildRedirectUrl(
  returnUrl: string,
  status: string,
  sessionId: string | null,
): string {
  const url = new URL(returnUrl);
  url.searchParams.set("status", status);
  if (sessionId) url.searchParams.set("session", sessionId);
  return url.toString();
}

type VerifyPageClientProps = {
  /** Server User-Agent hint for desktop vs mobile gate */
  initialMobileFlow: boolean;
  /** From `/[sessionId]` — preferred over `?session=` */
  sessionIdFromPath?: string;
  qrCodeImageUrl?: string;
  verifyPageUrl?: string;
};

export function VerifyPageClient({
  initialMobileFlow,
  sessionIdFromPath,
  qrCodeImageUrl,
  verifyPageUrl,
}: VerifyPageClientProps) {
  const [sessionId, setSessionIdState] = useState<string | null>(
    sessionIdFromPath ?? null,
  );
  const [returnUrl, setReturnUrl] = useState<string | null>(null);
  const setSessionId = useVerificationStore((state) => state.setSessionId);
  const setApiConfig = useVerificationStore((state) => state.setApiConfig);
  const reset = useVerificationStore((state) => state.reset);
  const setStep = useVerificationStore((state) => state.setStep);
  const backendSessionId = useVerificationStore((state) => state.backendSessionId);
  const currentStep = useVerificationStore((state) => state.currentStep);

  useEffect(() => {
    const {
      session,
      returnUrl: r,
      projectId,
      clientToken,
      documentType,
    } = readQuery();
    const sid = sessionIdFromPath || session;

    // Clear all state from any previous verification attempt before wiring up the new session.
    reset();

    setSessionIdState(sid ?? null);

    // Only accept returnUrl values that are safe absolute HTTP/HTTPS URLs
    if (isValidReturnUrl(r)) {
      setReturnUrl(r);
    }

    if (sid) setSessionId(sid);
    const useToken = Boolean(clientToken && sid);
    setApiConfig({
      projectId: projectId || undefined,
      clientToken: useToken ? clientToken! : undefined,
      // The API fixed the document type when the session was started.
      lockedDocumentType: useToken ? parseDocumentType(documentType) : null,
    });

    // Without a session the photos can't go anywhere. Say so now, before the
    // user takes them, instead of falling back to mock mode.
    const auth = parseHostedAuth({ projectId, sessionId: sid, clientToken });
    if (isInvalidLink(auth, isMockModeAllowed())) setStep("invalid-link");
  }, [sessionIdFromPath, reset, setApiConfig, setSessionId, setStep]);

  // Auto-redirect as soon as upload completes. The merchant webhook arrives shortly
  // after; the merchant DB must have the backendSessionId before that happens.
  // Waiting for the user to click "Done" is too slow — all webhook retries exhaust first.
  useEffect(() => {
    if (currentStep !== "submitted" || !backendSessionId || !isValidReturnUrl(returnUrl)) return;
    const sid = backendSessionId;
    const timer = setTimeout(() => {
      window.location.href = buildRedirectUrl(returnUrl!, "success", sid);
    }, 1500);
    return () => clearTimeout(timer);
  }, [currentStep, backendSessionId, returnUrl]);

  const handleComplete = () => {
    if (isValidReturnUrl(returnUrl)) {
      // Prefer backendSessionId — it's what the webhook sends as meta_data.session_id.
      // Fall back to the client-side UUID for mock mode where there's no real backend session.
      const sid = backendSessionId || sessionId;
      window.location.href = buildRedirectUrl(returnUrl, "success", sid);
    } else {
      // No returnUrl — just go back or to the root
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = "/";
      }
    }
  };

  const handleClose = () => {
    if (isValidReturnUrl(returnUrl)) {
      window.location.href = buildRedirectUrl(returnUrl, "cancelled", sessionId);
    } else {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = "/";
      }
    }
  };

  // On a laptop the user scans the QR code and finishes on the phone. When
  // the phone has sent the photos, send the laptop back to the merchant
  // too, the same way the phone goes back.
  const handlePhoneSubmitted = useCallback(() => {
    if (!isValidReturnUrl(returnUrl)) return;
    const target = buildRedirectUrl(returnUrl, "success", sessionId);
    setTimeout(() => {
      window.location.href = target;
    }, 2500);
  }, [returnUrl, sessionId]);

  // A broken link stays broken on a phone, so don't offer the QR handoff.
  if (currentStep === "invalid-link") {
    return <VerificationFlow onComplete={handleComplete} onClose={handleClose} />;
  }

  return (
    <VerifyRouteGate
      initialMobileFlow={initialMobileFlow}
      verifyPageUrl={verifyPageUrl ?? ""}
      qrCodeImageUrl={qrCodeImageUrl ?? ""}
      onPhoneSubmitted={handlePhoneSubmitted}
    >
      <VerificationFlow
        onComplete={handleComplete}
        onClose={handleClose}
        returnUrl={returnUrl || undefined}
      />
    </VerifyRouteGate>
  );
}
