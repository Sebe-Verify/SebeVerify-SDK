"use client"

import { useState, useEffect, useRef, useCallback, type ReactNode } from "react"
import { Category } from "@mediapipe/tasks-vision"
import { useVerificationStore } from "@/lib/verification-store"
import {
  livenessChallengeRequest,
  parseHostedAuth,
  parseLivenessChallenge,
  type ServerMove,
} from "@/lib/hosted-session"
import { useLiveness } from "./liveness-context"
import { toGrayscale, laplacianVariance, meanBrightness } from "@/lib/image-quality"
import { circleView, snapshotSize, toCircle } from "@/lib/camera-view"
import { ArrowRight, Loader2, CheckCircle2, Smile, Eye, ArrowLeft, ArrowRight as ArrowRightIcon, Camera, CameraOff, Glasses, Sun, RotateCcw, ScanFace } from "lucide-react"

// Baseline-capture timings — kept here so the analyze loop and the UI agree
const BASELINE_HOLD_MS = 800        // how long the face must stay centered before snap
const BASELINE_CONFIRM_MS = 700     // how long "Got it!" stays on screen before challenges start

// Image-quality check
// Sampled at QUALITY_INTERVAL_MS over the central QUALITY_FACE_FRAC of the camera square,
// which is where the face sits once aligned. Quality must hold for QUALITY_HOLD_MS before
// we surface the hint, otherwise a single transient frame would flicker the UI.
const QUALITY_INTERVAL_MS = 250
const QUALITY_HOLD_MS = 500
const QUALITY_CANVAS_SIZE = 192
const QUALITY_FACE_FRAC = 0.6
// Faces carry less high-frequency detail than printed documents, so the Laplacian
// floor is much lower than the document detector's (40).
const QUALITY_SHARPNESS_MIN = 15
const QUALITY_BRIGHTNESS_MIN = 60
const QUALITY_BRIGHTNESS_MAX = 225

type ImageQuality = "ok" | "too_dark" | "too_bright" | "too_blurry"

type ChallengeType = "smile" | "blink" | "turn_head_left" | "turn_head_right"
const ALL_CHALLENGES: ChallengeType[] = ["smile", "blink", "turn_head_left", "turn_head_right"]

// The server's names for the same moves. The server picks them and checks the
// photos; this page only coaches the user and takes one photo per move.
const FROM_SERVER_MOVE: Record<ServerMove, ChallengeType> = {
  turn_left: "turn_head_left",
  turn_right: "turn_head_right",
  blink: "blink",
  smile: "smile",
}

/** Three moves picked here. Only for mock mode, or an API without challenges. */
function localChallenges(): ChallengeType[] {
  return [...ALL_CHALLENGES].sort(() => 0.5 - Math.random()).slice(0, 3)
}

const CHALLENGE_LABELS: Record<ChallengeType, string> = {
  smile:           "Smile",
  blink:           "Blink slowly",
  turn_head_left:  "Turn your head left",
  turn_head_right: "Turn your head right",
}

const CHALLENGE_ICONS: Record<ChallengeType, ReactNode> = {
  smile:           <Smile size={16} className="shrink-0" />,
  blink:           <Eye size={16} className="shrink-0" />,
  turn_head_left:  <ArrowLeft size={16} className="shrink-0" />,
  turn_head_right: <ArrowRightIcon size={16} className="shrink-0" />,
}

const SELFIE_TIPS = [
  { icon: Sun, title: "Face the light", body: "Stand where your face is evenly lit, not with a window behind you." },
  { icon: Glasses, title: "Show your whole face", body: "Take off glasses, hats or masks." },
  { icon: ScanFace, title: "Follow the prompts", body: "You'll be asked to smile, blink or turn your head." },
] as const

/** Short briefing before the camera opens. Explaining the movements up front lowers liveness failures. */
export function SelfieCapture() {
  const [ready, setReady] = useState(false)
  const selfieNotice = useVerificationStore((s) => s.selfieNotice)
  const setSelfieNotice = useVerificationStore((s) => s.setSelfieNotice)
  if (ready) return <SelfieCamera />

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-6 pt-4 pb-4">
        <h1 className="sv-h1 mb-2">Now, a quick selfie</h1>
        <p className="sv-lede mb-6">
          We&apos;ll compare it with the photo on your ID. It takes about 20 seconds.
        </p>
        {selfieNotice && (
          <p className="sv-card mb-6 px-4 py-3 text-[14px] font-medium text-(--sv-ink-2)" role="alert">
            {selfieNotice}
          </p>
        )}

        <div className="relative mx-auto mb-6 flex h-32 w-32 items-center justify-center" aria-hidden>
          <svg className="absolute inset-0" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="48" fill="none" stroke="var(--sv-ink)" strokeWidth="1.5" pathLength={100} strokeDasharray="5.33 3" strokeLinecap="round" transform="rotate(-90 50 50)" />
          </svg>
          <div className="flex h-24 w-24 items-center justify-center rounded-full border border-(--sv-hairline) bg-(--sv-card) shadow-(--sv-shadow-card)">
            <ScanFace size={44} strokeWidth={1.5} className="text-(--sv-ink)" />
          </div>
        </div>

        <ul className="sv-card sv-list">
          {SELFIE_TIPS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="sv-list-item">
              <span className="sv-icon-tile" aria-hidden><Icon size={19} /></span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[15px] font-semibold leading-tight">{title}</p>
                <p className="mt-1 text-[13.5px] leading-snug text-(--sv-ink-3)">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="sv-actions">
        <button
          type="button"
          onClick={() => {
            setSelfieNotice(null)
            setReady(true)
          }}
          className="sv-btn sv-btn-primary"
        >
          <Camera size={18} aria-hidden />
          I&apos;m ready
        </button>
      </div>
    </div>
  )
}

function SelfieCamera() {
  const { setSelfieImage, setLivenessImages, setLivenessChallenge, submitVerification } = useVerificationStore()

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { landmarker, initLivenessEngine, isInitializing, error: mpError } = useLiveness()

  const [challenges, setChallenges] = useState<ChallengeType[]>([])
  const [currentChallengeIndex, setCurrentChallengeIndex] = useState(0)
  const [livenessPassed, setLivenessPassed] = useState(false)
  const [capturedSnapshots, setCapturedSnapshots] = useState<string[]>([])
  const cooldownRef = useRef(false)

  // Baseline (neutral, centered) selfie — captured before challenges and sent to backend for face matching
  const [baselineImage, setBaselineImage] = useState<string | null>(null)
  const baselineImageRef = useRef<string | null>(null)
  const baselineHoldStartRef = useRef<number>(0)
  const [baselineJustCaptured, setBaselineJustCaptured] = useState(false)

  const [faceAligned, setFaceAligned] = useState(false)
  const [faceStatus, setFaceStatus] = useState<"none" | "too_far" | "too_close" | "off_center" | "aligned">("none")
  const faceAlignedRef = useRef(false)
  const streamRef = useRef<MediaStream | null>(null)
  // 1 for a 16:9 stream; 4/3 when the camera gives the full 4:3 sensor (see lib/camera-view).
  const [previewZoom, setPreviewZoom] = useState(1)

  const [imageQuality, setImageQuality] = useState<ImageQuality>("ok")
  const imageQualityRef = useRef<ImageQuality>("ok")
  const qualityCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const lastQualityCheckRef = useRef(0)
  const qualityCandidateRef = useRef<ImageQuality>("ok")
  const qualityCandidateSinceRef = useRef<number>(0)

  const [cameraError, setCameraError] = useState<string | null>(null)
  const cameraAttemptRef = useRef(0)

  // Start the front camera. Each call bumps the attempt id so a late stream from an
  // older attempt (or after unmount) is stopped instead of attached.
  const startCamera = useCallback(() => {
    const attempt = ++cameraAttemptRef.current
    setCameraError(null)

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError("This browser can't use the camera. Open the link in Safari or Chrome.")
          return
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          // Ask for the full 4:3 sensor. Held upright, a 16:9 stream crops away
          // the area beside the face, which the server's anti-spoofing check
          // needs. The circle zooms in, so the face looks as big as before
          // (lib/camera-view). A camera that only gives 16:9 works as before.
          video: {
            facingMode: "user",
            width: { ideal: 1920 },
            height: { ideal: 1440 },
            aspectRatio: { ideal: 4 / 3 },
          },
          audio: false,
        })
        if (attempt !== cameraAttemptRef.current) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      } catch (err) {
        if (attempt !== cameraAttemptRef.current) return
        const name = err instanceof Error ? err.name : ""
        setCameraError(
          name === "NotAllowedError"
            ? "Camera access is blocked. Allow camera access for this site in your browser settings, then try again."
            : name === "NotFoundError"
            ? "We couldn't find a front camera on this device."
            : "We couldn't start the camera. Close other apps that use it, then try again."
        )
      }
    }
    void start()
  }, [])

  useEffect(() => {
    startCamera()
    const video = videoRef.current
    return () => {
      cameraAttemptRef.current++
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
      if (video) video.srcObject = null
    }
  }, [startCamera])

  // Ask the server which moves to do (SERVER_LIVENESS_PLAN.md §6). The
  // baseline selfie is taken meanwhile; the moves start once they are here.
  useEffect(() => {
    let cancelled = false
    setLivenessChallenge(null)
    const state = useVerificationStore.getState()
    const request = livenessChallengeRequest(
      process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000",
      parseHostedAuth({
        projectId: state.projectId,
        sessionId: state.sessionId,
        clientToken: state.clientToken,
      }),
    )
    if (!request) {
      setChallenges(localChallenges())
      return
    }
    void (async () => {
      try {
        const res = await fetch(request.url, { method: "POST", headers: request.headers })
        const challenge = res.ok ? parseLivenessChallenge(await res.json()) : null
        if (cancelled) return
        if (challenge) {
          setLivenessChallenge(challenge)
          setChallenges(challenge.moves.map((m) => FROM_SERVER_MOVE[m]))
          return
        }
      } catch {
        // Network trouble: fall back below.
      }
      // An API without challenges, or a failed request: pick here, as
      // before. If the API needs a challenge, the upload says so and the
      // user is sent back to redo the selfie.
      if (!cancelled) setChallenges(localChallenges())
    })()
    return () => {
      cancelled = true
    }
  }, [setLivenessChallenge])

  useEffect(() => { void initLivenessEngine() }, [initLivenessEngine])

  useEffect(() => {
    if (challenges.length > 0 && currentChallengeIndex >= challenges.length && !livenessPassed) {
      setLivenessPassed(true)
    }
  }, [challenges.length, currentChallengeIndex, livenessPassed])

  const handleComplete = async () => {
    // Challenge snapshots prove liveness; baseline (neutral, centered) is what the backend uses for face matching
    setLivenessImages(capturedSnapshots)
    const faceMatchImage = baselineImage ?? capturedSnapshots[capturedSnapshots.length - 1]
    if (faceMatchImage) setSelfieImage(faceMatchImage)
    await submitVerification()
  }

  const updatePreviewZoom = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    setPreviewZoom(circleView(video.videoWidth, video.videoHeight).zoom)
  }, [])

  const captureSnapshot = useCallback((highQuality: boolean): string | null => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return null
    // Always the whole frame, not just what the circle shows: the area
    // around the face is what the anti-spoofing check looks at.
    // Baseline goes to face-matching → keep full source resolution & near-lossless JPEG.
    // Liveness frames are only used to prove motion → smaller + cheaper to upload.
    // Sizes cap the long side, so the face keeps as many pixels as before.
    const quality = highQuality ? 0.92 : 0.8
    const size = snapshotSize(video.videoWidth, video.videoHeight, highQuality ? 1920 : 1280)
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext("2d")
    if (!ctx) return null
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL("image/jpeg", quality)
  }, [])

  const checkImageQuality = useCallback(() => {
    const video = videoRef.current
    if (!video || video.readyState < 2 || video.videoWidth === 0) return

    if (!qualityCanvasRef.current) {
      const c = document.createElement("canvas")
      c.width = QUALITY_CANVAS_SIZE
      c.height = QUALITY_CANVAS_SIZE
      qualityCanvasRef.current = c
    }
    const canvas = qualityCanvasRef.current
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return

    // Draw the same square the user sees in the circle.
    const { side, sx, sy } = circleView(video.videoWidth, video.videoHeight)
    if (side <= 0) return
    try {
      ctx.drawImage(video, sx, sy, side, side, 0, 0, QUALITY_CANVAS_SIZE, QUALITY_CANVAS_SIZE)
    } catch {
      return
    }
    const pixels = ctx.getImageData(0, 0, QUALITY_CANVAS_SIZE, QUALITY_CANVAS_SIZE).data
    const gray = toGrayscale(pixels, QUALITY_CANVAS_SIZE, QUALITY_CANVAS_SIZE)

    const margin = Math.round(QUALITY_CANVAS_SIZE * (1 - QUALITY_FACE_FRAC) / 2)
    const region = {
      x: margin,
      y: margin,
      w: QUALITY_CANVAS_SIZE - margin * 2,
      h: QUALITY_CANVAS_SIZE - margin * 2,
    }
    const brightness = meanBrightness(gray, QUALITY_CANVAS_SIZE, QUALITY_CANVAS_SIZE, region)
    const sharpness = laplacianVariance(gray, QUALITY_CANVAS_SIZE, QUALITY_CANVAS_SIZE, region)

    let next: ImageQuality = "ok"
    if (brightness < QUALITY_BRIGHTNESS_MIN) next = "too_dark"
    else if (brightness > QUALITY_BRIGHTNESS_MAX) next = "too_bright"
    else if (sharpness < QUALITY_SHARPNESS_MIN) next = "too_blurry"

    const now = performance.now()
    if (next !== qualityCandidateRef.current) {
      qualityCandidateRef.current = next
      qualityCandidateSinceRef.current = now
    }
    // Promote candidate → committed only after it's been stable for QUALITY_HOLD_MS,
    // except "ok" recovers instantly so the user isn't stuck behind a stale warning.
    const shouldCommit = next === "ok" || now - qualityCandidateSinceRef.current >= QUALITY_HOLD_MS
    if (shouldCommit && next !== imageQualityRef.current) {
      imageQualityRef.current = next
      setImageQuality(next)
    }
  }, [])

  const lastVideoTimeRef = useRef<number>(-1)
  const analyzeRef = useRef<() => void>(() => {})
  const holdStartTimeRef = useRef<number>(0)

  analyzeRef.current = () => {
    if (!videoRef.current || !landmarker || livenessPassed) return
    const video = videoRef.current
    if (video.currentTime !== lastVideoTimeRef.current && video.readyState >= 2) {
      lastVideoTimeRef.current = video.currentTime

      const tNow = performance.now()
      if (tNow - lastQualityCheckRef.current >= QUALITY_INTERVAL_MS) {
        lastQualityCheckRef.current = tNow
        checkImageQuality()
      }

      const results = landmarker.detectForVideo(video, tNow)

      const landmarks = results.faceLandmarks?.[0]
      if (landmarks && landmarks.length > 263) {
        // Measure in the square the circle shows, so "too far" / "too close"
        // match what the user sees, whatever the stream's shape.
        const vw = video.videoWidth, vh = video.videoHeight
        const view = circleView(vw, vh)
        const toSquareX = (x: number) => toCircle(view, vw, vh, x, 0).x
        const toSquareY = (y: number) => toCircle(view, vw, vh, 0, y).y

        const xs = [landmarks[33].x, landmarks[263].x, landmarks[1].x].map(toSquareX)
        const ys = [landmarks[10].y, landmarks[152].y].map(toSquareY)
        const faceLeft = Math.min(...xs), faceRight = Math.max(...xs)
        const faceTop = Math.min(...ys), faceBottom = Math.max(...ys)
        const faceCenterX = (faceLeft + faceRight) / 2
        const faceCenterY = (faceTop + faceBottom) / 2
        const faceWidth = faceRight - faceLeft
        const cx = 0.5, cy = 0.5, r = 0.425

        const centered = Math.abs(faceCenterX - cx) < 0.25 && Math.abs(faceCenterY - cy) < 0.28
        const goodSize = faceWidth > 0.22 && faceWidth < 0.38
        const fullyIn = faceLeft > (cx - r) && faceRight < (cx + r) && faceTop > (cy - r) && faceBottom < (cy + r)
        const aligned = centered && goodSize && fullyIn

        setFaceAligned(aligned)
        faceAlignedRef.current = aligned

        if (aligned) setFaceStatus("aligned")
        else if (faceWidth < 0.22) setFaceStatus("too_far")
        else if (faceWidth > 0.38) setFaceStatus("too_close")
        else if (!centered) setFaceStatus("off_center")
        else setFaceStatus("none")
      } else {
        setFaceAligned(false)
        faceAlignedRef.current = false
        setFaceStatus("none")
      }

      if (!faceAlignedRef.current) {
        holdStartTimeRef.current = 0
        baselineHoldStartRef.current = 0
      } else if (!baselineImageRef.current) {
        // Phase 1 — capture a neutral, centered baseline before any challenge expression distorts the face.
        // This image is what the backend uses for face matching against the ID, so refuse to capture if
        // the frame is blurry or badly lit — a bad baseline causes a downstream face-match failure.
        if (imageQualityRef.current !== "ok") {
          baselineHoldStartRef.current = 0
        } else if (baselineHoldStartRef.current === 0) {
          baselineHoldStartRef.current = performance.now()
        } else if (performance.now() - baselineHoldStartRef.current >= BASELINE_HOLD_MS) {
          const snap = captureSnapshot(true)
          if (snap) {
            baselineImageRef.current = snap
            setBaselineImage(snap)
            setBaselineJustCaptured(true)
            // Block challenge evaluation while the "Got it!" confirmation is showing
            cooldownRef.current = true
            setTimeout(() => {
              setBaselineJustCaptured(false)
              cooldownRef.current = false
            }, BASELINE_CONFIRM_MS)
          }
        }
      } else if (!cooldownRef.current && results.faceBlendshapes && results.faceBlendshapes.length > 0) {
        const shapes: Category[] = results.faceBlendshapes[0].categories
        const currentChallenge = challenges[currentChallengeIndex]
        let passed = false

        if (currentChallenge === "smile") {
          const L = shapes.find(s => s.categoryName === "mouthSmileLeft")?.score ?? 0
          const R = shapes.find(s => s.categoryName === "mouthSmileRight")?.score ?? 0
          if (L > 0.5 && R > 0.5) passed = true
        } else if (currentChallenge === "blink") {
          const L = shapes.find(s => s.categoryName === "eyeBlinkLeft")?.score ?? 0
          const R = shapes.find(s => s.categoryName === "eyeBlinkRight")?.score ?? 0
          if (L > 0.4 && R > 0.4) passed = true
        } else if (currentChallenge === "turn_head_left" || currentChallenge === "turn_head_right") {
          if (results.facialTransformationMatrixes?.length > 0) {
            const data = results.facialTransformationMatrixes[0].data
            const yaw = Math.atan2(-data[8], Math.sqrt(data[9] ** 2 + data[10] ** 2)) * 180 / Math.PI
            if (currentChallenge === "turn_head_left" && yaw < -20) passed = true
            if (currentChallenge === "turn_head_right" && yaw > 20) passed = true
          }
        }

        if (passed) {
          if (holdStartTimeRef.current === 0) {
            holdStartTimeRef.current = performance.now()
          } else {
            const required = currentChallenge === "blink" ? 150 : 800
            if (performance.now() - holdStartTimeRef.current >= required) {
              cooldownRef.current = true
              holdStartTimeRef.current = 0
              const snap = captureSnapshot(false)
              setCapturedSnapshots(prev => snap ? [...prev, snap] : prev)
              setCurrentChallengeIndex(ci => {
                const next = ci + 1
                // Haptic cue: short pulse between challenges, longer double-pulse on the final
                // pass so the user feels "done!" distinctly from "next up".
                if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                  navigator.vibrate(next < challenges.length ? 80 : [60, 60, 120])
                }
                if (next < challenges.length) setTimeout(() => { cooldownRef.current = false }, 2500)
                return next
              })
            }
          }
        } else {
          holdStartTimeRef.current = 0
        }
      }
    }
  }

  useEffect(() => {
    if (!landmarker || livenessPassed) return
    let active = true
    const loop = () => { if (active) { analyzeRef.current(); requestAnimationFrame(loop) } }
    requestAnimationFrame(loop)
    return () => { active = false }
  }, [landmarker, livenessPassed])

  const completedCount = currentChallengeIndex
  const currentChallenge = challenges[currentChallengeIndex]

  const baselineCaptured = !!baselineImage

  // While we're trying to capture the baseline, quality issues override the generic
  // "Hold still" prompt — the user needs to know *why* we're not snapping yet.
  const showQualityHint = faceAligned && !baselineCaptured && imageQuality !== "ok"
  const qualityHintText =
    imageQuality === "too_dark"   ? "Move to a brighter area"
    : imageQuality === "too_bright" ? "Reduce direct light on your face"
    : imageQuality === "too_blurry" ? "Hold the camera steady"
    : ""

  // Hint pill text
  const hintText = (): string => {
    if (isInitializing) return "Loading face detection…"
    if (mpError) return "Face detection unavailable"
    if (livenessPassed) return "All checks complete"
    if (!faceAligned) {
      if (faceStatus === "too_far") return "Move closer"
      if (faceStatus === "too_close") return "Move back a little"
      if (faceStatus === "off_center") return "Center your face"
      return "Look at the camera"
    }
    if (baselineJustCaptured) return "Got it — starting checks…"
    if (!baselineCaptured) return showQualityHint ? qualityHintText : "Hold still…"
    if (currentChallenge) return CHALLENGE_LABELS[currentChallenge]
    return "Hold still…"
  }

  // Title shown above circle
  const titleText = livenessPassed
    ? "All done!"
    : baselineJustCaptured
    ? "Got it!"
    : showQualityHint
    ? qualityHintText
    : faceAligned && !baselineCaptured
    ? "Hold still…"
    : faceAligned && currentChallenge
    ? CHALLENGE_LABELS[currentChallenge]
    : "Center your face"

  const totalSteps = 1 + challenges.length
  const doneSteps = (baselineCaptured ? 1 : 0) + Math.min(completedCount, challenges.length)
  const ringProgress = livenessPassed ? 1 : challenges.length ? doneSteps / totalSteps : 0
  const ringTone = livenessPassed || baselineJustCaptured
    ? "var(--sv-success)"
    : faceStatus === "too_close"
    ? "var(--sv-warning)"
    : "var(--sv-brand)"

  // ── Camera blocked / unavailable ───────────────────────────────────────────
  if (cameraError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
        <div className="sv-status-mark mb-5" data-tone="neutral" aria-hidden>
          <CameraOff size={26} strokeWidth={1.75} />
        </div>
        <h1 className="sv-h2 mb-2">We can&apos;t use your camera</h1>
        <p className="sv-lede mb-8 max-w-xs" role="alert">{cameraError}</p>
        <button type="button" onClick={startCamera} className="sv-btn sv-btn-primary max-w-xs">
          <RotateCcw size={17} aria-hidden /> Try again
        </button>
      </div>
    )
  }

  const pillIcon = isInitializing ? (
    <Loader2 size={15} className="shrink-0 animate-spin text-(--sv-brand)" />
  ) : livenessPassed || baselineJustCaptured ? (
    <CheckCircle2 size={15} className="shrink-0 text-(--sv-success)" />
  ) : faceAligned && !baselineCaptured ? (
    <Camera size={15} className="shrink-0 text-(--sv-brand)" />
  ) : baselineCaptured && currentChallenge ? (
    <span className="text-(--sv-brand)">{CHALLENGE_ICONS[currentChallenge]}</span>
  ) : null

  return (
    <div className="flex flex-1 flex-col">
      {/* Instruction */}
      <div className="px-6 pt-2 pb-2 text-center">
        <h1 className="sv-h1 mb-1.5 text-[26px]" aria-live="polite">{titleText}</h1>
        <p className="sv-lede text-[14px]">
          {livenessPassed
            ? "Your selfie check is complete."
            : baselineJustCaptured
            ? "Next, a few quick movements."
            : faceAligned && !baselineCaptured
            ? "Taking a reference photo to match with your ID."
            : "Position your face inside the circle."}
        </p>
      </div>

      {/* Camera circle with progress ring */}
      <div className="flex flex-1 flex-col items-center justify-center px-8 py-4">
        <div className="relative aspect-square w-full max-w-75">
          <svg className="absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)] -rotate-90" viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="48" fill="none" stroke="var(--sv-hairline)" strokeWidth="2" />
            <circle
              cx="50" cy="50" r="48" fill="none" opacity={ringProgress > 0 ? 1 : 0}
              stroke={ringTone} strokeWidth="2.5" strokeLinecap="round"
              pathLength={100} strokeDasharray="100" strokeDashoffset={100 - ringProgress * 100}
              style={{ transition: "stroke-dashoffset 0.6s var(--sv-ease), stroke 0.3s" }}
            />
          </svg>

          <div className="absolute inset-0 overflow-hidden rounded-full bg-[#1C1F2A]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-hidden
              onLoadedMetadata={updatePreviewZoom}
              onResize={updatePreviewZoom}
              className="absolute inset-0 h-full w-full object-cover"
              // Mirrored, and zoomed to the square the circle shows (lib/camera-view).
              style={{ transform: `scale(${-previewZoom}, ${previewZoom})` }}
            />
            {/* Face guide — dashed until the face lines up */}
            <div
              className={`absolute inset-0 rounded-full border-[3px] transition-all duration-500 ${
                livenessPassed || baselineJustCaptured
                  ? "border-(--sv-success)"
                  : faceAligned
                  ? "border-transparent"
                  : faceStatus === "too_close"
                  ? "border-(--sv-warning)"
                  : "border-dashed border-white/40"
              }`}
              aria-hidden
            />
            {livenessPassed && (
              <div className="absolute inset-0 flex items-center justify-center bg-(--sv-success)/25">
                <div className="sv-pop-in flex h-16 w-16 items-center justify-center rounded-full bg-(--sv-success) text-white shadow-lg">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path className="sv-check-draw" d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
            )}
          </div>

          {/* Current challenge badge */}
          {baselineCaptured && currentChallenge && !livenessPassed && !baselineJustCaptured && (
            <div
              key={currentChallenge}
              className="sv-pop-in absolute -bottom-4 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-(--sv-ink) text-white ring-4 ring-(--sv-paper) [&_svg]:h-5.5 [&_svg]:w-5.5"
              aria-hidden
            >
              {CHALLENGE_ICONS[currentChallenge]}
            </div>
          )}
        </div>

        {/* Status pill */}
        <div className="mt-9 flex items-center gap-2 rounded-full border border-(--sv-hairline) bg-(--sv-card) px-4 py-2.5 shadow-sm" role="status" aria-live="polite">
          {pillIcon}
          <span className="text-[14px] font-medium text-(--sv-ink-2)">{hintText()}</span>
        </div>

        {mpError && !isInitializing && (
          <button type="button" onClick={() => void initLivenessEngine()} className="sv-btn sv-btn-ghost mt-2 w-auto text-(--sv-brand)!">
            <RotateCcw size={15} aria-hidden /> Retry face detection
          </button>
        )}

        {/* Check counter */}
        {!livenessPassed && challenges.length > 0 && baselineCaptured && (
          <p className="mt-3 text-[12.5px] font-medium text-(--sv-ink-3)">
            Check {Math.min(completedCount + 1, challenges.length)} of {challenges.length}
          </p>
        )}
      </div>

      {/* Hidden canvas for snapshots */}
      <canvas ref={canvasRef} className="hidden" />

      <div className="sv-actions pb-[max(16px,env(safe-area-inset-bottom))]">
        {livenessPassed ? (
          <button type="button" onClick={() => void handleComplete()} className="sv-btn sv-btn-primary">
            Submit verification
            <ArrowRight size={18} aria-hidden />
          </button>
        ) : (
          <p className="flex h-13.5 items-center justify-center text-center text-[12.5px] text-(--sv-ink-3)">
            Your camera feed stays on this device. Only the photos are sent.
          </p>
        )}
      </div>
    </div>
  )
}
