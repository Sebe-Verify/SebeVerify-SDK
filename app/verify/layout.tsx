import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Identity Verification - SebeVerify",
  description: "Complete your identity verification securely",
  // The page URL holds the session token. Don't send it to other sites in
  // the Referer header.
  referrer: "no-referrer",
}

export default function VerifyLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
