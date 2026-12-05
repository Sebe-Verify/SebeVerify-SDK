"use client"

import { Lock } from "lucide-react"

export function SubmittingScreen() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center" aria-busy="true">
      <div className="relative mb-8 flex h-24 w-24 items-center justify-center" aria-hidden>
        <svg className="absolute inset-0 animate-spin" style={{ animationDuration: "1.2s" }} viewBox="0 0 96 96" fill="none">
          <circle cx="48" cy="48" r="44" stroke="var(--sv-hairline)" strokeWidth="4" />
          <path d="M48 4a44 44 0 0 1 44 44" stroke="var(--sv-brand)" strokeWidth="4" strokeLinecap="round" />
        </svg>
        <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-(--sv-brand) text-white">
          <Lock size={21} strokeWidth={2} />
        </div>
      </div>

      <h1 className="sv-h2 mb-2">Sending your photos securely</h1>
      <p className="sv-lede max-w-xs" role="status">
        This usually takes a few seconds. Please keep this page open.
      </p>
    </div>
  )
}
