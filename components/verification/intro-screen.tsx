"use client"

import { ArrowRight, Camera, Clock, IdCard, ScanFace } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"
import { introFor, introOpensCamera } from "@/lib/flow-steps"
import { SELFIE_TIPS } from "./selfie-tips"

const ID_STEP = {
  icon: IdCard,
  title: "Photo of your ID",
  body: "National ID card or passport.",
}

const SELFIE_STEP = {
  icon: ScanFace,
  title: "Quick selfie check",
  body: "Smile, blink or turn your head.",
}

export function IntroScreen() {
  const goNext = useVerificationStore((state) => state.goNext)
  const plan = useVerificationStore((state) => state.sessionPlan)
  // Until the session's checks are known, show a placeholder. Guessing full
  // KYC here made a liveness check show "verify your identity" first and then
  // switch on its own.
  const loading = useVerificationStore((state) => state.sessionPlanLoading)
  if (loading) return <IntroPlaceholder />
  const intro = introFor(plan)
  // Selfie only: this is the one page before the camera, so it gives the tips.
  const opensCamera = introOpensCamera(plan)
  const items = opensCamera
    ? SELFIE_TIPS
    : [...(intro.showId ? [ID_STEP] : []), ...(intro.showSelfie ? [SELFIE_STEP] : [])]

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col px-6 pt-2 pb-4">
        {/* Shrinks on short screens so the page fits without scrolling. */}
        <div className="sv-hero" aria-hidden>
          <div className="pb-8">{intro.showId ? <HeroArt /> : <FaceArt />}</div>
        </div>

        <h1 className="sv-h1 mb-3">{intro.title}</h1>
        <p className="sv-lede mb-7">{intro.lede}</p>

        <ul className="sv-card sv-list" aria-label={opensCamera ? "Tips" : "What you'll need"}>
          {items.map(({ icon: Icon, title, body }) => (
            <li key={title} className="sv-list-item">
              <span className="sv-icon-tile" aria-hidden>
                <Icon size={20} />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[15px] font-semibold leading-tight">{title}</p>
                <p className="mt-1 text-[13.5px] leading-snug text-(--sv-ink-3)">{body}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-5 inline-flex items-center gap-1.5 text-[13px] text-(--sv-ink-3)">
          <Clock size={14} aria-hidden /> {intro.duration}
        </p>
      </div>

      <div className="sv-actions">
        <button
          type="button"
          onClick={goNext}
          className="sv-btn sv-btn-primary"
        >
          {opensCamera ? (
            <>
              <Camera size={18} aria-hidden />
              Open camera
            </>
          ) : (
            <>
              Get started
              <ArrowRight size={18} aria-hidden />
            </>
          )}
        </button>
        <p className="px-2 pt-1 text-center text-[12px] leading-relaxed text-(--sv-ink-3)">
          {intro.consent}
        </p>
      </div>
    </div>
  )
}

/** The intro's shape in soft grey, while the session's checks load. */
function IntroPlaceholder() {
  const bar = "animate-pulse bg-(--sv-paper-2)"
  return (
    <div className="flex flex-1 flex-col" aria-busy="true">
      <span className="sv-sr-only" role="status">Loading</span>
      <div className="flex flex-1 flex-col px-6 pt-2 pb-4" aria-hidden>
        <div className="sv-hero">
          <div className="pb-8">
            <div className={`mx-auto mt-4 h-40 w-40 rounded-full ${bar}`} />
          </div>
        </div>
        <div className={`mb-3 h-8 w-3/4 rounded-lg ${bar}`} />
        <div className={`mb-7 h-4 w-2/3 rounded-md ${bar}`} />
        <div className={`h-36 rounded-2xl ${bar}`} />
      </div>
      <div className="sv-actions" aria-hidden>
        <div className={`h-13.5 rounded-(--sv-radius-md) ${bar}`} />
      </div>
    </div>
  )
}

/** A face in a dashed ring, for a check that takes no ID. */
function FaceArt() {
  return (
    <div className="relative mx-auto mt-4 flex h-40 w-40 items-center justify-center select-none" aria-hidden>
      <svg className="absolute inset-0" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="48" fill="none" stroke="var(--sv-brand)" strokeWidth="1.5" pathLength={100} strokeDasharray="5.33 3" strokeLinecap="round" transform="rotate(-90 50 50)" />
      </svg>
      <div className="flex h-30 w-30 items-center justify-center rounded-full border border-(--sv-hairline) bg-(--sv-card) shadow-(--sv-shadow-card)">
        <ScanFace strokeWidth={1.5} className="size-14 text-(--sv-brand)" />
      </div>
    </div>
  )
}

/** Layered ID card with a verified badge. Pure CSS, so it themes with --sv-brand. */
function HeroArt() {
  return (
    <div className="relative mx-auto mt-4 h-40 w-full max-w-70 select-none" aria-hidden>
      {/* Back card */}
      <div className="absolute left-4 top-3 h-28 w-48 -rotate-6 rounded-2xl border border-(--sv-hairline) bg-white shadow-[0_6px_20px_-8px_rgba(14,19,34,0.25)]">
        <div className="absolute left-3.5 top-3.5 h-11 w-9 rounded-md bg-(--sv-paper-2)" />
        <div className="absolute left-16 right-4 top-4 space-y-2">
          <div className="h-1.5 rounded-full bg-(--sv-paper-2)" />
          <div className="h-1.5 w-4/5 rounded-full bg-(--sv-paper-2)" />
          <div className="h-1.5 w-3/5 rounded-full bg-(--sv-paper-2)" />
        </div>
      </div>

      {/* Front card */}
      <div className="absolute right-4 top-9 h-28 w-48 rotate-3 overflow-hidden rounded-2xl bg-(--sv-brand) shadow-[0_1px_2px_rgba(14,19,34,0.08),0_10px_24px_-12px_rgba(14,19,34,0.35)]">
        <div className="absolute left-3.5 top-3.5 flex h-11 w-9 items-end justify-center overflow-hidden rounded-md bg-white/25">
          <div className="mb-0 h-4 w-6 rounded-t-full bg-white/50" />
        </div>
        <div className="absolute left-16 right-4 top-4 space-y-2">
          <div className="h-1.5 rounded-full bg-white/45" />
          <div className="h-1.5 w-4/5 rounded-full bg-white/45" />
          <div className="h-1.5 w-3/5 rounded-full bg-white/45" />
        </div>
        <div className="absolute inset-x-3.5 bottom-3 font-mono text-[7px] leading-tight tracking-[0.2em] text-white/50">
          {"P<SEBE<<VERIFY<<<<<<<<<<<<"}
        </div>
      </div>

      {/* Badge */}
      <div className="absolute bottom-0 right-2 flex h-11 w-11 items-center justify-center rounded-full bg-(--sv-success) text-white ring-4 ring-(--sv-paper)">
        <svg className="size-4.5" viewBox="0 0 18 18" fill="none">
          <path d="M4 9.2l3.2 3.2L14 5.6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  )
}
