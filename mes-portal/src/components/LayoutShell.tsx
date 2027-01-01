'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import Header from '@/components/Header'
import GlobalNavigation from '@/components/GlobalNavigation'
import { DESIGN_DEMO_MODE } from '@/lib/api-client'

export default function LayoutShell({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const pathname = usePathname()

  // 사용자 가이드는 자체 헤더를 가진 전체 화면이다.
  if (pathname === '/guide') return <div className="flex-1 overflow-auto">{children}</div>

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
      {DESIGN_DEMO_MODE && <div role="status" className="shrink-0 bg-sky-50 text-sky-800 px-4 py-1 text-xs border-b border-sky-100">데모 데이터 · 조회 전용 (실제 ERP/MES 저장 및 연동은 수행하지 않습니다)</div>}
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </>
  )
}
