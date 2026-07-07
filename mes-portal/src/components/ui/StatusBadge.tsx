// ─────────────────────────────────────────────
// StatusBadge – WO / Operation / Machine 상태 뱃지
// ─────────────────────────────────────────────
import { cn } from '@/lib/utils'
import type { WoStatus, OpStatus, MachineStatus } from '@/lib/api-client'

type AnyStatus = WoStatus | OpStatus | MachineStatus

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  // WorkOrder
  PLANNED:     { label: '계획',     cls: 'bg-gray-100   text-gray-600   border-gray-200'   },
  RELEASED:    { label: '지시',     cls: 'bg-blue-50    text-blue-700   border-blue-200'   },
  IN_PROGRESS: { label: '진행중',   cls: 'bg-indigo-50  text-indigo-700 border-indigo-200' },
  ON_HOLD:     { label: '보류',     cls: 'bg-amber-50   text-amber-700  border-amber-200'  },
  COMPLETED:   { label: '완료',     cls: 'bg-green-50   text-green-700  border-green-200'  },
  CLOSED:      { label: '마감',     cls: 'bg-green-100  text-green-800  border-green-300'  },
  CANCELLED:   { label: '취소',     cls: 'bg-red-50     text-red-600    border-red-200'    },
  // Operation
  WAITING:     { label: '대기',     cls: 'bg-gray-100   text-gray-500   border-gray-200'   },
  SKIPPED:     { label: '스킵',     cls: 'bg-purple-50  text-purple-600 border-purple-200' },
  // Machine
  RUNNING:     { label: '가동중',   cls: 'bg-green-50   text-green-700  border-green-200'  },
  IDLE:        { label: '대기',     cls: 'bg-gray-100   text-gray-500   border-gray-200'   },
  DOWN:        { label: '비가동',   cls: 'bg-red-50     text-red-600    border-red-200'    },
  PM:          { label: 'PM',       cls: 'bg-amber-50   text-amber-700  border-amber-200'  },
  SETUP:       { label: '셋업',     cls: 'bg-cyan-50    text-cyan-700   border-cyan-200'   },
}

interface Props {
  status: AnyStatus | string
  size?:  'xs' | 'sm' | 'md'
  dot?:   boolean
  className?: string
}

export default function StatusBadge({ status, size = 'sm', dot = false, className }: Props) {
  const map = STATUS_MAP[status] ?? { label: status, cls: 'bg-gray-100 text-gray-500 border-gray-200' }

  const sizeClass =
    size === 'xs' ? 'text-[10px] px-1.5 py-0.5' :
    size === 'md' ? 'text-[13px] px-2.5 py-1'   :
                   'text-[11px] px-2   py-0.5'

  return (
    <span className={cn(
      'inline-flex items-center gap-1 rounded border font-medium whitespace-nowrap',
      sizeClass,
      map.cls,
      className,
    )}>
      {dot && (
        <span className={cn(
          'rounded-full shrink-0',
          size === 'xs' ? 'w-1 h-1' : 'w-1.5 h-1.5',
          // dot 색상은 text 색상에서 파생
          'bg-current opacity-80',
        )} />
      )}
      {map.label}
    </span>
  )
}
