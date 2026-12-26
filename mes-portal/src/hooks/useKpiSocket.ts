'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import { io, Socket } from 'socket.io-client'
import { DESIGN_DEMO_MODE } from '@/lib/api-client'

// ── KPI 타입 (api/kpi.service.ts와 동기화) ─────────────────
export interface KpiValue {
  id: string
  category: string
  title: string
  value: number | string
  unit?: string
  trend?: 'up' | 'down' | 'flat'
  trendValue?: string
  status: 'normal' | 'warning' | 'danger'
  updatedAt: string
}

export interface DashboardKpi {
  production: KpiValue[]
  quality: KpiValue[]
  equipment: KpiValue[]
  summary: {
    activeWoCount: number
    todayCompletedWo: number
    inProgressOpCount: number
    runningMachineCount: number
    machineStatusConflictCount: number
    machineStatusMissingCount: number
  }
  timestamp: string
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error'

interface UseKpiSocketReturn {
  kpi: DashboardKpi | null
  status: ConnectionStatus
  lastUpdate: Date | null
  refresh: () => void
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

export function useKpiSocket(): UseKpiSocketReturn {
  const socketRef = useRef<Socket | null>(null)
  const { data: session, status: sessionStatus } = useSession()
  const accessToken = sessionStatus === 'authenticated'
    ? (session?.user as { accessToken?: string } | undefined)?.accessToken || null
    : null
  const [kpi, setKpi] = useState<DashboardKpi | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>(DESIGN_DEMO_MODE ? 'disconnected' : 'connecting')
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null)

  useEffect(() => {
    if (DESIGN_DEMO_MODE) return
    if (sessionStatus !== 'authenticated' || !accessToken) {
      socketRef.current?.disconnect()
      socketRef.current = null
      setKpi(null)
      setLastUpdate(null)
      setStatus(sessionStatus === 'loading' ? 'connecting' : 'disconnected')
      return
    }

    const socket = io(`${API_URL}/kpi`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    })
    socketRef.current = socket

    socket.on('connect', () => setStatus('connected'))
    socket.on('disconnect', () => setStatus('disconnected'))
    socket.on('connect_error', () => setStatus('error'))
    socket.on('kpi:update', (data: DashboardKpi) => {
      setKpi(data)
      setLastUpdate(new Date())
    })
    socket.on('kpi:wo-status-changed', (payload: { woNumber: string; prevStatus: string; newStatus: string }) => {
      console.info(`[WO] ${payload.woNumber}: ${payload.prevStatus} → ${payload.newStatus}`)
    })
    socket.on('kpi:operation-completed', (payload: { operationId: string; woNumber: string; sequence: number }) => {
      console.info(`[OP] ${payload.woNumber} SEQ${payload.sequence} 완료`)
    })

    return () => {
      socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [sessionStatus, accessToken])

  const refresh = useCallback(() => {
    socketRef.current?.emit('kpi:request')
  }, [])

  return { kpi, status, lastUpdate, refresh }
}
