"use client"

import { LinkIcon } from "lucide-react"

interface InvalidLinkScreenProps {
  onClose?: () => void
}

/**
 * Shown when the page was opened without a usable session (no session token).
 * Nothing can be uploaded, so the user must go back and start again from the
 * site that sent them here.
 */
export function InvalidLinkScreen({ onClose }: InvalidLinkScreenProps) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
        <span className="sv-status-mark sv-pop-in mb-6" data-tone="error" aria-hidden>
          <LinkIcon size={28} strokeWidth={2} />
        </span>

        <h1 className="sv-h1 mb-2">This link doesn&apos;t work</h1>
        <p className="sv-lede max-w-sm" role="alert">
          The verification link is missing some details, so we can&apos;t check your ID with it. Go
          back to the site that sent you here and start the verification again.
        </p>
      </div>

      {onClose && (
        <div className="sv-actions">
          <button type="button" onClick={onClose} className="sv-btn sv-btn-primary">
            Go back
          </button>
        </div>
      )}
    </div>
  )
}
