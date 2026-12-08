"use client"

import { useRef, type KeyboardEvent } from "react"
import { ArrowRight, Check } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"
import type { DocumentType } from "@/lib/verification-store"

const DOCUMENT_TYPES: {
  type: DocumentType
  label: string
  detail: string
}[] = [
  { type: "national_id", label: "National ID card", detail: "Front and back" },
  { type: "passport", label: "Passport", detail: "Photo page" },
]

function DocArt({ type }: { type: DocumentType }) {
  if (type === "passport") {
    return (
      <div className="sv-icon-tile h-12! w-12!" aria-hidden>
        <div className="relative h-9 w-6.5 rounded-[5px] bg-[#1F2A44] shadow-sm">
          <div className="absolute left-1/2 top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-[#D4B86A]" />
          <div className="absolute inset-x-1.5 bottom-2 h-0.5 rounded-full bg-[#D4B86A]/70" />
        </div>
      </div>
    )
  }
  return (
    <div className="sv-icon-tile h-12! w-12!" aria-hidden>
      <div className="relative h-6.5 w-9.5 rounded-[5px] bg-(--sv-brand) shadow-sm">
        <div className="absolute left-1 top-1 h-3.5 w-2.5 rounded-[2px] bg-white/35" />
        <div className="absolute left-4.5 right-1 top-1.5 h-0.5 rounded-full bg-white/50" />
        <div className="absolute left-4.5 right-2 top-3 h-0.5 rounded-full bg-white/50" />
      </div>
    </div>
  )
}

export function DocumentTypeSelector() {
  const documentType = useVerificationStore((s) => s.documentType)
  const lockedDocumentType = useVerificationStore((s) => s.lockedDocumentType)
  const setDocumentType = useVerificationStore((s) => s.setDocumentType)
  const goNext = useVerificationStore((s) => s.goNext)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

  // When the merchant's server started the session, the API already fixed the
  // document type, so only that one is offered.
  const options = lockedDocumentType
    ? DOCUMENT_TYPES.filter((d) => d.type === lockedDocumentType)
    : DOCUMENT_TYPES
  const selected: DocumentType = lockedDocumentType ?? documentType ?? "national_id"

  const handleContinue = () => {
    setDocumentType(selected)
    goNext()
  }

  // Arrow keys move between options, as in a native radio group
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0
    if (!delta) return
    e.preventDefault()
    const next = (index + delta + options.length) % options.length
    setDocumentType(options[next].type)
    optionRefs.current[next]?.focus()
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-6 pt-4 pb-4">
        <h1 className="sv-h1 mb-2">Choose your document</h1>
        <p className="sv-lede mb-6">Use the original, not a copy.</p>

        <div role="radiogroup" aria-label="Document type" className="flex flex-col gap-3">
          {options.map(({ type, label, detail }, i) => {
            const isSelected = selected === type
            return (
              <button
                key={type}
                ref={(el) => { optionRefs.current[i] = el }}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setDocumentType(type)}
                onKeyDown={(e) => onKeyDown(e, i)}
                className="sv-option"
              >
                <DocArt type={type} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-semibold leading-tight">{label}</span>
                  <span className="mt-1 block text-[13px] text-(--sv-ink-3)">{detail}</span>
                </span>
                <span className="sv-radio" aria-hidden>
                  {isSelected && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="sv-actions">
        <button type="button" onClick={handleContinue} className="sv-btn sv-btn-primary">
          Continue
          <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  )
}
