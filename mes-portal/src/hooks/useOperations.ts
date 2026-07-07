// ─────────────────────────────────────────────
// useOperations – WorkOrder별 공정 데이터 페칭
// ─────────────────────────────────────────────
'use client'

import { useState, useEffect, useCallback } from 'react'
import { operationApi, type Operation, type OpStatus, type ReportResultDto, ApiError } from '@/lib/api-client'

interface UseOperationsReturn {
  data:          Operation[]
  loading:       boolean
  error:         string | null
  refresh:       () => void
  changeStatus:  (id: string, status: OpStatus, opts?: { machineId?: string; operatorId?: string; reason?: string }) => Promise<void>
  reportResult:  (id: string, dto: ReportResultDto) => Promise<void>
}

export function useOperations(workOrderId: string | null): UseOperationsReturn {
  const [data,    setData]    = useState<Operation[]>([])
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [tick,    setTick]    = useState(0)

  const refresh = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    if (!workOrderId) { setData([]); return }
    let cancelled = false
    setLoading(true); setError(null)

    operationApi.listByWorkOrder(workOrderId)
      .then(ops => { if (!cancelled) setData(ops) })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof ApiError ? e.message : '공정 데이터를 불러오지 못했습니다.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [workOrderId, tick])

  const changeStatus = useCallback(async (
    id: string,
    status: OpStatus,
    opts?: { machineId?: string; operatorId?: string; reason?: string },
  ) => {
    await operationApi.changeStatus(id, status, opts)
    refresh()
  }, [refresh])

  const reportResult = useCallback(async (id: string, dto: ReportResultDto) => {
    await operationApi.reportResult(id, dto)
    refresh()
  }, [refresh])

  return { data, loading, error, refresh, changeStatus, reportResult }
}
