import type { Metadata } from 'next'
import './globals.css'
import LayoutShell from '@/components/LayoutShell'
import SessionProvider from '@/components/providers/SessionProvider'

export const metadata: Metadata = {
  title: 'MES Portal',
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
      </body>
    </html>
  )
}
