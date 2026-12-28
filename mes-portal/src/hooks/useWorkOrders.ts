// ─────────────────────────────────────────────
// useWorkOrders – WorkOrder 데이터 페칭 & 뮤테이션
// ─────────────────────────────────────────────
'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  workOrderApi,
  type WorkOrder,
  type WoStatus,
  type CreateWorkOrderDto,
  type PaginatedResponse,
  ApiError,
} from '@/lib/api-client'

interface UseWorkOrdersOptions {
  status?:           WoStatus
  search?:           string
  plannedStartFrom?: string
  plannedStartTo?:   string
  limit?:            number
}

interface UseWorkOrdersReturn {
  data:         WorkOrder[]
  total:        number
  page:         number
  loading:      boolean
  error:        string | null
  setPage:      (p: number) => void
  setFilter:    (f: Partial<UseWorkOrdersOptions>) => void
  refresh:      () => void
  changeStatus: (id: string, status: WoStatus, reason?: string) => Promise<void>
  create:       (dto: CreateWorkOrderDto) => Promise<WorkOrder>
}

export function useWorkOrders(initial?: UseWorkOrdersOptions): UseWorkOrdersReturn {
  const [data,    setData]    = useState<WorkOrder[]>([])
  const [total,   setTotal]   = useState(0)
  const [page,    setPage]    = useState(1)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [filter,  setFilterState] = useState<UseWorkOrdersOptions>(initial ?? {})
  const [tick,    setTick]    = useState(0)

  const limit = filter.limit ?? 20

  const setFilter = useCallback((f: Partial<UseWorkOrdersOptions>) => {
    setFilterState(prev => ({ ...prev, ...f }))
    setPage(1)
  }, [])

  const refresh = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    workOrderApi
      .list({ ...filter, page, limit })
      .then(res => {
        if (cancelled) return
        const r = res as PaginatedResponse<WorkOrder>
        setData(r.data ?? [])
        setTotal(r.total ?? 0)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof ApiError ? err.message : '데이터를 불러오지 못했습니다.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [filter, page, limit, tick])

  const changeStatus = useCallback(async (id: string, status: WoStatus, reason?: string) => {
    await workOrderApi.changeStatus(id, status, reason)
    refresh()
  }, [refresh])

  const create = useCallback(async (dto: CreateWorkOrderDto): Promise<WorkOrder> => {
    const wo = await workOrderApi.create(dto)
    refresh()
    return wo
  }, [refresh])

  return { data, total, page, loading, error, setPage, setFilter, refresh, changeStatus, create }
}
