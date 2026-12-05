"use client"

import { useEffect, useRef } from "react"

interface ExitSheetProps {
  onStay: () => void
  onLeave: () => void
}

/** Confirmation before leaving mid-flow, so one stray tap does not lose the user's progress. */
export function ExitSheet({ onStay, onLeave }: ExitSheetProps) {
  const stayRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const onStayRef = useRef(onStay)
  onStayRef.current = onStay

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    stayRef.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onStayRef.current()
      // Keep keyboard focus inside the sheet
      if (e.key === "Tab" && sheetRef.current) {
        const items = sheetRef.current.querySelectorAll<HTMLElement>("button")
        const first = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      previous?.focus?.()
    }
  }, [])

  return (
    <div className="sv-sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onStay() }}>
      <div
        ref={sheetRef}
        className="sv-sheet"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sv-exit-title"
        aria-describedby="sv-exit-desc"
      >
        <div className="sv-sheet-handle" aria-hidden />
        <h2 id="sv-exit-title" className="sv-h2 mb-2">Leave verification?</h2>
        <p id="sv-exit-desc" className="sv-lede mb-6">
          Your progress won&apos;t be saved. You&apos;ll need to start again from the beginning.
        </p>
        <div className="flex flex-col gap-2">
          <button ref={stayRef} type="button" onClick={onStay} className="sv-btn sv-btn-primary">
            Keep verifying
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="sv-btn sv-btn-ghost text-(--sv-error)! hover:bg-(--sv-error-soft)!"
          >
            Leave
          </button>
        </div>
      </div>
    </div>
  )
}
