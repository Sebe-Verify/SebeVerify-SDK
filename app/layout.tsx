import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { SafeAnalytics } from '@/components/analytics'
import './globals.css'

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
})

// Pinch-zoom stays enabled (WCAG 1.4.4). Buttons use touch-action: manipulation,
// so double-tap zoom does not fire during capture.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F7F7F4',
}

export const metadata: Metadata = {
  title: 'SebeVerify - Identity Verification',
  description: 'Verify your identity securely with your ID document and a quick selfie check.',
  // The page URL holds the session token. Don't send it to other sites in
  // the Referer header.
  referrer: 'no-referrer',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        {children}
        <SafeAnalytics />
      </body>
    </html>
  )
}
