'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'

// ─────────────────────────────────────────────────────────────
// AlarmScreen – 실시간 알람 & 예외 플로우 관리 화면
// Step 2-C: WebSocket 실시간 수신 + REST 폴링 + 확인 처리
// ─────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react'
import {
  BellRing, ShieldAlert, AlertTriangle, Info,
  CheckCircle, RefreshCw, Filter, X,
} from 'lucide-react'
import { useAlarms } from '@/hooks/useAlarms'
import type { Alarm, AlarmSeverity, AlarmCategory } from '@/lib/api-client'

// ── 상수 ─────────────────────────────────────────────────────
const SEVERITY_LABEL: Record<AlarmSeverity, string> = {
  CRITICAL: '위험',
  WARNING:  '경고',
  INFO:     '정보',
}
const SEVERITY_COLOR: Record<AlarmSeverity, { badge: string; row: string; icon: string }> = {
  CRITICAL: {
    badge: 'bg-red-100 text-red-700 border border-red-200',
    row:   'border-l-4 border-l-red-500 bg-red-50/40',
    icon:  'text-red-500',
  },
  WARNING: {
    badge: 'bg-orange-100 text-orange-700 border border-orange-200',
    row:   'border-l-4 border-l-orange-400 bg-orange-50/40',
    icon:  'text-orange-400',
  },
  INFO: {
    badge: 'bg-blue-100 text-blue-700 border border-blue-200',
    row:   'border-l-4 border-l-blue-400 bg-blue-50/30',
    icon:  'text-blue-400',
  },
}
const CATEGORY_LABEL: Record<AlarmCategory, string> = {
  MACHINE:    '설비',
  WORK_ORDER: '작업지시',
  QUALITY:    '품질',
  KPI:        'KPI',
}
const CATEGORY_COLOR: Record<AlarmCategory, string> = {
  MACHINE:    'bg-purple-100 text-purple-700',
  WORK_ORDER: 'bg-blue-100 text-blue-700',
  QUALITY:    'bg-green-100 text-green-700',
  KPI:        'bg-gray-100 text-gray-600',
}

function SeverityIcon({ severity, className }: { severity: AlarmSeverity; className?: string }) {
  const cls = `${SEVERITY_COLOR[severity].icon} ${className ?? 'w-4 h-4'}`
  if (severity === 'CRITICAL') return <ShieldAlert className={cls} />
  if (severity === 'WARNING')  return <AlertTriangle className={cls} />
  return <Info className={cls} />
}

function fmt(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString('ko-KR', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

// ── KPI 요약 카드 ─────────────────────────────────────────────
function SummaryCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 flex flex-col gap-1">
      <div className="text-[10px] text-gray-400">{label}</div>
      <div className={`text-xl font-bold ${color}`}>{value}</div>
    </div>
  )
}

// ── 알람 행 ───────────────────────────────────────────────────
function AlarmRow({ alarm, onAck }: { alarm: Alarm; onAck: (id: string) => void }) {
  const sc = SEVERITY_COLOR[alarm.severity]
  const isAcked = !!alarm.acknowledgedAt

  return (
    <div className={`flex items-start gap-3 px-4 py-3 border-b border-gray-100 transition-all ${
      isAcked ? 'opacity-50 bg-white' : sc.row
    }`}>
      {/* 심각도 아이콘 */}
      <div className="pt-0.5 shrink-0">
        <SeverityIcon severity={alarm.severity} className="w-4 h-4" />
      </div>

      {/* 내용 */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-gray-800">{alarm.title}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${sc.badge}`}>
            {SEVERITY_LABEL[alarm.severity]}
          </span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${CATEGORY_COLOR[alarm.category]}`}>
            {CATEGORY_LABEL[alarm.category]}
          </span>
          {alarm.sourceRef && (
            <span className="text-[10px] font-mono text-gray-500">[{alarm.sourceRef}]</span>
          )}
        </div>
        <div className="text-[11px] text-gray-600 mt-0.5">{alarm.message}</div>
        <div className="text-[10px] text-gray-400 mt-1 flex items-center gap-3">
          <span>{fmt(alarm.createdAt)}</span>
          {isAcked && (
            <span className="text-green-600 flex items-center gap-1">
              <CheckCircle className="w-3 h-3" />
              확인됨 {fmt(alarm.acknowledgedAt)}
            </span>
          )}
        </div>
      </div>

      {/* 확인 버튼 */}
      {!isAcked && (
        <button
          disabled={DESIGN_DEMO_MODE} onClick={() => onAck(alarm.id)}
          className="shrink-0 text-[10px] px-2 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors whitespace-nowrap"
        >
          확인
        </button>
      )}
    </div>
  )
}

// ── 메인 화면 ─────────────────────────────────────────────────
export default function AlarmScreen() {
  const {
    alarms, total, unackCount, loading, error,
    severity, setSeverity,
    category, setCategory,
    unackOnly, setUnackOnly,
    refresh, acknowledge, acknowledgeAll,
    newAlarm,
  } = useAlarms(100)

  // 새 알람 토스트
  const [toast, setToast] = useState<Alarm | null>(null)
  useEffect(() => {
    if (!newAlarm) return
    setToast(newAlarm)
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [newAlarm])

  const criticalCount = alarms.filter(a => a.severity === 'CRITICAL' && !a.acknowledgedAt).length
  const warningCount  = alarms.filter(a => a.severity === 'WARNING'  && !a.acknowledgedAt).length
  const infoCount     = alarms.filter(a => a.severity === 'INFO'     && !a.acknowledgedAt).length

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-50 relative">

      {/* ── 새 알람 토스트 ────────────────────────────────── */}
      {toast && (
        <div className={`absolute top-3 right-3 z-50 max-w-xs px-4 py-3 rounded-lg shadow-lg border flex items-start gap-2 ${
          SEVERITY_COLOR[toast.severity].row
        } bg-white`}>
          <SeverityIcon severity={toast.severity} className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-semibold">{toast.title}</div>
            <div className="text-[10px] text-gray-600 truncate">{toast.message}</div>
          </div>
          <button onClick={() => setToast(null)} className="shrink-0 text-gray-400 hover:text-gray-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── 헤더 ────────────────────────────────────────────── */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-orange-500" />
            <span className="text-[13px] font-semibold text-gray-800">알람 & 예외 현황</span>
            {unackCount > 0 && (
              <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                {unackCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unackCount > 0 && (
              <button
                disabled={DESIGN_DEMO_MODE} onClick={acknowledgeAll}
                className="text-[11px] px-3 py-1.5 rounded border border-gray-300 text-gray-600 hover:bg-gray-50 flex items-center gap-1"
              >
                <CheckCircle className="w-3.5 h-3.5" />
                전체 확인
              </button>
            )}
            <button
              onClick={refresh}
              disabled={loading}
              className="text-[11px] px-3 py-1.5 rounded border border-gray-300 text-gray-600 hover:bg-gray-50 flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              새로고침
            </button>
          </div>
        </div>

        {/* KPI 요약 */}
        <div className="grid grid-cols-4 gap-3 mb-3">
          <SummaryCard label="미확인 전체" value={unackCount} color="text-gray-800" />
          <SummaryCard label="위험 (미확인)" value={criticalCount} color="text-red-600" />
          <SummaryCard label="경고 (미확인)" value={warningCount} color="text-orange-500" />
          <SummaryCard label="정보 (미확인)" value={infoCount} color="text-blue-600" />
        </div>

        {/* 필터 바 */}
        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-3.5 h-3.5 text-gray-400 shrink-0" />

          {/* 심각도 */}
          {(['CRITICAL', 'WARNING', 'INFO'] as AlarmSeverity[]).map(s => (
            <button
              key={s}
              onClick={() => setSeverity(severity === s ? undefined : s)}
              className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
                severity === s
                  ? SEVERITY_COLOR[s].badge + ' font-semibold'
                  : 'border-gray-200 text-gray-500 hover:bg-gray-50'
              }`}
            >
              {SEVERITY_LABEL[s]}
            </button>
          ))}

          <div className="w-px h-4 bg-gray-200 mx-1" />

          {/* 카테고리 */}
          {(['MACHINE', 'WORK_ORDER', 'QUALITY', 'KPI'] as AlarmCategory[]).map(c => (
            <button
              key={c}
              onClick={() => setCategory(category === c ? undefined : c)}
              className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
                category === c
                  ? CATEGORY_COLOR[c] + ' font-semibold border-current'
                  : 'border-gray-200 text-gray-500 hover:bg-gray-50'
              }`}
            >
              {CATEGORY_LABEL[c]}
            </button>
          ))}

          <div className="w-px h-4 bg-gray-200 mx-1" />

          {/* 미확인만 */}
          <button
            onClick={() => setUnackOnly(!unackOnly)}
            className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
              unackOnly
                ? 'bg-gray-800 text-white border-gray-800'
                : 'border-gray-200 text-gray-500 hover:bg-gray-50'
            }`}
          >
            미확인만
          </button>

          {(severity || category || unackOnly) && (
            <button
              onClick={() => { setSeverity(undefined); setCategory(undefined); setUnackOnly(false) }}
              className="text-[11px] text-blue-600 hover:underline flex items-center gap-1"
            >
              <X className="w-3 h-3" /> 필터 초기화
            </button>
          )}

          <span className="ml-auto text-[10px] text-gray-400">총 {total}건 · 10초 자동갱신</span>
        </div>
      </div>

      {/* ── 알람 목록 ────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">
        {error && (
          <div className="px-4 py-3 text-[11px] text-red-500 flex items-center gap-2 bg-red-50 border-b border-red-100">
            <ShieldAlert className="w-3.5 h-3.5" /> {error}
          </div>
        )}

        {!loading && alarms.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-300">
            <CheckCircle className="w-10 h-10 text-green-300" />
            <span className="text-[12px] text-gray-400">알람 없음 — 시스템 정상</span>
          </div>
        )}

        {loading && alarms.length === 0 && (
          <div className="flex items-center justify-center h-32 gap-2 text-gray-400 text-[11px]">
            <RefreshCw className="w-4 h-4 animate-spin" /> 로딩 중…
          </div>
        )}

        {alarms.map(alarm => (
          <AlarmRow
            key={alarm.id}
            alarm={alarm}
            onAck={acknowledge}
          />
        ))}
      </div>
    </div>
  )
}
