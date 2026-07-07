'use client'

import { use, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { getAllMenuItems } from '@/data/menu-data'
import { useFavoriteStore } from '@/hooks/useFavoriteStore'
import { Star, Search, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useEffect } from 'react'

function SearchResults() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const q = searchParams.get('q') ?? ''
  const { favorites, hydrate, toggle, isFavorite } = useFavoriteStore()

  useEffect(() => { hydrate() }, [hydrate])

  const allItems = getAllMenuItems()
  const results = q
    ? allItems.filter(m =>
        m.label.toLowerCase().includes(q.toLowerCase()) ||
        m.tags?.some(t => t.toLowerCase().includes(q.toLowerCase())) ||
        m.screenId?.toLowerCase().includes(q.toLowerCase()) ||
        m.description?.toLowerCase().includes(q.toLowerCase())
      )
    : []

  return (
    <div className="p-4 max-w-3xl mx-auto">
      {/* Search bar (re-search) */}
      <form
        onSubmit={e => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const nq = (fd.get('q') as string).trim()
          if (nq) router.push(`/search?q=${encodeURIComponent(nq)}`)
        }}
        className="flex gap-2 mb-4"
      >
        <div className="flex-1 flex items-center gap-2 bg-white border border-gray-300 rounded px-3 py-2 focus-within:border-blue-500 transition-colors">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            name="q"
            defaultValue={q}
            placeholder="메뉴명, 화면ID, 태그로 검색"
            className="flex-1 text-sm text-gray-800 outline-none placeholder-gray-400"
          />
        </div>
        <button
          type="submit"
          className="bg-blue-600 text-white text-sm px-4 py-2 rounded hover:bg-blue-700 transition-colors"
        >
          검색
        </button>
      </form>

      {/* Result count */}
      {q && (
        <p className="text-[12px] text-gray-500 mb-3">
          <strong className="text-gray-800">{q}</strong> 검색결과 — {results.length}건
        </p>
      )}

      {/* Results */}
      {results.length > 0 ? (
        <div className="space-y-1.5">
          {results.map(item => {
            const fav = isFavorite(item.id)
            return (
              <div
                key={item.id}
                className="bg-white rounded border border-gray-200 px-4 py-3 flex items-center justify-between gap-3 hover:border-blue-300 hover:shadow-sm transition-all cursor-pointer group"
                onClick={() => router.push(item.path)}
              >
                <div className="min-w-0">
                  {/* Breadcrumb */}
                  <div className="flex items-center gap-1 text-[10px] text-gray-400 mb-0.5">
                    <span>{item.categoryKo}</span>
                    <ChevronRight className="w-2.5 h-2.5" />
                    <span>{item.sectionTitle}</span>
                    {item.screenId && (
                      <>
                        <ChevronRight className="w-2.5 h-2.5" />
                        <span className="font-mono">{item.screenId}</span>
                      </>
                    )}
                  </div>

                  {/* Label */}
                  <p className="text-[13px] font-semibold text-gray-800 group-hover:text-blue-700 transition-colors">
                    {item.label}
                  </p>

                  {/* Tags */}
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {item.tags.slice(0, 5).map(tag => (
                        <span key={tag} className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Favorite */}
                <button
                  onClick={e => {
                    e.stopPropagation()
                    toggle({ menuId: item.id, label: item.label, categoryKo: item.categoryKo, sectionTitle: item.sectionTitle, path: item.path })
                  }}
                  className={cn('p-1.5 rounded hover:bg-gray-100 shrink-0', fav ? 'text-yellow-400' : 'text-gray-300')}
                >
                  <Star className={cn('w-4 h-4', fav && 'fill-yellow-400')} />
                </button>
              </div>
            )
          })}
        </div>
      ) : q ? (
        <div className="text-center py-16 text-gray-400">
          <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">검색결과가 없습니다</p>
          <p className="text-[12px] mt-1">다른 키워드로 검색해보세요</p>
        </div>
      ) : (
        <div className="text-center py-16 text-gray-400">
          <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">메뉴명, 화면ID, 태그로 검색하세요</p>
        </div>
      )}
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense>
      <SearchResults />
    </Suspense>
  )
}
