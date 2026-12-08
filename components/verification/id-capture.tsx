"use client"

import { useState } from "react"
import { CameraCapture } from "./camera-capture"
import { useVerificationStore } from "@/lib/verification-store"

/**
 * CameraCapture calls onCapture twice: first with the fresh photo (we show it for review),
 * then again with the same photo when the user taps "Use this photo".
 */
export function IdFrontCapture() {
  const documentType = useVerificationStore((s) => s.documentType)
  const setFrontImage = useVerificationStore((s) => s.setFrontImage)
  const goNext = useVerificationStore((s) => s.goNext)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const isPassport = documentType === "passport"

  const handleCapture = (imageData: string) => {
    if (capturedImage) {
      setFrontImage(imageData)
      // The back of the card, or the review when the back isn't needed.
      goNext()
    } else {
      setCapturedImage(imageData)
    }
  }

  return (
    <CameraCapture
      title={isPassport ? "Passport photo page" : "Front of your ID card"}
      instructions={isPassport ? "Open to the page with your photo." : "Photo side up, inside the frame."}
      onCapture={handleCapture}
      onRetake={() => setCapturedImage(null)}
      capturedImage={capturedImage}
      overlayType="document"
      documentAspectRatio={isPassport ? 0.704 : 1.6}
    />
  )
}

export function IdBackCapture() {
  const setBackImage = useVerificationStore((s) => s.setBackImage)
  const goNext = useVerificationStore((s) => s.goNext)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)

  const handleCapture = (imageData: string) => {
    if (capturedImage) {
      setBackImage(imageData)
      goNext()
    } else {
      setCapturedImage(imageData)
    }
  }

  return (
    <CameraCapture
      title="Back of your ID card"
      instructions="Turn your card over."
      onCapture={handleCapture}
      onRetake={() => setCapturedImage(null)}
      capturedImage={capturedImage}
      overlayType="document"
    />
  )
}
