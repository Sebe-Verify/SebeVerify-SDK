"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Check, Copy, IdCard, Lock, ScanFace, Smartphone } from "lucide-react"

const MOBILE_UA =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|CriOS|FxiOS|EdgiOS/i

type VerifyRouteGateProps = {
  /** From server User-Agent so the first paint is not an endless spinner on phones */
  initialMobileFlow: boolean
  verifyPageUrl: string
  qrCodeImageUrl: string
  children: ReactNode
}

const STEPS = [
  { icon: Smartphone, text: "Scan the code with your phone's camera" },
  { icon: IdCard, text: "Take photos of your ID document" },
  { icon: ScanFace, text: "Finish with a quick selfie check" },
] as const

/**
 * Desktop vs phone is refined on the client. Server hint avoids a blank loading state on mobile.
 */
export function VerifyRouteGate({
  initialMobileFlow,
  verifyPageUrl,
  qrCodeImageUrl,
  children,
}: VerifyRouteGateProps) {
  const [showFlow, setShowFlow] = useState(initialMobileFlow)

  useEffect(() => {
    const uaMobile = MOBILE_UA.test(navigator.userAgent)
    const hasTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0)
    setShowFlow(uaMobile && hasTouch)
  }, [])

  if (showFlow) return <>{children}</>

  return <DesktopHandoff verifyPageUrl={verifyPageUrl} qrCodeImageUrl={qrCodeImageUrl} />
}

function DesktopHandoff({ verifyPageUrl, qrCodeImageUrl }: { verifyPageUrl: string; qrCodeImageUrl: string }) {
  const [copied, setCopied] = useState(false)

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
            <img src="/icon.svg" alt="" className="h-8 w-8" />
            <span className="text-[15px] font-semibold tracking-tight">SebeVerify</span>
          </div>

          <p className="sv-eyebrow mb-3">Identity verification</p>
          <h1 className="sv-h1 mb-3 md:text-[32px]">Continue on your phone</h1>
          <p className="sv-lede mb-8 max-w-sm">
            Your phone&apos;s camera takes much sharper photos of your ID, which helps your check go through the first time.
          </p>

          <ol className="space-y-4">
            {STEPS.map(({ icon: Icon, text }, i) => (
              <li key={text} className="flex items-center gap-3.5">
                <span className="sv-icon-tile relative">
                  <Icon size={19} aria-hidden />
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-(--sv-ink) font-mono text-[10.5px] font-semibold text-white">
                    {i + 1}
                  </span>
                </span>
                <span className="text-[15px] text-(--sv-ink-2)">{text}</span>
              </li>
            ))}
          </ol>

          <p className="mt-auto flex items-center gap-1.5 pt-10 text-[12.5px] text-(--sv-ink-3)">
            <Lock size={13} aria-hidden />
            Your photos are sent over an encrypted connection.
          </p>
        </section>

        {/* QR */}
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
          <p className="mt-1 text-[13px] text-(--sv-ink-3)">No app needed. Works on iPhone and Android.</p>

          {verifyPageUrl && (
            <div className="mt-7 w-full max-w-xs">
              <div className="mb-3 flex items-center gap-3 text-[12px] text-(--sv-ink-3)">
                <span className="h-px flex-1 bg-(--sv-hairline)" />
                or open the link on your phone
                <span className="h-px flex-1 bg-(--sv-hairline)" />
              </div>
              <button type="button" onClick={() => void copyLink()} className="sv-btn sv-btn-secondary h-11 text-[14px]">
                {copied ? <Check size={16} className="text-(--sv-success)" aria-hidden /> : <Copy size={15} aria-hidden />}
                <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
