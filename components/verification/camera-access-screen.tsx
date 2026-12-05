"use client"

import { Camera, Layers, Sun, ScanLine } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"

const TIPS = [
  { icon: Layers, title: "Use a plain, dark surface", body: "Lay your document flat so the edges stand out." },
  { icon: Sun, title: "Find even light", body: "Avoid glare from lamps and shadows from your hand." },
  { icon: ScanLine, title: "Fit all four corners", body: "We'll take the photo automatically when it's in focus." },
] as const

export function CameraAccessScreen() {
  const setStep = useVerificationStore((s) => s.setStep)
  const documentType = useVerificationStore((s) => s.documentType)
  const isPassport = documentType === "passport"

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-6 pt-4 pb-4">
        <h1 className="sv-h1 mb-2">
          {isPassport ? "Photograph your passport" : "Photograph your ID card"}
        </h1>
        <p className="sv-lede mb-6">
          {isPassport
            ? "Open it to the page with your photo. A few tips for a clear picture:"
            : "We'll take the front first, then the back. A few tips for a clear picture:"}
        </p>

        <DocGuideArt isPassport={isPassport} />

        <ul className="sv-card sv-list mt-6">
          {TIPS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="sv-list-item">
              <span className="sv-icon-tile" aria-hidden>
                <Icon size={19} />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[15px] font-semibold leading-tight">{title}</p>
                <p className="mt-1 text-[13.5px] leading-snug text-(--sv-ink-3)">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="sv-actions">
        <button type="button" onClick={() => setStep("id-front")} className="sv-btn sv-btn-primary">
          <Camera size={18} aria-hidden />
          Open camera
        </button>
        <p className="text-center text-[12px] text-(--sv-ink-3)">
          Your browser will ask for camera access. Tap <strong className="font-semibold">Allow</strong>.
        </p>
      </div>
    </div>
  )
}

/** Small dark viewfinder preview showing what a good capture looks like. */
function DocGuideArt({ isPassport }: { isPassport: boolean }) {
  return (
    <div
      className="relative mx-auto flex h-36 w-full items-center justify-center overflow-hidden rounded-2xl bg-[#11141B]"
      aria-hidden
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.08),transparent_70%)]" />
      <div className={`relative -mt-5 ${isPassport ? "h-24 w-17" : "h-22 w-36"}`}>
        <div className="absolute inset-0 rounded-lg bg-(--sv-brand) opacity-90" />
        <div className="absolute left-2.5 top-2.5 h-8 w-6 rounded-sm bg-white/30" />
        <div className="absolute left-11 right-3 top-3 space-y-1.5">
          <div className="h-1 rounded-full bg-white/50" />
          <div className="h-1 w-3/4 rounded-full bg-white/50" />
        </div>
        {(["-top-1.5 -left-1.5 border-t-2 border-l-2 rounded-tl-lg", "-top-1.5 -right-1.5 border-t-2 border-r-2 rounded-tr-lg", "-bottom-1.5 -left-1.5 border-b-2 border-l-2 rounded-bl-lg", "-bottom-1.5 -right-1.5 border-b-2 border-r-2 rounded-br-lg"] as const).map((c) => (
          <div key={c} className={`absolute h-5 w-5 border-[#4ADE80] ${c}`} />
        ))}
      </div>
      <div className="absolute bottom-2.5 inline-flex items-center gap-1.5 rounded-full bg-[rgba(22,163,74,0.92)] px-2.5 py-1 text-[11px] font-semibold text-white">
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Like this
      </div>
    </div>
  )
}
