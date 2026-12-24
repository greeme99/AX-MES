'use client'

import Link from 'next/link'
import { Search, Menu, X } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { getAllMenuItems } from '@/data/menu-data'
import type { SearchResult } from '@/types/mes'
import { useRouter } from 'next/navigation'
import { useSession, signOut } from 'next-auth/react'
import { useFavoriteStore } from '@/hooks/useFavoriteStore'

interface HeaderProps {
  notificationCount?: number
  onMobileMenuToggle?: () => void
  mobileMenuOpen?: boolean
}

export default function Header({
  onMobileMenuToggle,
  mobileMenuOpen,
}: HeaderProps) {
  const router = useRouter()
  const { data: session } = useSession()
  // 전 모듈 공통 셸(ax-common.js)이 사용자 표시·로그아웃에 사용하는 훅이다.
  useEffect(() => {
    const hit = document.cookie.split('; ').find((c) => c.startsWith('ax_user='))
    let parsed: { name?: string; email?: string } | null = null
    if (hit) {
      try { parsed = JSON.parse(decodeURIComponent(hit.slice('ax_user='.length))) } catch { parsed = null }
    }
    const w = window as unknown as Record<string, unknown>
    w.AX_USER = session?.user ? { name: session.user.name, email: session.user.email } : parsed
    w.AX_LOGOUT = async () => { await signOut({ redirect: false }).catch(() => undefined) }
  }, [session])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [showResults, setShowResults] = useState(false)
  const [showMobileSearch, setShowMobileSearch] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)
  const { favorites } = useFavoriteStore()

  // 검색
  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    const q = query.toLowerCase()
    const all = getAllMenuItems()
    const filtered = all
      .filter(m =>
        m.label.toLowerCase().includes(q) ||
        m.tags?.some(t => t.toLowerCase().includes(q)) ||
        m.screenId?.toLowerCase().includes(q) ||
        m.description?.toLowerCase().includes(q)
      )
      .slice(0, 8)
      .map(m => ({
        menuId: m.id,
        label: m.label,
        categoryKo: m.categoryKo,
        sectionTitle: m.sectionTitle,
        path: m.path,
        description: m.description,
        tags: m.tags,
        screenId: m.screenId,
        favorite: favorites.some(f => f.menuId === m.id),
      }))
    setResults(filtered)
  }, [query, favorites])

  // 외부 클릭 닫기
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function handleResultClick(path: string) {
    setShowResults(false)
    setQuery('')
    setShowMobileSearch(false)
    router.push(path)
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (query.trim()) {
      setShowResults(false)
      setShowMobileSearch(false)
      router.push(`/search?q=${encodeURIComponent(query)}`)
      setQuery('')
    }
  }

  return (
    <header className="bg-navy-900 text-white h-12 flex items-center px-3 md:px-4 gap-2 md:gap-4 shrink-0 z-50 relative">
      {/* 모바일 햄버거 */}
      <button
        onClick={onMobileMenuToggle}
        className="md:hidden flex items-center justify-center w-8 h-8 rounded hover:bg-navy-700 transition-colors shrink-0"
        aria-label="메뉴"
      >
        {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
      </button>

      {/* Logo */}
      <button
        onClick={() => router.push('/')}
        className="flex items-center gap-1.5 shrink-0 hover:opacity-80 transition-opacity"
      >
        <span className="text-white font-bold text-[14px] md:text-[15px] tracking-wide">AX-MES</span>
        <span className="hidden sm:inline bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
          MES HQ
        </span>
      </button>

      <nav aria-label="현장 가이드" className="flex gap-2 shrink-0 text-[11px] md:text-xs"><Link className="hover:underline" href="/playbooks">플레이북</Link><Link className="hover:underline" href="/manual">사용설명서</Link></nav>
      {/* Spacer */}
      <div className="flex-1" />

      {/* 데스크탑 통합 검색 */}
      <div ref={searchRef} className="relative hidden md:block w-64 lg:w-72">
        <form onSubmit={handleSearchSubmit}>
          <div className="flex items-center bg-navy-800 border border-navy-700 rounded px-2 py-1 gap-1.5 focus-within:border-blue-500 transition-colors">
            <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setShowResults(true) }}
              onFocus={() => query && setShowResults(true)}
              placeholder="메뉴명, 화면ID, tag 검색"
              className="bg-transparent text-white text-xs placeholder-gray-400 outline-none w-full"
            />
          </div>
        </form>
        {showResults && results.length > 0 && (
          <div className="absolute top-full mt-1 left-0 right-0 bg-white rounded shadow-lg border border-gray-200 z-[100] overflow-hidden">
            {results.map(r => (
              <button
                key={r.menuId}
                onClick={() => handleResultClick(r.path)}
                className="w-full text-left px-3 py-2 hover:bg-blue-50 border-b border-gray-100 last:border-0 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-gray-800 font-medium truncate">{r.label}</span>
                  {r.screenId && (
                    <span className="text-[10px] text-gray-400 bg-gray-100 px-1 rounded shrink-0">
                      {r.screenId}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">
                  {r.categoryKo} &gt; {r.sectionTitle}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 모바일 검색 버튼 */}
      <button
        onClick={() => setShowMobileSearch(v => !v)}
        className="md:hidden w-8 h-8 flex items-center justify-center rounded hover:bg-navy-700 transition-colors"
      >
        <Search className="w-4 h-4 text-gray-300" />
      </button>

      {/* 전사 공통 클러스터 마운트 지점 (AX-EP 가기 · 테마 · 공지/알람 · 4대 표준 사용자 메뉴) */}
      <div data-ax-tools className="flex items-center" />

      {/* 모바일 검색 드롭다운 */}
      {showMobileSearch && (
        <div className="absolute top-12 left-0 right-0 bg-navy-900 border-t border-navy-700 p-3 z-[90] md:hidden">
          <div ref={searchRef} className="relative">
            <form onSubmit={handleSearchSubmit}>
              <div className="flex items-center bg-navy-800 border border-navy-600 rounded px-3 py-2 gap-2 focus-within:border-blue-500">
                <Search className="w-4 h-4 text-gray-400 shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={e => { setQuery(e.target.value); setShowResults(true) }}
                  placeholder="메뉴명, 화면 검색..."
                  className="bg-transparent text-white text-sm placeholder-gray-400 outline-none flex-1"
                />
              </div>
            </form>
            {showResults && results.length > 0 && (
              <div className="absolute top-full mt-1 left-0 right-0 bg-white rounded shadow-xl border border-gray-200 z-[100] overflow-hidden max-h-64 overflow-y-auto">
                {results.map(r => (
                  <button
                    key={r.menuId}
                    onClick={() => handleResultClick(r.path)}
                    className="w-full text-left px-4 py-3 hover:bg-blue-50 border-b border-gray-100 last:border-0"
                  >
                    <div className="text-sm text-gray-800 font-medium">{r.label}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{r.categoryKo} &gt; {r.sectionTitle}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
