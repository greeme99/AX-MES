'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useFavoriteStore } from '@/hooks/useFavoriteStore'
import { Star, Trash2, ExternalLink, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function MyPage() {
  const router = useRouter()
  const { favorites, hydrate, remove } = useFavoriteStore()

  useEffect(() => { hydrate() }, [hydrate])

  // Group by category
  const grouped = favorites.reduce<Record<string, typeof favorites>>((acc, fav) => {
    if (!acc[fav.categoryKo]) acc[fav.categoryKo] = []
    acc[fav.categoryKo].push(fav)
    return acc
  }, {})

  return (
    <div className="p-4 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
        <h1 className="text-[15px] font-bold text-gray-900">MY 즐겨찾기</h1>
        <span className="text-[12px] text-gray-400">({favorites.length}개)</span>
      </div>

      {favorites.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Star className="w-10 h-10 mx-auto mb-3 opacity-20" />
          <p className="text-sm">즐겨찾기한 메뉴가 없습니다</p>
          <p className="text-[12px] mt-1">메뉴 항목의 ☆ 버튼을 눌러 즐겨찾기에 추가하세요</p>
          <button
            onClick={() => router.push('/')}
            className="mt-4 text-[12px] text-blue-600 hover:text-blue-700 underline"
          >
            포털 홈으로 이동
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="bg-white rounded border border-gray-200 overflow-hidden">
              {/* Category header */}
              <div className="bg-gray-50 border-b border-gray-200 px-4 py-2 flex items-center justify-between">
                <span className="text-[12px] font-semibold text-gray-700">{category}</span>
                <span className="text-[11px] text-gray-400">{items.length}개</span>
              </div>

              {/* Items */}
              <div className="divide-y divide-gray-50">
                {items.map(fav => (
                  <div
                    key={fav.menuId}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-blue-50 transition-colors group"
                  >
                    <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400 shrink-0" />

                    <div
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => router.push(fav.path)}
                    >
                      <p className="text-[13px] font-medium text-gray-800 group-hover:text-blue-700 transition-colors truncate">
                        {fav.label}
                      </p>
                      <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-0.5">
                        <span>{fav.sectionTitle}</span>
                        <ChevronRight className="w-2.5 h-2.5" />
                        <span>{new Date(fav.addedAt).toLocaleDateString('ko-KR')}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => router.push(fav.path)}
                        className="p-1.5 text-gray-400 hover:text-blue-600 rounded hover:bg-blue-100 transition-colors"
                        title="화면으로 이동"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => remove(fav.menuId)}
                        className="p-1.5 text-gray-400 hover:text-red-500 rounded hover:bg-red-50 transition-colors"
                        title="즐겨찾기 삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
