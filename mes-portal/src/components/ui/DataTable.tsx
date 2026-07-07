// ─────────────────────────────────────────────
// DataTable – 정렬 + 페이지네이션 테이블
// ─────────────────────────────────────────────
'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react'

export interface ColumnDef<T> {
  key:        string
  header:     string
  width?:     string          // e.g. 'w-32'
  sortable?:  boolean
  className?: string
  render:     (row: T, idx: number) => React.ReactNode
}

interface DataTableProps<T> {
  columns:          ColumnDef<T>[]
  data:             T[]
  rowKey:           string | ((row: T) => string)   // 문자열 필드명 또는 함수 모두 허용
  loading?:         boolean
  emptyText?:       string
  // 서버-사이드 페이지네이션
  total?:           number
  page?:            number
  limit?:           number
  totalPages?:      number  // total/limit 대신 직접 전달 가능
  onPageChange?:    (page: number) => void
  // 서버-사이드 정렬
  sortKey?:         string
  sortDir?:         'asc' | 'desc'
  onSort?:          (key: string, dir: 'asc' | 'desc') => void
  // 행 클릭 + 선택 하이라이트
  onRowClick?:      (row: T) => void
  selectedRowKey?:  string
  className?:       string
}

export default function DataTable<T>({
  columns, data, rowKey, loading = false, emptyText = '데이터가 없습니다.',
  total, page = 1, limit = 20, totalPages: totalPagesProp, onPageChange,
  sortKey, sortDir, onSort,
  onRowClick, selectedRowKey, className,
}: DataTableProps<T>) {

  // rowKey 정규화
  const getKey = typeof rowKey === 'string'
    ? (row: T) => String((row as Record<string, unknown>)[rowKey] ?? '')
    : rowKey

  // 로컬 정렬 (onSort 없을 때)
  const [localSortKey, setLocalSortKey] = useState<string | null>(null)
  const [localSortDir, setLocalSortDir] = useState<'asc' | 'desc'>('asc')

  const activeSortKey = onSort ? sortKey  : localSortKey
  const activeSortDir = onSort ? sortDir  : localSortDir

  function handleSort(key: string) {
    const col = columns.find(c => c.key === key)
    if (!col?.sortable) return
    const newDir = activeSortKey === key && activeSortDir === 'asc' ? 'desc' : 'asc'
    if (onSort) {
      onSort(key, newDir)
    } else {
      setLocalSortKey(key)
      setLocalSortDir(newDir)
    }
  }

  // 로컬 정렬 적용 (서버 정렬이 없을 때만)
  const displayData = onSort ? data : [...data].sort((a, b) => {
    if (!localSortKey) return 0
    const aVal = (a as Record<string, unknown>)[localSortKey]
    const bVal = (b as Record<string, unknown>)[localSortKey]
    const cmp = String(aVal ?? '').localeCompare(String(bVal ?? ''), 'ko')
    return localSortDir === 'asc' ? cmp : -cmp
  })

  // 페이지네이션 계산 (직접 전달된 totalPages 우선)
  const totalPages = totalPagesProp ?? (total !== undefined ? Math.ceil(total / limit) : null)

  function SortIcon({ colKey }: { colKey: string }) {
    if (activeSortKey !== colKey) return <ChevronsUpDown className="w-3 h-3 opacity-30" />
    return activeSortDir === 'asc'
      ? <ChevronUp   className="w-3 h-3 text-blue-600" />
      : <ChevronDown className="w-3 h-3 text-blue-600" />
  }

  return (
    <div className={cn('flex flex-col min-h-0', className)}>
      {/* 테이블 */}
      <div className="overflow-auto flex-1 border border-gray-200 rounded">
        <table className="w-full text-[12px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-gray-50 border-b border-gray-200">
              {columns.map(col => (
                <th
                  key={col.key}
                  className={cn(
                    'text-left px-3 py-2 font-semibold text-gray-600 whitespace-nowrap',
                    col.sortable && 'cursor-pointer select-none hover:bg-gray-100',
                    col.width,
                    col.className,
                  )}
                  onClick={() => col.sortable && handleSort(col.key)}
                >
                  <div className="flex items-center gap-1">
                    {col.header}
                    {col.sortable && <SortIcon colKey={col.key} />}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-gray-400">
                  <div className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                    불러오는 중…
                  </div>
                </td>
              </tr>
            ) : displayData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-gray-400">
                  {emptyText}
                </td>
              </tr>
            ) : (
              displayData.map((row, idx) => (
                <tr
                  key={getKey(row)}
                  className={cn(
                    'border-b border-gray-100 last:border-0',
                    'hover:bg-blue-50/50 transition-colors',
                    onRowClick && 'cursor-pointer',
                    selectedRowKey && getKey(row) === selectedRowKey && 'bg-blue-50 hover:bg-blue-100',
                  )}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map(col => (
                    <td
                      key={col.key}
                      className={cn('px-3 py-2 text-gray-800', col.className)}
                    >
                      {col.render(row, idx)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 페이지네이션 */}
      {totalPages !== null && totalPages > 1 && (
        <div className="flex items-center justify-between mt-2 pt-2">
          <span className="text-[11px] text-gray-400">
            전체 {total?.toLocaleString()}건 · {page}/{totalPages} 페이지
          </span>
          <div className="flex items-center gap-1">
            <button
              className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"
              disabled={page <= 1}
              onClick={() => onPageChange?.(page - 1)}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const p = totalPages <= 7 ? i + 1
                      : page <= 4        ? i + 1
                      : page >= totalPages - 3 ? totalPages - 6 + i
                      : page - 3 + i
              return (
                <button
                  key={p}
                  onClick={() => onPageChange?.(p)}
                  className={cn(
                    'w-6 h-6 rounded text-[11px] font-medium',
                    p === page
                      ? 'bg-blue-600 text-white'
                      : 'hover:bg-gray-100 text-gray-600'
                  )}
                >
                  {p}
                </button>
              )
            })}
            <button
              className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"
              disabled={page >= totalPages}
              onClick={() => onPageChange?.(page + 1)}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
