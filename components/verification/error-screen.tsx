"use client"

import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"

const TIPS = [
  "Move to a place with a stronger signal or Wi‑Fi",
  "Start over and retake any blurry photos",
  "Make sure your document is valid and not expired",
]

interface ErrorScreenProps {
  onClose?: () => void
}

export function ErrorScreen({ onClose }: ErrorScreenProps) {
  const errorMessage = useVerificationStore((s) => s.errorMessage)
  const errorDebug = useVerificationStore((s) => s.errorDebug)
  const retrySubmission = useVerificationStore((s) => s.retrySubmission)
  const resetFlow = useVerificationStore((s) => s.resetFlow)

  const offline = typeof navigator !== "undefined" && navigator.onLine === false

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
        <span className="sv-status-mark sv-pop-in mb-6" data-tone="error" aria-hidden>
          {offline ? <WifiOff size={28} strokeWidth={2} /> : <AlertTriangle size={28} strokeWidth={2} />}
        </span>

        <h1 className="sv-h1 mb-2">{offline ? "You're offline" : "We couldn't submit your verification"}</h1>
        <p className="sv-lede mb-7 max-w-sm" role="alert">
          {offline
            ? "Check your internet connection, then try again. Your photos are still on this device."
            : errorMessage || "Something went wrong on our side. Your photos are still on this device, so you can try again."}
        </p>

        <div className="sv-card w-full max-w-sm p-4 text-left">
          <p className="mb-2 text-[13px] font-semibold">If it keeps happening</p>
          <ul className="space-y-2 text-[13.5px] leading-snug text-(--sv-ink-2)">
            {TIPS.map((tip) => (
              <li key={tip} className="flex gap-2.5">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-(--sv-ink-3)" aria-hidden />
                {tip}
              </li>
            ))}
          </ul>
        </div>

        {errorDebug && (
          <details className="mt-4 w-full max-w-sm text-left">
            <summary className="cursor-pointer select-none text-[12px] text-(--sv-ink-3)">Technical details</summary>
            <pre className="mt-2 max-h-48 overflow-auto rounded-lg border border-(--sv-hairline) bg-(--sv-paper-2) p-3 text-[11px] whitespace-pre-wrap break-all">
              {errorDebug}
            </pre>
          </details>
        )}
      </div>

      <div className="sv-actions">
        <button type="button" onClick={retrySubmission} className="sv-btn sv-btn-primary">
          <RefreshCw size={17} aria-hidden />
          Try again
        </button>
        <button type="button" onClick={resetFlow} className="sv-btn sv-btn-secondary">
          Start over
        </button>
        {onClose && (
          <button type="button" onClick={onClose} className="sv-btn sv-btn-ghost">
            Cancel verification
          </button>
        )}
      </div>
    </div>
  )
}
