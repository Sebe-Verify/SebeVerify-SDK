"use client"

import { ArrowLeft, X } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"
import type { VerificationStep } from "@/lib/verification-store"
import { groupOf, stepGroups } from "@/lib/flow-steps"

interface StepHeaderProps {
  /** Opens the "leave verification?" sheet. Omit to hide the close button. */
  onRequestClose?: () => void
}

const NO_BACK: VerificationStep[] = ["intro", "submitting", "submitted", "error", "invalid-link"]
const NO_CLOSE: VerificationStep[] = ["submitting", "submitted"]

export function StepHeader({ onRequestClose }: StepHeaderProps) {
  const currentStep = useVerificationStore((s) => s.currentStep)
  const goBack = useVerificationStore((s) => s.goBack)
  const plan = useVerificationStore((s) => s.sessionPlan)

  // Only the parts this session has: a liveness check shows Selfie and Send.
  const stepNames = stepGroups(plan)
  const group = groupOf(currentStep)
  const stepNumber = group ? stepNames.indexOf(group) + 1 : 0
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
          {stepNames.map((name, i) => {
            const current = i + 1 === stepNumber
            return (
              <li key={name} aria-current={current ? "step" : undefined}>
                {name}
                {current && <span className="sv-sr-only">, step {i + 1} of {stepNames.length}</span>}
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
