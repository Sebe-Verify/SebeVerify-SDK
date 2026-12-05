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
  const setStep = useVerificationStore((s) => s.setStep)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const isPassport = documentType === "passport"

  const handleCapture = (imageData: string) => {
    if (capturedImage) {
      setFrontImage(imageData)
      setStep(isPassport ? "review" : "id-back")
    } else {
      setCapturedImage(imageData)
    }
  }

  return (
    <CameraCapture
      title={isPassport ? "Passport photo page" : "Front of your ID card"}
      instructions={isPassport ? "Open your passport to the page with your photo." : "Place the side with your photo inside the frame."}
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
  const setStep = useVerificationStore((s) => s.setStep)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)

  const handleCapture = (imageData: string) => {
    if (capturedImage) {
      setBackImage(imageData)
      setStep("review")
    } else {
      setCapturedImage(imageData)
    }
  }

  return (
    <CameraCapture
      title="Back of your ID card"
      instructions="Turn your card over. Make sure any barcode is fully visible."
      onCapture={handleCapture}
      onRetake={() => setCapturedImage(null)}
      capturedImage={capturedImage}
      overlayType="document"
    />
  )
}
