'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

type ProbeState = 'idle' | 'checking' | 'ok' | 'http-error' | 'network-error' | 'not-configured'

const API_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_API_URL?.trim())

function unwrap(value: unknown): unknown {
  if (value && typeof value === 'object' && 'statusCode' in value && 'data' in value) {
    return (value as { data: unknown }).data
  }
  return value
}

export default function SystemStatusScreen() {
  const { user, isAuth, loading } = useAuth()
  const [probeState, setProbeState] = useState<ProbeState>(DESIGN_DEMO_MODE ? 'idle' : API_CONFIGURED ? 'idle' : 'not-configured')
  const [httpStatus, setHttpStatus] = useState<number | null>(null)
  const [apiStatus, setApiStatus] = useState('')
  const [apiTimestamp, setApiTimestamp] = useState('')
  const [checkedAt, setCheckedAt] = useState('')
  const requestNo = useRef(0)
  const controller = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    if (DESIGN_DEMO_MODE || !API_CONFIGURED) return
    const current = ++requestNo.current
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    setProbeState('checking')
    setHttpStatus(null)
    setApiStatus('')
    setApiTimestamp('')
    setCheckedAt(new Date().toISOString())
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/health/ping`, {
        method: 'GET',
        cache: 'no-store',
        signal: abort.signal,
      })
      if (current !== requestNo.current) return
      setHttpStatus(response.status)
      if (!response.ok) {
        setProbeState('http-error')
        return
      }
      const payload = unwrap(await response.json())
      if (!payload || typeof payload !== 'object' || !('status' in payload) || !('timestamp' in payload)) {
        setProbeState('http-error')
        setHttpStatus(502)
        return
      }
      const safe = payload as { status: unknown; timestamp: unknown }
      if (typeof safe.status !== 'string' || typeof safe.timestamp !== 'string' || Number.isNaN(Date.parse(safe.timestamp))) {
        setProbeState('http-error')
        setHttpStatus(502)
        return
      }
      setApiStatus(safe.status)
      setApiTimestamp(safe.timestamp)
      setProbeState('ok')
    } catch {
      if (abort.signal.aborted || current !== requestNo.current) return
      setProbeState('network-error')
    }
  }, [])

  useEffect(() => {
    if (DESIGN_DEMO_MODE) return
    if (!API_CONFIGURED) {
      setProbeState('not-configured')
      return
    }
    void refresh()
    return () => {
      requestNo.current += 1
      controller.current?.abort()
    }
  }, [refresh])

  const statusText = () => {
    if (DESIGN_DEMO_MODE) return '데모 모드 · live API 확인 안 함'
    if (!API_CONFIGURED) return 'API 주소가 구성되지 않음'
    if (probeState === 'checking') return 'API ping 확인 중'
    if (probeState === 'ok') return `API 응답 정상 · ${apiStatus}`
    if (probeState === 'network-error') return 'API에 연결하지 못함 · 네트워크 또는 서버 응답 확인 필요'
    if (probeState === 'http-error' && httpStatus === 401) return 'API 응답 401 · 인증이 필요함'
    if (probeState === 'http-error' && httpStatus === 403) return 'API 응답 403 · 접근이 거부됨'
    if (probeState === 'http-error') return `API 응답 오류 · HTTP ${httpStatus ?? '응답 형식 확인 필요'}`
    return '확인 전'
  }

  return <section className="h-full overflow-auto p-4 space-y-4" data-testid="system-status-screen">
    <header>
      <h2 className="text-lg font-semibold">시스템 운영 상태 진단</h2>
      <p className="text-sm text-gray-600">현재 포털 실행 모드, 설정 존재 여부, 로그인 세션과 API process ping 결과를 안전하게 확인합니다.</p>
    </header>

    <div className="grid gap-3 md:grid-cols-2">
      <article className="rounded border bg-white p-3 space-y-1" aria-label="실행 모드">
        <h3 className="font-medium">포털 실행 모드</h3>
        <p data-testid="portal-mode">{DESIGN_DEMO_MODE ? 'Demo · 조회 전용' : 'Real · live API 모드'}</p>
        <p className="text-xs text-gray-500">API 주소 설정: {API_CONFIGURED ? '구성됨' : '미설정'} (주소 값은 표시하지 않음)</p>
      </article>

      <article className="rounded border bg-white p-3 space-y-1" aria-label="현재 세션">
        <h3 className="font-medium">현재 세션</h3>
        <p data-testid="session-state">{loading ? '세션 확인 중' : isAuth ? '로그인됨' : '로그인 세션 없음'}</p>
        {isAuth && user && <>
          <p>역할: {user.roleName} ({user.roleCode})</p>
          <p className="text-xs text-gray-500">세션 권한: {user.permissions?.length ?? 0}개 · 이 값은 로그인 세션 기준이며 서버의 최신 권한 확인을 뜻하지 않습니다.</p>
        </>}
      </article>
    </div>

    <article className="rounded border bg-white p-3 space-y-2" aria-label="API ping 상태">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium">API 공개 ping</h3>
        <button type="button" onClick={() => void refresh()} disabled={DESIGN_DEMO_MODE || !API_CONFIGURED} className="rounded border px-3 py-1 disabled:opacity-50">상태 새로고침</button>
      </div>
      <p role={probeState === 'http-error' || probeState === 'network-error' || probeState === 'not-configured' ? 'alert' : 'status'} data-testid="api-probe-state">{statusText()}</p>
      {probeState === 'ok' && <p data-testid="api-reported-time" className="text-sm">API 응답 시각: {apiTimestamp}</p>}
      {checkedAt && !DESIGN_DEMO_MODE && API_CONFIGURED && <p data-testid="checked-at" className="text-xs text-gray-500">마지막 확인 시작: {checkedAt}</p>}
      {DESIGN_DEMO_MODE && <p role="note">Demo에서는 live API ping을 실행하지 않습니다. 현재 화면은 설정과 세션 표기만 제공합니다.</p>}
      <p className="text-xs text-gray-500">ping은 Nest API process 응답만 확인합니다. DB·ERP·재고·전표 연결, 사용자 데이터 또는 Vercel 배포 상태를 검사하지 않습니다.</p>
    </article>
  </section>
}
