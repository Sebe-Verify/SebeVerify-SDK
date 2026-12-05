"use client"

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next"
import { redactSecretParams } from "@/lib/hosted-session"

/**
 * Vercel Analytics records page URLs. The verify page URL holds the session
 * token, so strip it before anything is sent.
 */
function beforeSend(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: redactSecretParams(event.url) }
}

export function SafeAnalytics() {
  return <Analytics beforeSend={beforeSend} />
}
