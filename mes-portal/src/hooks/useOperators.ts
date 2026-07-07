'use client'

import { useState, useEffect, useCallback } from 'react'
import { operatorApi, type Operator, type CreateOperatorDto, ApiError } from '@/lib/api-client'

interface UseOperatorsReturn {
  data:       Operator[]
  total:      number
  page:       number
  loading:    boolean
  error:      string | null
  setPage:    (p: number) => void
  search:     (q: string) => void
  refresh:    () => void
  create:     (dto: CreateOperatorDto) => Promise<Operator>
  update:     (id: string, dto: Partial<CreateOperatorDto>) => Promise<Operator>
  remove:     (id: string) => Promise<void>
}

export function useOperators(limit = 20): UseOperatorsReturn {
  const [data,       setData]       = useState<Operator[]>([])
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

    operatorApi.list({ search: searchTerm || undefined, page, limit })
      .then(res => { if (!cancelled) { setData(res.data ?? []); setTotal(res.total ?? 0) } })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof ApiError ? e.message : '데이터를 불러오지 못했습니다.') })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [searchTerm, page, limit, tick])

  const create = useCallback(async (dto: CreateOperatorDto) => {
    const op = await operatorApi.create(dto)
    refresh(); return op
  }, [refresh])

  const update = useCallback(async (id: string, dto: Partial<CreateOperatorDto>) => {
    const op = await operatorApi.update(id, dto)
    refresh(); return op
  }, [refresh])

  const remove = useCallback(async (id: string) => {
    await operatorApi.remove(id); refresh()
  }, [refresh])

  return { data, total, page, loading, error, setPage, search, refresh, create, update, remove }
}
