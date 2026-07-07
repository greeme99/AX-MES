'use client'

import { Bell, Search, ChevronDown, User, Settings, LogOut, Menu, X } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { getAllMenuItems } from '@/data/menu-data'
import type { SearchResult } from '@/types/mes'
import { useRouter } from 'next/navigation'
import { useFavoriteStore } from '@/hooks/useFavoriteStore'

interface HeaderProps {
  notificationCount?: number
  onMobileMenuToggle?: () => void
  mobileMenuOpen?: boolean
}

export default function Header({
  notificationCount = 4,
  onMobileMenuToggle,
  mobileMenuOpen,
}: HeaderProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [showResults, setShowResults] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)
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
        <span className="text-white font-bold text-[14px] md:text-[15px] tracking-wide">MES Portal</span>
        <span className="hidden sm:inline bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
          MES HQ
        </span>
      </button>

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

      {/* 알림 */}
      <button className="relative p-1.5 rounded hover:bg-navy-700 transition-colors">
        <Bell className="w-4 h-4 text-gray-300" />
        {notificationCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center leading-none">
            {notificationCount}
          </span>
        )}
      </button>

      {/* 사용자 */}
      <div className="relative">
        <button
          onClick={() => setShowUserMenu(v => !v)}
          className="flex items-center gap-1 md:gap-1.5 px-1.5 md:px-2 py-1 rounded hover:bg-navy-700 transition-colors"
        >
          <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="hidden sm:inline text-xs text-gray-200">관리자</span>
          <ChevronDown className="hidden sm:block w-3 h-3 text-gray-400" />
        </button>

        {showUserMenu && (
          <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded shadow-lg border border-gray-200 z-[100] overflow-hidden">
            <button className="w-full text-left px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <User className="w-3.5 h-3.5" /> 내 정보
            </button>
            <button className="w-full text-left px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <Settings className="w-3.5 h-3.5" /> 설정
            </button>
            <hr className="border-gray-100" />
            <button className="w-full text-left px-3 py-2.5 text-xs text-red-500 hover:bg-red-50 flex items-center gap-2">
              <LogOut className="w-3.5 h-3.5" /> 로그아웃
            </button>
          </div>
        )}
      </div>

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
