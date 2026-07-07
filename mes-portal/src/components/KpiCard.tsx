import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import type { KpiItem } from '@/types/mes'
import { cn } from '@/lib/utils'

interface KpiCardProps {
  kpi: KpiItem
  onClick?: () => void
}

const STATUS_STYLES = {
  normal:  { bar: 'bg-status-normal',  badge: 'bg-green-50  text-green-700',  dot: 'bg-status-normal'  },
  warning: { bar: 'bg-status-warning', badge: 'bg-amber-50  text-amber-700',  dot: 'bg-status-warning' },
  danger:  { bar: 'bg-status-danger',  badge: 'bg-red-50    text-red-700',    dot: 'bg-status-danger'  },
}

const TREND_ICON = {
  up:   TrendingUp,
  down: TrendingDown,
  flat: Minus,
}

const TREND_COLOR = {
  up:   'text-green-500',
  down: 'text-red-500',
  flat: 'text-gray-400',
}

export default function KpiCard({ kpi, onClick }: KpiCardProps) {
  const style   = STATUS_STYLES[kpi.status]
  const trend   = kpi.trend ?? 'flat'
  const TIcon   = TREND_ICON[trend]
  const tColor  = TREND_COLOR[trend]

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      className={cn(
        'bg-white rounded border border-gray-200 p-3 flex flex-col gap-2 transition-shadow',
        onClick && 'cursor-pointer hover:shadow-md hover:border-blue-300'
      )}
    >
      {/* Top row: title + status dot */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-gray-500 leading-tight truncate">{kpi.title}</span>
        <span className={cn('w-2 h-2 rounded-full shrink-0', style.dot)} />
      </div>

      {/* Value */}
      <div className="flex items-end gap-1">
        <span className="text-xl font-bold text-gray-900 leading-none">{kpi.value}</span>
        {kpi.unit && (
          <span className="text-[11px] text-gray-400 mb-0.5">{kpi.unit}</span>
        )}
      </div>

      {/* Bottom row: trend + status badge */}
      <div className="flex items-center justify-between">
        {kpi.trendValue !== undefined ? (
          <div className={cn('flex items-center gap-0.5 text-[11px] font-medium', tColor)}>
            <TIcon className="w-3 h-3" />
            <span>{kpi.trendValue}</span>
          </div>
        ) : <span />}

        <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded', style.badge)}>
          {kpi.status === 'normal' ? '정상' : kpi.status === 'warning' ? '주의' : '위험'}
        </span>
      </div>

      {/* Status bar at bottom */}
      <div className="h-0.5 rounded-full bg-gray-100 -mx-3 -mb-3 mt-1 overflow-hidden">
        <div className={cn('h-full w-full', style.bar)} />
      </div>
    </div>
  )
}
