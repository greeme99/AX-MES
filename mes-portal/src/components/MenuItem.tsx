'use client'

import { Star, ExternalLink, BarChart2, List, Settings, LayoutDashboard } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useFavoriteStore } from '@/hooks/useFavoriteStore'
import { useRouter } from 'next/navigation'
import type { MenuItem as MenuItemType } from '@/types/mes'

interface MenuItemProps {
  item: MenuItemType
  categoryKo: string
  category: string
  sectionTitle: string
  isSubItem?: boolean
}

const SCREEN_TYPE_ICON = {
  dashboard: LayoutDashboard,
  list:      List,
  analysis:  BarChart2,
  master:    Settings,
  placeholder: ExternalLink,
}

export default function MenuItem({
  item,
  categoryKo,
  category,
  sectionTitle,
  isSubItem = false,
}: MenuItemProps) {
  const router = useRouter()
  const { isFavorite, toggle } = useFavoriteStore()
  const fav = isFavorite(item.id)
  const path = `/menu/${encodeURIComponent(category)}?screen=${item.id}`
  const TypeIcon = SCREEN_TYPE_ICON[item.screenType]

  function handleClick() {
    router.push(path)
  }

  function handleFav(e: React.MouseEvent) {
    e.stopPropagation()
    toggle({ menuId: item.id, label: item.label, categoryKo, sectionTitle, path })
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={e => e.key === 'Enter' && handleClick()}
      className={cn(
        'group flex items-center justify-between gap-1 rounded px-1.5 py-[5px] cursor-pointer transition-colors',
        'hover:bg-blue-50',
        isSubItem ? 'pl-3' : ''
      )}
    >
      {/* Left */}
      <div className="flex items-center gap-1.5 min-w-0">
        {/* Bullet */}
        <span className={cn(
          'shrink-0 w-1 h-1 rounded-full',
          isSubItem ? 'bg-gray-300' : 'bg-blue-400'
        )} />

        {/* Label */}
        <span className={cn(
          'text-gray-700 truncate leading-tight',
          isSubItem ? 'text-[11px]' : 'text-[12px] font-medium'
        )}>
          {item.label}
        </span>
      </div>

      {/* Right icons – visible on hover */}
      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {/* Screen type icon */}
        {TypeIcon && (
          <TypeIcon className="w-3 h-3 text-gray-300" />
        )}

        {/* Quick action icon */}
        {item.hasQuickIcon && (
          <ExternalLink className="w-3 h-3 text-gray-400 hover:text-blue-500" />
        )}

        {/* Favorite star */}
        <button
          onClick={handleFav}
          className={cn(
            'p-0.5 rounded transition-colors',
            fav ? 'text-yellow-400' : 'text-gray-300 hover:text-yellow-400'
          )}
        >
          <Star className={cn('w-3 h-3', fav && 'fill-yellow-400')} />
        </button>
      </div>
    </div>
  )
}
