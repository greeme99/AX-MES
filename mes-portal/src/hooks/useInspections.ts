'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  inspectionApi,
  type Inspection, type CreateInspectionDto,
  type QualityResult, type InspectionType,
  ApiError,
} from '@/lib/api-client'

interface UseInspectionsReturn {
  data:    Inspection[]
  total:   number
  page:    number
  loading: boolean
  error:   string | null
  setPage: (p: number) => void
  setFilter: (f: { workOrderId?: string; result?: QualityResult; inspectionType?: InspectionType }) => void
  refresh: () => void
  create:  (dto: CreateInspectionDto) => Promise<Inspection>
}

export function useInspections(limit = 30): UseInspectionsReturn {
  const [data,    setData]    = useState<Inspection[]>([])
  const [total,   setTotal]   = useState(0)
  const [page,    setPage]    = useState(1)
  const [filter,  setFilterState] = useState<{
    workOrderId?: string; result?: QualityResult; inspectionType?: InspectionType
  }>({})
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [tick,    setTick]    = useState(0)

  const refresh   = useCallback(() => setTick(t => t + 1), [])
  const setFilter = useCallback((f: typeof filter) => { setFilterState(f); setPage(1) }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)

    inspectionApi.list({ ...filter, page, limit })
      .then(res => { if (!cancelled) { setData(res.data ?? []); setTotal(res.total ?? 0) } })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof ApiError ? e.message : '데이터를 불러오지 못했습니다.') })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [filter, page, limit, tick])

  const create = useCallback(async (dto: CreateInspectionDto) => {
    const ins = await inspectionApi.create(dto)
    refresh(); return ins
  }, [refresh])

  return { data, total, page, loading, error, setPage, setFilter, refresh, create }
}
