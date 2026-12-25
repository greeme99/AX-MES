// ─────────────────────────────────────────────────────────────
// ProductionDashboard – 생산현황 종합 대시보드
// 금일 WO 진척 · 설비 가동 현황 · 공정별 실적을 한 화면에
// ─────────────────────────────────────────────────────────────
'use client'

import { useState, useEffect, useCallback } from 'react'
import { useWorkOrders } from '@/hooks/useWorkOrders'
import { useMachines } from '@/hooks/useMachines'
import StatusBadge from '@/components/ui/StatusBadge'
import { workOrderApi, machineApi, type WorkOrder, type Machine, type MachineStatus } from '@/lib/api-client'
import {
  RefreshCw, Factory, Zap, ZapOff, CheckSquare,
  Clock, TrendingUp, AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ── KPI 카드 ─────────────────────────────────────────────────
function KpiBox({
  label, value, unit, color, icon: Icon, sub,
}: {
  label: string
  value: number | string
  unit?: string
  color: string
  icon: React.ElementType
  sub?: string
}) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-gray-500">{label}</span>
        <div className={cn('w-7 h-7 rounded-full flex items-center justify-center', color)}>
          <Icon className="w-3.5 h-3.5 text-white" />
        </div>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-[24px] font-bold text-gray-900">{value}</span>
        {unit && <span className="text-[12px] text-gray-400">{unit}</span>}
      </div>
      {sub && <div className="text-[10px] text-gray-400">{sub}</div>}
    </div>
  )
}

// ── 가동률 원형 게이지 ────────────────────────────────────────
function OeeGauge({ pct, label }: { pct: number; label: string }) {
  const r = 36
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ

  const color =
    pct >= 85 ? '#22c55e' :
    pct >= 70 ? '#f59e0b' : '#ef4444'

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="88" height="88" viewBox="0 0 88 88">
        <circle cx="44" cy="44" r={r} fill="none" stroke="#f3f4f6" strokeWidth="8" />
        <circle
          cx="44" cy="44" r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          transform="rotate(-90 44 44)"
          style={{ transition: 'stroke-dasharray 0.5s ease' }}
        />
        <text x="44" y="44" textAnchor="middle" dominantBaseline="middle"
          fontSize="14" fontWeight="bold" fill={color}>
          {pct}%
        </text>
      </svg>
      <span className="text-[11px] text-gray-500">{label}</span>
    </div>
  )
}

// ── WO 진척 바 ────────────────────────────────────────────────
function WoProgressRow({ wo }: { wo: WorkOrder }) {
  const pct = Number(wo.plannedQty) > 0
    ? Math.round((Number(wo.completedQty) / Number(wo.plannedQty)) * 100)
    : 0
  const isDelayed = wo.status === 'IN_PROGRESS' && new Date(wo.plannedEnd) < new Date()

  return (
    <div className="flex items-center gap-3 py-1.5 border-b border-gray-50 last:border-0">
      <div className="w-28 shrink-0">
        <div className="font-mono text-[11px] text-blue-600 truncate">{wo.woNumber}</div>
        <div className="text-[10px] text-gray-400 truncate">{wo.item.name}</div>
      </div>
      <StatusBadge status={wo.status} size="xs" dot />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <div className="flex-1 bg-gray-100 rounded-full h-1.5">
            <div
              className={cn('h-full rounded-full transition-all', pct >= 100 ? 'bg-green-500' : 'bg-blue-500')}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[10px] text-gray-500 w-8 text-right">{pct}%</span>
        </div>
        <div className="text-[10px] text-gray-400">
          {Number(wo.completedQty)}/{Number(wo.plannedQty)} {wo.item.unit}
        </div>
      </div>
      {isDelayed && (
        <span className="text-[9px] text-red-500 border border-red-200 rounded px-1 shrink-0">지연</span>
      )}
    </div>
  )
}

// ── 설비 상태 미니 카드 ───────────────────────────────────────
const MC_STATUS_COLOR: Record<MachineStatus, string> = {
  RUNNING: 'bg-green-500',
  IDLE:    'bg-gray-300',
  DOWN:    'bg-red-500',
  PM:      'bg-amber-400',
  SETUP:   'bg-cyan-400',
}

function MachineMini({ m }: { m: Machine }) {
  const status = m.currentStatus?.status ?? 'IDLE'
  return (
    <div className={cn(
      'rounded border p-1.5 text-center',
      status === 'RUNNING' ? 'border-green-200 bg-green-50' :
      status === 'DOWN'    ? 'border-red-200   bg-red-50'   :
      status === 'PM'      ? 'border-amber-200 bg-amber-50' :
      'border-gray-100 bg-white'
    )}>
      <div className={cn('w-2 h-2 rounded-full mx-auto mb-1', MC_STATUS_COLOR[status])} />
      <div className="text-[9px] font-mono text-gray-600 truncate">{m.machineCode}</div>
      <div className="text-[9px] text-gray-400 truncate">{m.name.length > 8 ? m.name.slice(0, 8) + '…' : m.name}</div>
    </div>
  )
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────
export default function ProductionDashboard() {
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  // 활성 WO (IN_PROGRESS + RELEASED)
  const { data: inProgressWo, refresh: refreshWo } = useWorkOrders({ status: 'IN_PROGRESS', limit: 10 })
  const { data: releasedWo,   refresh: refreshRel } = useWorkOrders({ status: 'RELEASED',    limit: 10 })
  const { data: completedWo,  refresh: refreshCmp } = useWorkOrders({ status: 'COMPLETED',   limit: 100 })
  const { data: machines,     refresh: refreshMc }  = useMachines()

  const refresh = useCallback(() => {
    refreshWo(); refreshRel(); refreshCmp(); refreshMc()
    setLastUpdated(new Date())
  }, [refreshWo, refreshRel, refreshCmp, refreshMc])

  // 30초 자동 갱신
  useEffect(() => {
    setLastUpdated(new Date())
    const t = setInterval(refresh, 30_000)
    return () => clearInterval(t)
  }, [refresh])

  // KPI 계산
  const activeWo    = [...inProgressWo, ...releasedWo]
  const runningMc   = machines.filter(m => m.currentStatus?.status === 'RUNNING').length
  const downMc      = machines.filter(m => m.currentStatus?.status === 'DOWN').length
  const totalMc     = machines.length
  const availPct    = totalMc > 0 ? Math.round(((totalMc - downMc) / totalMc) * 100) : 0
  const runningPct  = totalMc > 0 ? Math.round((runningMc / totalMc) * 100) : 0

  // 금일 총 완료수량 (completed WO들의 completedQty 합산)
  const todayWo = completedWo.filter(w => w.actualEnd && new Date(w.actualEnd).toDateString() === new Date().toDateString())
  const todayCompleted = todayWo.reduce((s, w) => s + Number(w.completedQty), 0)

  // IN_PROGRESS WO 진척률 평균
  const avgProgress = inProgressWo.length > 0
    ? Math.round(
        inProgressWo.reduce((s, w) =>
          s + (Number(w.plannedQty) > 0 ? Number(w.completedQty) / Number(w.plannedQty) : 0), 0
        ) / inProgressWo.length * 100
      )
    : 0

  const allActiveWo = [...inProgressWo, ...releasedWo].slice(0, 12)

  return (
    <div className="flex flex-col h-full min-h-0 bg-gray-50">

      {/* ── 헤더 ── */}
      <div className="flex items-center gap-3 px-4 py-2.5 bg-white border-b border-gray-200 shrink-0">
        <Factory className="w-4 h-4 text-blue-600" />
        <h2 className="text-[13px] font-bold text-gray-800">생산현황 대시보드</h2>
        <span className="text-[10px] text-gray-400">기준: 오늘 / 30초 자동 갱신</span>
        <div className="flex-1" />
        <span className="text-[10px] text-gray-400">
          갱신 {lastUpdated ? lastUpdated.toLocaleTimeString('ko-KR') : '—'}
        </span>
        <button onClick={refresh} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* ── KPI 상단 카드 ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiBox
            label="진행 중 WO"
            value={inProgressWo.length}
            unit="건"
            color="bg-blue-500"
            icon={TrendingUp}
            sub={`지시 대기: ${releasedWo.length}건`}
          />
          <KpiBox
            label="금일 완료"
            value={todayWo.length}
            unit="건"
            color="bg-green-500"
            icon={CheckSquare}
            sub={`총 ${todayCompleted.toLocaleString()} EA 생산`}
          />
          <KpiBox
            label="가동 설비"
            value={runningMc}
            unit={`/ ${totalMc}대`}
            color="bg-indigo-500"
            icon={Zap}
            sub={`비가동: ${downMc}대`}
          />
          <KpiBox
            label="평균 진척률"
            value={avgProgress}
            unit="%"
            color={avgProgress >= 70 ? 'bg-green-500' : avgProgress >= 40 ? 'bg-amber-500' : 'bg-red-500'}
            icon={Factory}
            sub="진행 중 WO 기준"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* ── WO 진척 현황 (2/3) ── */}
          <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
              <h3 className="text-[12px] font-bold text-gray-700">작업지시 진척 현황</h3>
              <span className="text-[10px] text-gray-400">활성 {allActiveWo.length}건</span>
            </div>
            <div className="p-4 overflow-y-auto max-h-80">
              {allActiveWo.length === 0 ? (
                <div className="text-center text-gray-400 text-[12px] py-8">
                  진행 중인 작업지시가 없습니다.
                </div>
              ) : (
                allActiveWo.map(wo => <WoProgressRow key={wo.id} wo={wo} />)
              )}
            </div>
          </div>

          {/* ── 설비 가동률 (1/3) ── */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
              <h3 className="text-[12px] font-bold text-gray-700">설비 가동 현황</h3>
              <span className="text-[10px] text-gray-400">{totalMc}대</span>
            </div>
            <div className="p-4">
              {/* OEE 게이지 */}
              <div className="flex justify-around mb-4">
                <OeeGauge pct={availPct}   label="가용률" />
                <OeeGauge pct={runningPct} label="가동률" />
              </div>

              {/* 상태별 카운트 */}
              <div className="grid grid-cols-3 gap-1.5 mb-4">
                {([
                  { label: '가동', count: runningMc, color: 'text-green-600 bg-green-50' },
                  { label: '대기', count: machines.filter(m => (m.currentStatus?.status ?? 'IDLE') === 'IDLE').length, color: 'text-gray-500 bg-gray-50' },
                  { label: '비가동', count: downMc, color: 'text-red-600 bg-red-50' },
                ] as const).map(it => (
                  <div key={it.label} className={cn('rounded p-2 text-center', it.color)}>
                    <div className="text-[18px] font-bold">{it.count}</div>
                    <div className="text-[9px]">{it.label}</div>
                  </div>
                ))}
              </div>

              {/* 설비 미니 그리드 */}
              {machines.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5 max-h-32 overflow-y-auto">
                  {machines.map(m => <MachineMini key={m.id} m={m} />)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── 금일 완료 WO 목록 ── */}
        {todayWo.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-gray-100">
              <CheckSquare className="w-3.5 h-3.5 text-green-600" />
              <h3 className="text-[12px] font-bold text-gray-700">금일 완료 WO</h3>
              <span className="text-[10px] text-gray-400">{todayWo.length}건</span>
            </div>
            <div className="p-3 flex flex-wrap gap-2">
              {todayWo.slice(0, 20).map(wo => (
                <div key={wo.id} className="flex items-center gap-1.5 bg-green-50 border border-green-200 rounded px-2 py-1">
                  <span className="font-mono text-[10px] text-green-700">{wo.woNumber}</span>
                  <span className="text-[10px] text-green-600">
                    {Number(wo.completedQty)} {wo.item.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
