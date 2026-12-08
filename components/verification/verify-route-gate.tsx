"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Check, Copy, IdCard, Lock, ScanFace, Smartphone } from "lucide-react"
import {
  parseHostedAuth,
  parseSessionProgress,
  sessionProgressRequest,
  type SessionProgress,
} from "@/lib/hosted-session"
import { useVerificationStore } from "@/lib/verification-store"
import { handoffFor } from "@/lib/flow-steps"
import { LogoMark } from "@/components/logo-mark"

const MOBILE_UA =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|CriOS|FxiOS|EdgiOS/i

type VerifyRouteGateProps = {
  /** From server User-Agent so the first paint is not an endless spinner on phones */
  initialMobileFlow: boolean
  verifyPageUrl: string
  qrCodeImageUrl: string
  /** Called once when the phone has sent the photos. */
  onPhoneSubmitted?: () => void
  children: ReactNode
}

/** How often the laptop asks whether the phone is done. */
const POLL_MS = 3000

const STEP_ICONS = { scan: Smartphone, id: IdCard, selfie: ScanFace } as const


/**
 * Desktop vs phone is refined on the client. Server hint avoids a blank loading state on mobile.
 */
export function VerifyRouteGate({
  initialMobileFlow,
  verifyPageUrl,
  qrCodeImageUrl,
  onPhoneSubmitted,
  children,
}: VerifyRouteGateProps) {
  const [showFlow, setShowFlow] = useState(initialMobileFlow)

  useEffect(() => {
    const uaMobile = MOBILE_UA.test(navigator.userAgent)
    const hasTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0)
    setShowFlow(uaMobile && hasTouch)
  }, [])

  if (showFlow) return <>{children}</>

  return (
    <DesktopHandoff
      verifyPageUrl={verifyPageUrl}
      qrCodeImageUrl={qrCodeImageUrl}
      onPhoneSubmitted={onPhoneSubmitted}
    />
  )
}

/**
 * While the QR code shows, ask the API every few seconds whether the phone
 * has sent the photos. Stops when it has, when the session ends, or when
 * the API refuses the token. Skips a turn while the tab is hidden.
 */
function usePhoneProgress(): SessionProgress | null {
  const projectId = useVerificationStore((s) => s.projectId)
  const sessionId = useVerificationStore((s) => s.sessionId)
  const clientToken = useVerificationStore((s) => s.clientToken)
  const [progress, setProgress] = useState<SessionProgress | null>(null)

  useEffect(() => {
    const request = sessionProgressRequest(
      process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000",
      parseHostedAuth({ projectId, sessionId, clientToken }),
    )
    if (!request) return

    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(request.url, { headers: request.headers, cache: "no-store" })
          // Bad or old token, or an API without this route: keep the QR code.
          if (res.status === 401 || res.status === 403 || res.status === 404) return
          const next = res.ok ? parseSessionProgress(await res.json()) : null
          if (next && !stopped) {
            setProgress(next)
            if (next.submitted || next.sessionStatus !== "ACTIVE") return
          }
        } catch {
          // Network hiccup: try again on the next turn.
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS)
    }
    timer = setTimeout(tick, POLL_MS)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [projectId, sessionId, clientToken])

  return progress
}

function DesktopHandoff({
  verifyPageUrl,
  qrCodeImageUrl,
  onPhoneSubmitted,
}: {
  verifyPageUrl: string
  qrCodeImageUrl: string
  onPhoneSubmitted?: () => void
}) {
  const [copied, setCopied] = useState(false)
  const progress = usePhoneProgress()
  // Only the steps this session has: a liveness check never mentions an ID.
  // Until they are known, grey bars instead of a guess that then changes.
  const handoff = handoffFor(useVerificationStore((s) => s.sessionPlan))
  const planLoading = useVerificationStore((s) => s.sessionPlanLoading)
  const submitted = progress?.submitted === true
  const expired = !submitted && progress?.sessionStatus === "EXPIRED"

  useEffect(() => {
    if (submitted) onPhoneSubmitted?.()
  }, [submitted, onPhoneSubmitted])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(verifyPageUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked (permissions, insecure origin); the QR code still works
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-(--sv-paper) px-4 py-10">
      <main className="w-full max-w-215 overflow-hidden rounded-[28px] border border-(--sv-hairline) bg-(--sv-card) shadow-(--sv-shadow-pop) md:grid md:grid-cols-[1.1fr_1fr]">
        {/* Explanation */}
        <section className="flex flex-col p-8 md:p-11">
          <div className="mb-10 flex items-center gap-2.5">
            <LogoMark className="h-5 text-[#0042FD]" />
            <span className="text-[15px] font-semibold tracking-tight">SebeVerify</span>
          </div>

          <h1 className="sv-h1 mb-3 md:text-[32px]">Continue on your phone</h1>
          {planLoading ? (
            <div className="space-y-4" aria-busy="true">
              <div className="mb-8 h-4 w-3/4 animate-pulse rounded-md bg-(--sv-paper-2)" />
              {[0, 1].map((i) => (
                <div key={i} className="flex items-center gap-3.5">
                  <div className="h-10 w-10 animate-pulse rounded-xl bg-(--sv-paper-2)" />
                  <div className="h-4 w-48 animate-pulse rounded-md bg-(--sv-paper-2)" />
                </div>
              ))}
            </div>
          ) : (
          <>
          <p className="sv-lede mb-8 max-w-sm">{handoff.lede}</p>

          <ol className="space-y-4">
            {handoff.steps.map(({ kind, text }, i) => {
              const Icon = STEP_ICONS[kind]
              return (
                <li key={text} className="flex items-center gap-3.5">
                  <span className="sv-icon-tile relative">
                    <Icon size={19} aria-hidden />
                    <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-(--sv-brand) font-mono text-[10.5px] font-semibold text-white">
                      {i + 1}
                    </span>
                  </span>
                  <span className="text-[15px] text-(--sv-ink-2)">{text}</span>
                </li>
              )
            })}
          </ol>
          </>
          )}
        </section>

        {submitted || expired ? (
          <PhoneOutcome submitted={submitted} />
        ) : (
        <section className="flex flex-col items-center justify-center border-t border-(--sv-hairline) bg-(--sv-paper) p-8 md:border-t-0 md:border-l md:p-11">
          <div className="relative rounded-3xl bg-white p-5 shadow-(--sv-shadow-card) ring-1 ring-(--sv-hairline)">
            {qrCodeImageUrl ? (
              <img
                src={qrCodeImageUrl}
                alt="QR code that opens this verification on your phone"
                className="h-52 w-52 [image-rendering:pixelated]"
              />
            ) : (
              <div className="h-52 w-52 animate-pulse rounded-xl bg-(--sv-paper-2)" />
            )}
            {(["-top-px -left-px border-t-[3px] border-l-[3px] rounded-tl-3xl", "-top-px -right-px border-t-[3px] border-r-[3px] rounded-tr-3xl", "-bottom-px -left-px border-b-[3px] border-l-[3px] rounded-bl-3xl", "-bottom-px -right-px border-b-[3px] border-r-[3px] rounded-br-3xl"] as const).map((c) => (
              <span key={c} className={`pointer-events-none absolute h-8 w-8 border-(--sv-brand) ${c}`} aria-hidden />
            ))}
          </div>

          <p className="mt-6 text-[15px] font-semibold">Scan with your phone camera</p>
          <p className="mt-1 text-[13px] text-(--sv-ink-3)">No app needed.</p>

          {verifyPageUrl && (
            <div className="mt-7 w-full max-w-xs">
              <div className="mb-3 flex items-center gap-3 text-[12px] text-(--sv-ink-3)">
                <span className="h-px flex-1 bg-(--sv-hairline)" />
                or copy the link
                <span className="h-px flex-1 bg-(--sv-hairline)" />
              </div>
              <button type="button" onClick={() => void copyLink()} className="sv-btn sv-btn-secondary h-11 text-[14px]">
                {copied ? <Check size={16} className="text-(--sv-success)" aria-hidden /> : <Copy size={15} aria-hidden />}
                <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
              </button>
            </div>
          )}
        </section>
        )}
      </main>
    </div>
  )
}

/** Shown in place of the QR code once the phone is done or the link ran out. */
function PhoneOutcome({ submitted }: { submitted: boolean }) {
  return (
    <section
      aria-live="polite"
      className="flex flex-col items-center justify-center border-t border-(--sv-hairline) bg-(--sv-paper) p-8 text-center md:border-t-0 md:border-l md:p-11"
    >
      {submitted ? (
        <>
          <span className="sv-status-mark sv-pop-in mb-6" data-tone="success" aria-hidden>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
              <path className="sv-check-draw" d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <p className="text-[17px] font-semibold">Done on your phone</p>
          <p className="mt-1.5 max-w-xs text-[13.5px] text-(--sv-ink-3)">
            We have your photos. You can close this tab.
          </p>
        </>
      ) : (
        <>
          <span className="sv-status-mark mb-6" data-tone="neutral" aria-hidden>
            <Lock size={26} />
          </span>
          <p className="text-[17px] font-semibold">This link has expired</p>
          <p className="mt-1.5 max-w-xs text-[13.5px] text-(--sv-ink-3)">
            Go back to the site you came from and start again.
          </p>
        </>
      )}
    </section>
  )
}
