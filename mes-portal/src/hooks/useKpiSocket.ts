'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import { DESIGN_DEMO_MODE } from '@/lib/api-client'

// ── KPI 타입 (api/kpi.service.ts와 동기화) ─────────────────
export interface KpiValue {
  id:          string
  category:    string
  title:       string
  value:       number | string
  unit?:       string
  trend?:      'up' | 'down' | 'flat'
  trendValue?: string
  status:      'normal' | 'warning' | 'danger'
  updatedAt:   string
}

export interface DashboardKpi {
  production: KpiValue[]
  quality:    KpiValue[]
  equipment:  KpiValue[]
  summary: {
    activeWoCount:       number
    todayCompletedWo:    number
    inProgressOpCount:   number
    runningMachineCount: number
    machineStatusConflictCount: number
    machineStatusMissingCount: number
  }
  timestamp: string
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error'

interface UseKpiSocketReturn {
  kpi:        DashboardKpi | null
  status:     ConnectionStatus
  lastUpdate: Date | null
  refresh:    () => void    // 수동 새로고침
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

export function useKpiSocket(): UseKpiSocketReturn {
  const socketRef = useRef<Socket | null>(null)
  const [kpi, setKpi]               = useState<DashboardKpi | null>(null)
  const [status, setStatus]         = useState<ConnectionStatus>(DESIGN_DEMO_MODE ? 'disconnected' : 'connecting')
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null)

  useEffect(() => {
    if (DESIGN_DEMO_MODE) return
    const socket = io(`${API_URL}/kpi`, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay:    2000,
    })
    socketRef.current = socket

    socket.on('connect',    () => setStatus('connected'))
    socket.on('disconnect', () => setStatus('disconnected'))
    socket.on('connect_error', () => setStatus('error'))

    socket.on('kpi:update', (data: DashboardKpi) => {
      setKpi(data)
      setLastUpdate(new Date())
    })

    // WO 상태변경 토스트 (콘솔 로그 — 필요시 toast 라이브러리 연결)
    socket.on('kpi:wo-status-changed', (payload: { woNumber: string; prevStatus: string; newStatus: string }) => {
      console.info(`[WO] ${payload.woNumber}: ${payload.prevStatus} → ${payload.newStatus}`)
    })

    socket.on('kpi:operation-completed', (payload: { operationId: string; woNumber: string; sequence: number }) => {
      console.info(`[OP] ${payload.woNumber} SEQ${payload.sequence} 완료`)
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  const refresh = useCallback(() => {
    socketRef.current?.emit('kpi:request')
  }, [])

  return { kpi, status, lastUpdate, refresh }
}
