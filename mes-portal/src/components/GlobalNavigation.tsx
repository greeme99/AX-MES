'use client'

import { useRouter, usePathname } from 'next/navigation'
import { TOP_MENU_TABS } from '@/data/menu-data'
import { cn } from '@/lib/utils'
import { Home, Star, X } from 'lucide-react'

interface GlobalNavigationProps {
  mobileOpen?: boolean
  onMobileClose?: () => void
}

export default function GlobalNavigation({
  mobileOpen = false,
  onMobileClose,
}: GlobalNavigationProps) {
  const router = useRouter()
  const pathname = usePathname()

  const categoryMatch = pathname.match(/^\/menu\/([^/?]+)/)
  const activeCategory = categoryMatch ? decodeURIComponent(categoryMatch[1]) : undefined

  function handleTabClick(category: string) {
    router.push(`/menu/${encodeURIComponent(category)}`)
    onMobileClose?.()
  }

  function handleHome() {
    router.push('/')
    onMobileClose?.()
  }

  function handleMy() {
    router.push('/my')
    onMobileClose?.()
  }

  return (
    <>
      {/* ── 데스크탑 수평 탭바 ─────────────────────────── */}
      <nav className="hidden md:flex bg-navy-800 shrink-0 max-w-full overflow-x-auto items-stretch min-h-[52px] px-2 gap-0.5 border-b border-navy-700">
        <button
          onClick={handleHome}
          aria-current={pathname === '/' ? 'page' : undefined}
          title="홈"
          className={cn(
            'flex items-center justify-center px-3 text-[0.9rem] font-bold text-gray-300 transition-all duration-150 rounded-t-sm hover:-translate-y-0.5 hover:text-white hover:bg-navy-700 hover:shadow-md active:translate-y-0 cursor-pointer',
            pathname === '/' && 'text-white bg-blue-600 shadow-sm'
          )}
        >
          <Home className="w-4 h-4" />
        </button>

        <button
          onClick={handleMy}
          aria-current={pathname === '/my' ? 'page' : undefined}
          title="즐겨찾기"
          className={cn(
            'flex items-center gap-1 px-3 text-[0.9rem] font-bold text-gray-300 transition-all duration-150 rounded-t-sm hover:-translate-y-0.5 hover:text-amber-300 hover:bg-navy-700 hover:shadow-md active:translate-y-0 cursor-pointer',
            pathname === '/my' && 'text-white bg-blue-600 shadow-sm'
          )}
        >
          <Star className="w-3.5 h-3.5 text-amber-400" />
          <span>MY</span>
        </button>

        <div className="w-px bg-navy-700 mx-1 self-center h-4" />

        {TOP_MENU_TABS.map(tab => {
          const isActive = activeCategory === tab.category
          return (
            <button
              key={tab.category}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleTabClick(tab.category)}
              className={cn(
                'px-3.5 text-[0.9rem] font-bold transition-all duration-150 rounded-t-sm whitespace-nowrap cursor-pointer',
                isActive
                  ? 'bg-blue-600 text-white shadow-md font-bold'
                  : 'text-gray-300 hover:text-white hover:bg-navy-700 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0'
              )}
            >
              {tab.category}
            </button>
          )
        })}
      </nav>

      {/* ── 모바일 슬라이드 사이드 드로어 ──────────────── */}
      {/* 오버레이 */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={onMobileClose}
        />
      )}

      {/* 드로어 패널 */}
      <div
        className={cn(
          'md:hidden fixed top-0 left-0 bottom-0 w-72 bg-navy-900 z-50 flex flex-col transition-transform duration-300 ease-in-out',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* 드로어 헤더 */}
        <div className="flex items-center justify-between px-4 h-12 border-b border-navy-700 shrink-0">
          <span className="text-white font-bold text-sm">AX-MES</span>
          <button
            onClick={onMobileClose}
            className="w-8 h-8 flex items-center justify-center rounded hover:bg-navy-700"
          >
            <X className="w-4 h-4 text-gray-300" />
          </button>
        </div>

        {/* 메뉴 목록 */}
        <div className="flex-1 overflow-y-auto py-2">
          {/* 홈/MY */}
          <div className="px-2 mb-2">
            <button
              onClick={handleHome}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors',
                pathname === '/'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-300 hover:bg-navy-700 hover:text-white'
              )}
            >
              <Home className="w-4 h-4 shrink-0" />
              홈
            </button>
            <button
              onClick={handleMy}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors mt-0.5',
                pathname === '/my'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-300 hover:bg-navy-700 hover:text-white'
              )}
            >
              <Star className="w-4 h-4 shrink-0" />
              즐겨찾기 (MY)
            </button>
          </div>

          <div className="border-t border-navy-700 mx-2 mb-2" />

          {/* 카테고리 탭 목록 */}
          <div className="px-2 space-y-0.5">
            {TOP_MENU_TABS.map(tab => {
              const isActive = activeCategory === tab.category
              return (
                <button
                  key={tab.category}
                  onClick={() => handleTabClick(tab.category)}
                  className={cn(
                    'w-full flex items-center px-3 py-3 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-300 hover:bg-navy-700 hover:text-white'
                  )}
                >
                  {tab.category}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}
