"use client"

import { useRef, useState, useCallback, useEffect, type ReactNode } from "react"
import { Check, CameraOff, RotateCcw, SwitchCamera, Zap, ZapOff } from "lucide-react"
import { useDocumentDetection } from "@/hooks/useDocumentDetection"

let activeGlobalStream: MediaStream | null = null

const killGlobalStream = () => {
  if (activeGlobalStream) {
    activeGlobalStream.getTracks().forEach(t => { t.enabled = false; t.stop() })
    activeGlobalStream = null
  }
}

/** Once the document is stably detected, wait this long (shown as a ring on the shutter) then capture. */
const AUTO_CAPTURE_MS = 900
/** If detection never succeeds, let the user take the photo by hand after this long. */
const MANUAL_FALLBACK_MS = 8000

interface CameraCaptureProps {
  onCapture: (imageData: string) => void
  onRetake?: () => void
  capturedImage?: string | null
  /** Heading above the viewfinder, e.g. "Front of your ID card" */
  title: string
  /** One-line instruction under the heading */
  instructions: ReactNode
  overlayType?: "document" | "selfie"
  documentAspectRatio?: number
  videoRef?: React.RefObject<HTMLVideoElement | null>
  hideControls?: boolean
}

export function CameraCapture({
  onCapture,
  onRetake,
  capturedImage,
  title,
  instructions,
  overlayType = "document",
  documentAspectRatio = 1.6,
  videoRef: externalVideoRef,
  hideControls = false,
}: CameraCaptureProps) {
  const internalVideoRef = useRef<HTMLVideoElement>(null)
  const videoRef = externalVideoRef || internalVideoRef
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoContainerRef = useRef<HTMLDivElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isReady, setIsReady] = useState(false)
  const [facingMode, setFacingMode] = useState<"user" | "environment">(
    overlayType === "selfie" ? "user" : "environment"
  )
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [manualAllowed, setManualAllowed] = useState(false)
  const [flashKey, setFlashKey] = useState(0)

  const detectionEnabled = overlayType === "document" && !capturedImage && isReady
  const { isDocumentDetected, lightingIssue } = useDocumentDetection({
    videoRef,
    containerRef: videoContainerRef,
    enabled: detectionEnabled,
    aspectRatio: documentAspectRatio,
  })

  const stopCamera = useCallback(() => {
    if (videoRef?.current) videoRef.current.srcObject = null
    killGlobalStream()
    setStream(null)
    setIsReady(false)
    setTorchSupported(false)
    setTorchOn(false)
  }, [videoRef])

  const toggleTorch = useCallback(async () => {
    if (!stream) return
    const [track] = stream.getVideoTracks()
    if (!track) return
    const next = !torchOn
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      setTorchOn(next)
    } catch {
      // Torch not actually controllable on this device — disable the button so we don't try again
      setTorchSupported(false)
    }
  }, [stream, torchOn])

  const isRequestingRef = useRef(false)

  const startCamera = useCallback(async (overrideFacing?: "user" | "environment") => {
    if (isRequestingRef.current) return
    const mode = overrideFacing ?? facingMode
    try {
      isRequestingRef.current = true
      setError(null)

      if (typeof window !== "undefined" && !window.isSecureContext && window.location.hostname !== "localhost") {
        setError("The camera only works on a secure (https) page. Open this link over https and try again.")
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser can't use the camera. Open the link in Safari or Chrome.")
        return
      }

      killGlobalStream()
      setStream(null)

      let mediaStream: MediaStream | null = null
      let attempts = 0
      let lastError: unknown = null

      while (attempts < 6) {
        try {
          await new Promise(r => setTimeout(r, attempts === 0 ? 300 : 800))
          const focusConstraint = { focusMode: "continuous", advanced: [{ focusMode: "continuous" }] } as unknown as MediaTrackConstraints
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1080 }, ...focusConstraint },
            audio: false,
          })
          try {
            const [track] = mediaStream.getVideoTracks()
            if (track && "applyConstraints" in track) await track.applyConstraints(focusConstraint)
          } catch { /* not supported */ }
          break
        } catch (err) {
          lastError = err
          const name = err instanceof Error ? err.name : ""
          if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
            attempts++
          } else {
            throw err
          }
        }
      }

      if (!mediaStream) throw lastError
      if (activeGlobalStream && activeGlobalStream !== mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop())
        return
      }
      activeGlobalStream = mediaStream
      setStream(mediaStream)
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err))
      if (e.name === "AbortError" || e.message.includes("Timeout")) {
        setError("The camera took too long to start. Close other apps that use the camera, then try again.")
      } else if (e.name === "NotAllowedError") {
        setError("Camera access is blocked. Allow camera access for this site in your browser settings, then try again.")
      } else if (e.name === "NotFoundError") {
        setError("We couldn't find a camera on this device.")
      } else {
        setError(`We couldn't start the camera (${e.name}). Check your camera permissions and try again.`)
      }
    } finally {
      isRequestingRef.current = false
    }
  }, [facingMode])

  useEffect(() => () => { stopCamera() }, [stopCamera])

  useEffect(() => {
    if (videoRef.current && stream && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream
      videoRef.current.onloadedmetadata = () => setIsReady(true)
      videoRef.current.onplay = () => setIsReady(true)
      videoRef.current.play().catch(() => {})
    }
    if (!stream) return
    const [track] = stream.getVideoTracks()
    // Torch is Chromium-only and only on the rear/environment camera. getCapabilities()
    // may not exist on older browsers, hence the optional chain + cast.
    const caps = (track && "getCapabilities" in track ? track.getCapabilities() : undefined) as
      | (MediaTrackCapabilities & { torch?: boolean })
      | undefined
    setTorchSupported(!!caps?.torch)
    setTorchOn(false)
  }, [stream])

  const captureImage = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return
    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    if (overlayType === "document") {
      const container = videoContainerRef.current
      const vw = video.videoWidth, vh = video.videoHeight
      let visW: number, visH: number, visX: number, visY: number
      if (container && container.clientWidth > 0 && container.clientHeight > 0) {
        const srcA = vw / vh, dstA = container.clientWidth / container.clientHeight
        if (srcA > dstA) { visH = vh; visW = vh * dstA; visX = (vw - visW) / 2; visY = 0 }
        else { visW = vw; visH = vw / dstA; visX = 0; visY = (vh - visH) / 2 }
      } else { visW = vw; visH = vh; visX = 0; visY = 0 }
      const isPortrait = documentAspectRatio < 1
      let gw = isPortrait ? visH * 0.85 * documentAspectRatio : visW * 0.85
      let gh = gw / documentAspectRatio
      if (gh > visH * 0.85) { gh = visH * 0.85; gw = gh * documentAspectRatio }
      if (gw > visW * 0.85) { gw = visW * 0.85; gh = gw / documentAspectRatio }
      canvas.width = Math.round(gw); canvas.height = Math.round(gh)
      ctx.drawImage(video, visX + (visW - gw) / 2, visY + (visH - gh) / 2, gw, gh, 0, 0, canvas.width, canvas.height)
      onCapture(canvas.toDataURL("image/jpeg", 1.0))
    } else {
      const MAX_WIDTH = 480
      const scale = video.videoWidth > MAX_WIDTH ? MAX_WIDTH / video.videoWidth : 1
      canvas.width = video.videoWidth * scale; canvas.height = video.videoHeight * scale
      ctx.translate(canvas.width, 0); ctx.scale(-1, 1)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      onCapture(canvas.toDataURL("image/jpeg", 0.7))
    }
    // Shutter feedback: white flash + short haptic tick
    setFlashKey(k => k + 1)
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(30)
    stopCamera()
  }, [overlayType, onCapture, stopCamera, documentAspectRatio])

  const [hasAutoStarted, setHasAutoStarted] = useState(false)
  useEffect(() => {
    if (!hasAutoStarted && !capturedImage) { setHasAutoStarted(true); void startCamera() }
  }, [hasAutoStarted, capturedImage, startCamera])

  const toggleCamera = () => {
    const next = facingMode === "user" ? "environment" : "user"
    setFacingMode(next); void startCamera(next)
  }

  // Manual fallback: never leave someone stuck if detection can't lock on to their document.
  useEffect(() => {
    if (!isReady || capturedImage) { setManualAllowed(false); return }
    const t = setTimeout(() => setManualAllowed(true), MANUAL_FALLBACK_MS)
    return () => clearTimeout(t)
  }, [isReady, capturedImage])

  // Auto-capture once the document has been stable in the frame for AUTO_CAPTURE_MS.
  const captureRef = useRef(captureImage)
  captureRef.current = captureImage
  const armed = overlayType === "document" && isReady && isDocumentDetected && !capturedImage
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => captureRef.current(), AUTO_CAPTURE_MS)
    return () => clearTimeout(t)
  }, [armed])

  const canCapture = isReady && (overlayType === "document" ? isDocumentDetected || manualAllowed : true)

  // ── Error state ────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-white/25">
          <CameraOff size={26} strokeWidth={1.75} aria-hidden />
        </div>
        <h1 className="sv-h2 mb-2">We can&apos;t use your camera</h1>
        <p className="sv-lede mb-8 max-w-xs" role="alert">{error}</p>
        <button type="button" onClick={() => void startCamera()} className="sv-btn sv-btn-light max-w-xs">
          <RotateCcw size={17} aria-hidden /> Try again
        </button>
      </div>
    )
  }

  // ── Guidance copy ──────────────────────────────────────────────────────────
  const guide: { text: string; tone: "neutral" | "success" | "warning" } = !isReady
    ? { text: "Starting camera…", tone: "neutral" }
    : isDocumentDetected
    ? { text: "Hold still…", tone: "success" }
    : lightingIssue === "too_dark"
    ? { text: "Move to a brighter spot", tone: "warning" }
    : { text: "Fit the document inside the frame", tone: "neutral" }

  const guideState = isDocumentDetected ? "detected" : lightingIssue === "too_dark" ? "warning" : "idle"
  const isPortraitDoc = documentAspectRatio < 1

  return (
    <div className="flex flex-1 flex-col">
      {/* Heading */}
      <div className="px-6 pt-2 pb-5 text-center">
        <h1 className="sv-h2 mb-1.5">{capturedImage ? "Is your photo clear?" : title}</h1>
        <p className="sv-lede text-[14px]">
          {capturedImage ? "Check that all the details are sharp and readable." : instructions}
        </p>
      </div>

      {/* Viewfinder — its box keeps the document's aspect ratio, which the detection
          and crop maths depend on. Do not change its shape without updating both. */}
      <div className="flex flex-1 flex-col items-center justify-center px-5">
        <div
          ref={videoContainerRef}
          className="sv-viewfinder w-full"
          style={{
            aspectRatio: documentAspectRatio,
            maxWidth: isPortraitDoc ? `calc(50svh * ${documentAspectRatio})` : `calc(56svh * ${documentAspectRatio})`,
            ["--sv-doc-ratio" as string]: documentAspectRatio,
          }}
        >
          {capturedImage ? (
            <img src={capturedImage} alt="Your captured document" className="absolute inset-0 h-full w-full object-contain" />
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                aria-hidden
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${isReady ? "opacity-100" : "opacity-0"}`}
              />
              <div className="sv-guide" data-state={guideState} aria-hidden>
                <span className="sv-guide-corner tl" />
                <span className="sv-guide-corner tr" />
                <span className="sv-guide-corner bl" />
                <span className="sv-guide-corner br" />
                {isReady && !isDocumentDetected && <span className="sv-guide-scan" />}
              </div>
            </>
          )}
          {flashKey > 0 && <div key={flashKey} className="sv-flash" aria-hidden />}
        </div>

        {/* Live guidance — announced to screen readers as it changes */}
        <div className="mt-5 flex min-h-10 items-center justify-center">
          {capturedImage ? (
            <ul className="flex flex-wrap justify-center gap-2 text-[13px] text-(--sv-cam-text-2)" aria-label="Check that">
              {["Corners visible", "Text readable", "No glare"].map((c) => (
                <li key={c} className="inline-flex items-center gap-2 rounded-full bg-white/8 px-3 py-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-white/60" aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
          ) : (
            <div className="sv-cam-pill" data-tone={guide.tone} role="status" aria-live="polite">
              {guide.tone === "success" && <Check size={15} strokeWidth={3} aria-hidden />}
              {guide.text}
            </div>
          )}
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      {/* Controls */}
      {!hideControls && (
        <div className="px-6 pt-5 pb-[max(20px,env(safe-area-inset-bottom))]">
          {capturedImage ? (
            <div className="flex flex-col gap-2.5">
              <button type="button" onClick={() => onCapture(capturedImage)} className="sv-btn sv-btn-light">
                <Check size={18} strokeWidth={2.6} aria-hidden /> Use this photo
              </button>
              <button
                type="button"
                onClick={() => { onRetake?.(); void startCamera() }}
                className="sv-btn sv-btn-glass"
              >
                <RotateCcw size={17} aria-hidden /> Retake
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  disabled={!torchSupported}
                  className="sv-round-btn"
                  aria-label={torchOn ? "Turn off flashlight" : "Turn on flashlight"}
                  aria-pressed={torchOn}
                >
                  {torchOn ? <Zap size={20} fill="currentColor" /> : <ZapOff size={20} />}
                </button>

                <button
                  type="button"
                  onClick={captureImage}
                  disabled={!canCapture}
                  className="sv-shutter"
                  aria-label="Take photo"
                >
                  <svg className="sv-shutter-ring" viewBox="0 0 80 80" aria-hidden>
                    <circle cx="40" cy="40" r="37" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="4" />
                    {armed && (
                      <circle
                        cx="40" cy="40" r="37" fill="none" stroke="#4ADE80" strokeWidth="4" strokeLinecap="round"
                        pathLength={100} transform="rotate(-90 40 40)"
                        className="sv-shutter-arc" style={{ animationDuration: `${AUTO_CAPTURE_MS}ms` }}
                      />
                    )}
                  </svg>
                  <span className="sv-shutter-core" />
                </button>

                <button type="button" onClick={toggleCamera} className="sv-round-btn" aria-label="Switch camera">
                  <SwitchCamera size={20} />
                </button>
              </div>
              <p className="mt-4 min-h-9 text-center text-[12.5px] leading-snug text-(--sv-cam-text-2)">
                {manualAllowed && !isDocumentDetected
                  ? "Having trouble? Line up the document and tap the button to take the photo yourself."
                  : "Hold steady. We'll take the photo automatically."}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
