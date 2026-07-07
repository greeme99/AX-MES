'use client'

import { useState, useEffect, useCallback } from 'react'
import { workCenterApi, type WorkCenter, type CreateWorkCenterDto, ApiError } from '@/lib/api-client'

interface UseWorkCentersReturn {
  data:    WorkCenter[]
  total:   number
  page:    number
  loading: boolean
  error:   string | null
  setPage: (p: number) => void
  search:  (q: string) => void
  refresh: () => void
  create:  (dto: CreateWorkCenterDto) => Promise<WorkCenter>
  update:  (id: string, dto: Partial<CreateWorkCenterDto>) => Promise<WorkCenter>
  remove:  (id: string) => Promise<void>
}

export function useWorkCenters(limit = 20): UseWorkCentersReturn {
  const [data,       setData]       = useState<WorkCenter[]>([])
  const [total,      setTotal]      = useState(0)
  const [page,       setPage]       = useState(1)
  const [searchTerm, setSearchTerm] = useState('')
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [tick,       setTick]       = useState(0)

  const refresh = useCallback(() => setTick(t => t + 1), [])
  const search  = useCallback((q: string) => { setSearchTerm(q); setPage(1) }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)

    workCenterApi.list({ search: searchTerm || undefined, page, limit })
      .then(res => { if (!cancelled) { setData(res.data ?? []); setTotal(res.total ?? 0) } })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof ApiError ? e.message : '데이터를 불러오지 못했습니다.') })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [searchTerm, page, limit, tick])

  const create = useCallback(async (dto: CreateWorkCenterDto) => {
    const wc = await workCenterApi.create(dto)
    refresh(); return wc
  }, [refresh])

  const update = useCallback(async (id: string, dto: Partial<CreateWorkCenterDto>) => {
    const wc = await workCenterApi.update(id, dto)
    refresh(); return wc
  }, [refresh])

  const remove = useCallback(async (id: string) => {
    await workCenterApi.remove(id); refresh()
  }, [refresh])

  return { data, total, page, loading, error, setPage, search, refresh, create, update, remove }
}
