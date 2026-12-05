"use client";

import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { useVerificationStore } from "@/lib/verification-store";
import type { VerificationStep } from "@/lib/verification-store";

import { StepHeader } from "./step-header";
import { ExitSheet } from "./exit-sheet";
import { IntroScreen } from "./intro-screen";
import { DocumentTypeSelector } from "./document-type-selector";
import { CameraAccessScreen } from "./camera-access-screen";
import { IdFrontCapture, IdBackCapture } from "./id-capture";
import { ReviewDocument } from "./review-document";
import { SelfieCapture } from "./selfie-capture";
import { SubmittingScreen } from "./submitting-screen";
import { SubmittedScreen } from "./submitted-screen";
import { ErrorScreen } from "./error-screen";
import { InvalidLinkScreen } from "./invalid-link-screen";

import { LivenessProvider, useLiveness } from "./liveness-context";

interface VerificationFlowProps {
  onComplete?: () => void;
  onClose?: () => void;
  returnUrl?: string;
}

/** Steps shown on the dark, full-bleed camera surface */
const CAMERA_STEPS: VerificationStep[] = ["id-front", "id-back"];
/** Steps where the footer would steal room from the camera */
const NO_FOOTER_STEPS: VerificationStep[] = ["id-front", "id-back", "selfie"];

function VerificationFlowInner({
  onComplete,
  onClose,
  returnUrl,
}: VerificationFlowProps) {
  const currentStep = useVerificationStore((state) => state.currentStep);
  const { initLivenessEngine } = useLiveness();
  const [exitOpen, setExitOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const isFirstRender = useRef(true);

  // Start loading the WASM model immediately on mount so it's ready before the selfie step
  useEffect(() => {
    void initLivenessEngine();
  }, [initLivenessEngine]);

  // Move focus to the new screen's heading so screen readers announce each step.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const heading = mainRef.current?.querySelector<HTMLElement>("h1, h2");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
    mainRef.current?.scrollTo({ top: 0 });
  }, [currentStep]);

  const renderStep = () => {
    switch (currentStep) {
      case "intro":
        return <IntroScreen />;
      case "doc-select":
        return <DocumentTypeSelector />;
      case "id-camera-prep":
        return <CameraAccessScreen />;
      case "id-front":
        return <IdFrontCapture />;
      case "id-back":
        return <IdBackCapture />;
      case "review":
        return <ReviewDocument />;
      case "selfie":
        return <SelfieCapture />;
      case "submitting":
        return <SubmittingScreen />;
      case "submitted":
        return (
          <SubmittedScreen onComplete={onComplete} returnUrl={returnUrl} />
        );
      case "error":
        return <ErrorScreen onClose={onClose} />;
      case "invalid-link":
        return <InvalidLinkScreen onClose={onClose} />;
      default:
        return <IntroScreen />;
    }
  };

  const theme = CAMERA_STEPS.includes(currentStep) ? "camera" : "light";

  return (
    <div className="sv-app" data-theme={theme}>
      <div className="sv-frame">
        <StepHeader onRequestClose={onClose ? () => setExitOpen(true) : undefined} />
        <main
          ref={mainRef}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden [&_h1]:outline-none [&_h2]:outline-none"
        >
          <div key={currentStep} className="sv-screen">
            {renderStep()}
          </div>
        </main>
        {!NO_FOOTER_STEPS.includes(currentStep) && (
          <footer className="sv-footer">
            <Lock size={12} aria-hidden />
            <span>
              Secured by <strong className="font-semibold">SebeVerify</strong>
            </span>
          </footer>
        )}
        {exitOpen && onClose && (
          <ExitSheet
            onStay={() => setExitOpen(false)}
            onLeave={() => {
              setExitOpen(false);
              onClose();
            }}
          />
        )}
      </div>
    </div>
  );
}

export function VerificationFlow(props: VerificationFlowProps) {
  return (
    <LivenessProvider>
      <VerificationFlowInner {...props} />
    </LivenessProvider>
  );
}
