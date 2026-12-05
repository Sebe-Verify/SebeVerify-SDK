import { NextResponse } from "next/server"
import { isMockModeAllowed } from "@/lib/hosted-session"

/**
 * The mock API keeps photos in server memory. It is for local UI testing only,
 * so it answers 404 unless mock mode is on (see isMockModeAllowed).
 */
export function mockApiDisabled(): NextResponse | null {
  return isMockModeAllowed() ? null : NextResponse.json({ error: "Not found" }, { status: 404 })
}
