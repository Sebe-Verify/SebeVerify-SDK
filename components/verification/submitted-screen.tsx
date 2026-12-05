"use client"

import { ArrowRight } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"

interface SubmittedScreenProps {
  onComplete?: () => void
  returnUrl?: string
}

export function SubmittedScreen({ onComplete, returnUrl }: SubmittedScreenProps) {
  const submittedAt = useVerificationStore((s) => s.submittedAt)
  const backendSessionId = useVerificationStore((s) => s.backendSessionId)
  const sessionId = useVerificationStore((s) => s.sessionId)
  const documentType = useVerificationStore((s) => s.documentType)

  // verify-page-client redirects automatically when there is a returnUrl and a backend session
  const autoRedirecting = !!returnUrl && !!backendSessionId
  const reference = backendSessionId || sessionId

  const handleDone = () => {
    if (onComplete) onComplete()
    else if (returnUrl) window.location.href = returnUrl
    else if (window.history.length > 1) window.history.back()
    else window.location.href = "/"
  }

  const submitted = submittedAt ? new Date(submittedAt) : new Date()
  const submittedLabel =
    submitted.toLocaleDateString(undefined, { day: "numeric", month: "short" }) +
    ", " +
    submitted.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
        <span className="sv-status-mark sv-pop-in mb-7" data-tone="success" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
            <path className="sv-check-draw" d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>

        <h1 className="sv-h1 mb-2">You&apos;re all set</h1>
        <p className="sv-lede mb-8 max-w-xs">
          We&apos;ve received your details and are reviewing them now. You&apos;ll be notified once it&apos;s done.
        </p>

        <dl className="sv-card w-full max-w-sm divide-y divide-(--sv-hairline-2) text-left text-[14px]">
          <Row label="Status">
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-(--sv-warning) opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-(--sv-warning)" />
              </span>
              In review
            </span>
          </Row>
          {documentType && (
            <Row label="Document">{documentType === "passport" ? "Passport" : "National ID card"}</Row>
          )}
          <Row label="Submitted">{submittedLabel}</Row>
          {reference && (
            <Row label="Reference">
              <span className="font-mono text-[12.5px]" title={reference}>
                {reference.length > 14 ? `${reference.slice(0, 8)}…${reference.slice(-4)}` : reference}
              </span>
            </Row>
          )}
        </dl>
      </div>

      <div className="sv-actions">
        {autoRedirecting ? (
          <div className="flex h-13.5 items-center justify-center gap-2.5 text-[14px] text-(--sv-ink-3)" role="status">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-(--sv-hairline) border-t-(--sv-brand)" aria-hidden />
            Taking you back…
          </div>
        ) : (
          <button type="button" onClick={handleDone} className="sv-btn sv-btn-primary">
            Done
            <ArrowRight size={18} aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <dt className="text-(--sv-ink-3)">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}
