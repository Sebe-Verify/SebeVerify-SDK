"use client"

import { ArrowRight, ImageOff, RotateCcw } from "lucide-react"
import { useVerificationStore } from "@/lib/verification-store"
import { needsBack } from "@/lib/flow-steps"
import { cn } from "@/lib/utils"

export function ReviewDocument() {
  const documentType = useVerificationStore((s) => s.documentType)
  const frontImage = useVerificationStore((s) => s.frontImage)
  const backImage = useVerificationStore((s) => s.backImage)
  const setStep = useVerificationStore((s) => s.setStep)
  const goNext = useVerificationStore((s) => s.goNext)
  const withBack = useVerificationStore((s) => needsBack(s.sessionPlan, s.documentType))
  const setFrontImage = useVerificationStore((s) => s.setFrontImage)
  const setBackImage = useVerificationStore((s) => s.setBackImage)

  const isPassport = documentType === "passport"
  const ready = !!frontImage && (!withBack || !!backImage)

  const handleRetakeFront = () => { setFrontImage(""); setStep("id-camera-prep") }
  const handleRetakeBack = () => { setBackImage(""); setStep("id-back") }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-6 pt-4 pb-4">
        <h1 className="sv-h1 mb-2">Check your photos</h1>
        <p className="sv-lede mb-6">Make sure they&apos;re sharp and not cut off.</p>

        <div className={cn("grid gap-3", withBack && "grid-cols-2")}>
          <PhotoTile
            label={isPassport ? "Photo page" : "Front"}
            image={frontImage}
            aspect={isPassport ? "aspect-[50/71] max-h-80 mx-auto" : "aspect-[8/5]"}
            onRetake={handleRetakeFront}
          />
          {withBack && (
            <PhotoTile label="Back" image={backImage} aspect="aspect-[8/5]" onRetake={handleRetakeBack} />
          )}
        </div>

      </div>

      <div className="sv-actions">
        <button type="button" onClick={goNext} disabled={!ready} className="sv-btn sv-btn-primary">
          Looks good
          <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  )
}

function PhotoTile({
  label,
  image,
  aspect,
  onRetake,
}: {
  label: string
  image: string | null
  aspect: string
  onRetake: () => void
}) {
  return (
    <figure className="sv-card overflow-hidden p-2">
      <div className={cn("relative w-full overflow-hidden rounded-[10px] bg-(--sv-paper-2)", aspect)}>
        {image ? (
          <img src={image} alt={`${label} of your document`} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-(--sv-ink-3)">
            <ImageOff size={24} aria-hidden />
            <span className="text-[13px]">No photo yet</span>
          </div>
        )}
      </div>
      <figcaption className="flex items-center justify-between gap-1 pl-1.5 pt-2 pb-0.5">
        <span className="text-[14px] font-semibold">{label}</span>
        <button
          type="button"
          onClick={onRetake}
          className="-mr-1 inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-semibold text-(--sv-brand) transition-colors hover:bg-(--sv-brand-soft)"
          aria-label={`Retake ${label.toLowerCase()}`}
        >
          <RotateCcw size={14} aria-hidden />
          Retake
        </button>
      </figcaption>
    </figure>
  )
}
