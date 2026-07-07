'use client'

import { useState, useEffect, useCallback } from 'react'
import { itemApi, type Item, type ItemType, type CreateItemDto, ApiError } from '@/lib/api-client'

interface UseItemsOptions {
  itemType?: ItemType
  search?:   string
  isActive?: boolean
  limit?:    number
}

interface UseItemsReturn {
  data:    Item[]
  total:   number
  page:    number
  loading: boolean
  error:   string | null
  setPage: (p: number) => void
  setFilter: (f: Partial<UseItemsOptions>) => void
  refresh: () => void
  create:  (dto: CreateItemDto) => Promise<Item>
  update:  (id: string, dto: Partial<CreateItemDto>) => Promise<Item>
  remove:  (id: string) => Promise<void>
}

export function useItems(initial?: UseItemsOptions): UseItemsReturn {
  const [data,    setData]    = useState<Item[]>([])
  const [total,   setTotal]   = useState(0)
  const [page,    setPage]    = useState(1)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [filter,  setFilterState] = useState<UseItemsOptions>(initial ?? {})
  const [tick,    setTick]    = useState(0)

  const limit = filter.limit ?? 20

  const setFilter = useCallback((f: Partial<UseItemsOptions>) => {
    setFilterState(prev => ({ ...prev, ...f }))
    setPage(1)
  }, [])

  const refresh = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)

    itemApi.list({ ...filter, page, limit })
      .then(res => {
        if (!cancelled) {
          setData(res.data ?? [])
          setTotal(res.total ?? 0)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof ApiError ? e.message : '품목 데이터를 불러오지 못했습니다.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [filter, page, limit, tick])

  const create = useCallback(async (dto: CreateItemDto): Promise<Item> => {
    const item = await itemApi.create(dto)
    refresh()
    return item
  }, [refresh])

  const update = useCallback(async (id: string, dto: Partial<CreateItemDto>): Promise<Item> => {
    const item = await itemApi.update(id, dto)
    refresh()
    return item
  }, [refresh])

  const remove = useCallback(async (id: string): Promise<void> => {
    await itemApi.remove(id)
    refresh()
  }, [refresh])

  return { data, total, page, loading, error, setPage, setFilter, refresh, create, update, remove }
}
