import Script from "next/script";
import type { Metadata } from 'next'
import './globals.css'
import LayoutShell from '@/components/LayoutShell'
import SessionProvider from '@/components/providers/SessionProvider'

export const metadata: Metadata = {
  title: 'AX-MES',
  description: 'Manufacturing Execution System Portal',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ko">
      <body className="flex flex-col h-screen overflow-hidden">
        <SessionProvider>
          <LayoutShell>{children}</LayoutShell>
        </SessionProvider>
      {process.env.NEXT_PUBLIC_DEMO_MODE !== "true" && process.env.NEXT_PUBLIC_API_URL && <Script src="http://localhost:3010/ax-common.js" strategy="afterInteractive" />}</body>
    </html>
  )
}
