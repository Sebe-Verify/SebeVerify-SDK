"use client"

import { ArrowRight, Clock, IdCard, ScanFace, ShieldCheck } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"

const STEPS = [
  {
    icon: IdCard,
    title: "Photo of your ID",
    body: "National ID card or passport. It must be valid and not expired.",
  },
  {
    icon: ScanFace,
    title: "Quick selfie check",
    body: "We'll ask you to smile, blink or turn your head to show it's really you.",
  },
] as const

export function IntroScreen() {
  const setStep = useVerificationStore((state) => state.setStep)

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-6 pt-2 pb-4">
        <HeroArt />

        <h1 className="sv-h1 mt-8 mb-3">Let&apos;s verify your identity</h1>
        <p className="sv-lede mb-7">
          This helps keep your account safe. Have your ID ready, then follow the steps on screen.
        </p>

        <ul className="sv-card sv-list" aria-label="What you'll need">
          {STEPS.map(({ icon: Icon, title, body }) => (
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

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-(--sv-ink-3)">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} aria-hidden /> About 2 minutes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} aria-hidden /> Encrypted connection
          </span>
        </div>
      </div>

      <div className="sv-actions">
        <button type="button" onClick={() => setStep("doc-select")} className="sv-btn sv-btn-primary">
          Get started
          <ArrowRight size={18} aria-hidden />
        </button>
        <p className="px-2 pt-1 text-center text-[12px] leading-relaxed text-(--sv-ink-3)">
          By continuing, you agree that SebeVerify may process images of your ID and face to
          verify your identity.
        </p>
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
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path d="M4 9.2l3.2 3.2L14 5.6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  )
}
