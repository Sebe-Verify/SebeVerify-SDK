"use client"

import { ArrowLeft, X } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"
import type { VerificationStep } from "@/lib/verification-store"

interface StepHeaderProps {
  /** Opens the "leave verification?" sheet. Omit to hide the close button. */
  onRequestClose?: () => void
}

const STEP_NAMES = ["ID", "Selfie", "Send"] as const

/** Which of the three steps (ID, selfie, submit) each screen belongs to. */
const STEP_NUMBER: Partial<Record<VerificationStep, number>> = {
  "doc-select": 1,
  "id-camera-prep": 1,
  "id-front": 1,
  "id-back": 1,
  review: 1,
  selfie: 2,
  submitting: 3,
}

const NO_BACK: VerificationStep[] = ["intro", "submitting", "submitted", "error", "invalid-link"]
const NO_CLOSE: VerificationStep[] = ["submitting", "submitted"]

export function StepHeader({ onRequestClose }: StepHeaderProps) {
  const currentStep = useVerificationStore((s) => s.currentStep)
  const goBack = useVerificationStore((s) => s.goBack)

  const stepNumber = STEP_NUMBER[currentStep]
  const canGoBack = !NO_BACK.includes(currentStep)
  const canClose = !!onRequestClose && !NO_CLOSE.includes(currentStep)

  return (
    <header className="sv-topbar">
      <div>
        {canGoBack && (
          <button type="button" onClick={goBack} className="sv-icon-btn" aria-label="Go back">
            <ArrowLeft size={20} />
          </button>
        )}
      </div>

      {stepNumber ? (
        <ol className="sv-crumbs" aria-label="Verification steps">
          {STEP_NAMES.map((name, i) => {
            const current = i + 1 === stepNumber
            return (
              <li key={name} aria-current={current ? "step" : undefined}>
                {name}
                {current && <span className="sv-sr-only">, step {i + 1} of {STEP_NAMES.length}</span>}
              </li>
            )
          })}
        </ol>
      ) : (
        <div />
      )}

      <div className="flex justify-end">
        {canClose && (
          <button
            type="button"
            onClick={onRequestClose}
            className="sv-icon-btn"
            aria-label="Exit verification"
          >
            <X size={20} />
          </button>
        )}
      </div>
    </header>
  )
}
