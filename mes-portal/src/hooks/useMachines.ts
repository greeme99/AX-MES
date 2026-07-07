'use client'

import { useState, useEffect, useCallback } from 'react'
import { machineApi, type Machine, type MachineStatus, ApiError } from '@/lib/api-client'

interface UseMachinesReturn {
  data:          Machine[]
  loading:       boolean
  error:         string | null
  refresh:       () => void
  changeStatus:  (id: string, status: MachineStatus, reason?: string) => Promise<void>
}

export function useMachines(workCenterId?: string): UseMachinesReturn {
  const [data,    setData]    = useState<Machine[]>([])
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [tick,    setTick]    = useState(0)

  const refresh = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)

    machineApi.list({ workCenterId, limit: 100 })
      .then(res => {
        if (!cancelled) setData(res.data ?? [])
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof ApiError ? e.message : '설비 데이터를 불러오지 못했습니다.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [workCenterId, tick])

  const changeStatus = useCallback(async (id: string, status: MachineStatus, reason?: string) => {
    await machineApi.changeStatus(id, status, reason)
    refresh()
  }, [refresh])

  return { data, loading, error, refresh, changeStatus }
}
