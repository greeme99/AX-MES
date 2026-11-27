'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import Header from '@/components/Header'
import GlobalNavigation from '@/components/GlobalNavigation'

export default function LayoutShell({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const pathname = usePathname()

  if (pathname?.startsWith('/login')) {
    return <main className="flex-1 overflow-auto">{children}</main>
  }

  return (
    <>
      <Header
        onMobileMenuToggle={() => setMobileMenuOpen(v => !v)}
        mobileMenuOpen={mobileMenuOpen}
      />
      <GlobalNavigation
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </>
  )
}
