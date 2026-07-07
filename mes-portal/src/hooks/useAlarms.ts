'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { alarmApi, type Alarm, type AlarmSeverity, type AlarmCategory, ApiError } from '@/lib/api-client'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

interface UseAlarmsReturn {
  alarms:      Alarm[]
  total:       number
  unackCount:  number
  loading:     boolean
  error:       string | null
  page:        number
  setPage:     (p: number) => void
  severity:    AlarmSeverity | undefined
  setSeverity: (s: AlarmSeverity | undefined) => void
  category:    AlarmCategory | undefined
  setCategory: (c: AlarmCategory | undefined) => void
  unackOnly:   boolean
  setUnackOnly:(v: boolean) => void
  refresh:     () => void
  acknowledge: (id: string) => Promise<void>
  acknowledgeAll: () => Promise<void>
  // 실시간 새 알람 (WebSocket)
  newAlarm:    Alarm | null
}

export function useAlarms(limit = 50): UseAlarmsReturn {
  const [alarms,     setAlarms]     = useState<Alarm[]>([])
  const [total,      setTotal]      = useState(0)
  const [unackCount, setUnackCount] = useState(0)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [page,       setPage]       = useState(1)
  const [severity,   setSeverity]   = useState<AlarmSeverity | undefined>()
  const [category,   setCategory]   = useState<AlarmCategory | undefined>()
  const [unackOnly,  setUnackOnly]  = useState(false)
  const [tick,       setTick]       = useState(0)
  const [newAlarm,   setNewAlarm]   = useState<Alarm | null>(null)

  const refresh = useCallback(() => setTick(t => t + 1), [])

  // REST 폴링 (10초)
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)

    alarmApi.list({ severity, category, unackOnly, page, limit })
      .then(res => {
        if (!cancelled) {
          setAlarms(res.data ?? [])
          setTotal(res.total ?? 0)
          setUnackCount(res.unackCount ?? 0)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof ApiError ? e.message : '알람 데이터를 불러오지 못했습니다.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [severity, category, unackOnly, page, limit, tick])

  // 10초 자동 폴링
  useEffect(() => {
    const id = setInterval(refresh, 10_000)
    return () => clearInterval(id)
  }, [refresh])

  // WebSocket: alarm:new / alarm:count 이벤트 구독
  const socketRef = useRef<import('socket.io-client').Socket | null>(null)

  useEffect(() => {
    let socket: import('socket.io-client').Socket | null = null
    let mounted = true

    import('socket.io-client').then(({ io }) => {
      if (!mounted) return
      socket = io(`${BASE_URL}/kpi`, {
        transports: ['websocket'],
        reconnectionAttempts: 5,
        reconnectionDelay: 2000,
      })
      socketRef.current = socket

      socket.on('alarm:new', (alarm: Alarm) => {
        if (!mounted) return
        setNewAlarm(alarm)
        // 목록에 prepend (현재 페이지가 1이면)
        setAlarms(prev => [alarm, ...prev.slice(0, limit - 1)])
        setUnackCount(c => c + 1)
      })

      socket.on('alarm:count', (payload: { unackCount: number }) => {
        if (!mounted) setUnackCount(payload.unackCount)
        else setUnackCount(payload.unackCount)
      })
    })

    return () => {
      mounted = false
      socket?.disconnect()
      socketRef.current = null
    }
  }, [limit])

  const acknowledge = useCallback(async (id: string) => {
    await alarmApi.acknowledge(id)
    setAlarms(prev => prev.map(a => a.id === id
      ? { ...a, acknowledgedAt: new Date().toISOString(), acknowledgedBy: 'user' }
      : a
    ))
    setUnackCount(c => Math.max(0, c - 1))
  }, [])

  const acknowledgeAll = useCallback(async () => {
    await alarmApi.acknowledgeAll()
    setAlarms(prev => prev.map(a => ({ ...a, acknowledgedAt: a.acknowledgedAt ?? new Date().toISOString() })))
    setUnackCount(0)
  }, [])

  return {
    alarms, total, unackCount, loading, error,
    page, setPage,
    severity, setSeverity,
    category, setCategory,
    unackOnly, setUnackOnly,
    refresh, acknowledge, acknowledgeAll,
    newAlarm,
  }
}
