// ─────────────────────────────────────────────────────────────
// DemandForecastScreen – 수요예측 분석 (scm-fc-001)
// 고객예측 / 영업예측 / 실제주문 + 주차별 예측 오차 차트
// ─────────────────────────────────────────────────────────────
'use client'

import { useState, useMemo } from 'react'
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { TrendingUp, RefreshCw, AlertTriangle, CheckCircle2, Activity } from 'lucide-react'

// ── 주차 계산 헬퍼 ────────────────────────────────────────────
function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

function weekLabel(baseDate: Date, offsetWeeks: number): string {
  const d = new Date(baseDate)
  d.setDate(d.getDate() + offsetWeeks * 7)
  const w = getISOWeek(d)
  return `W${String(w).padStart(2, '0')}`
}

// ── 목업 데이터 생성 (주차 기준, 현재 주 ±12) ─────────────────
function generateWeeklyData(weeks: number, itemCode: string) {
  const now = new Date()
  // 이번 주 월요일 기준
  const monday = new Date(now)
  monday.setDate(now.getDate() - (now.getDay() || 7) + 1)

  // 시드 기반 품목별 기준수요
  const seeds: Record<string, number> = {
    ALL:       1200,
    'FG-DX310': 480,
    'FG-AX100': 320,
    'FG-BT200': 240,
    'FG-CX050': 160,
  }
  const base = seeds[itemCode] ?? 1000

  return Array.from({ length: weeks }, (_, i) => {
    const offsetWeeks = i - Math.floor(weeks / 2)
    const label = weekLabel(monday, offsetWeeks)
    const isPast = offsetWeeks < 0
    const isCurrent = offsetWeeks === 0

    // 계절 트렌드 + 노이즈
    const seasonal = 1 + 0.15 * Math.sin((i / weeks) * Math.PI * 2)
    const noise = () => 1 + (Math.random() - 0.5) * 0.12

    const customerForecast = Math.round(base * seasonal * noise())
    const salesForecast    = Math.round(base * seasonal * noise() * 1.05)
    const actualOrder      = isPast || isCurrent
      ? Math.round(base * seasonal * noise() * 0.97)
      : null

    const forecastAvg  = Math.round((customerForecast + salesForecast) / 2)
    const errorPct     = actualOrder != null && forecastAvg > 0
      ? Math.round(((actualOrder - forecastAvg) / forecastAvg) * 1000) / 10
      : null

    return {
      week:             label,
      isCurrent,
      isPast,
      고객예측:          customerForecast,
      영업예측:          salesForecast,
      실제주문:          actualOrder,
      예측오차율:        errorPct,
      // 오차 방향별 분리 (bar 색상 구분)
      오차양수:          errorPct != null && errorPct >= 0 ? errorPct : null,
      오차음수:          errorPct != null && errorPct < 0  ? errorPct : null,
    }
  })
}

// ── 품목 목록 ──────────────────────────────────────────────────
const ITEMS = [
  { code: 'ALL',       name: '전체' },
  { code: 'FG-DX310',  name: 'DX310 무선이어폰' },
  { code: 'FG-AX100',  name: 'AX100 블루투스스피커' },
  { code: 'FG-BT200',  name: 'BT200 충전기' },
  { code: 'FG-CX050',  name: 'CX050 케이블' },
]

const WEEK_OPTIONS = [
  { label: '12주',  value: 12 },
  { label: '16주',  value: 16 },
  { label: '24주',  value: 24 },
]

// ── 커스텀 툴팁 ───────────────────────────────────────────────
const ForecastTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-[11px] min-w-[160px]">
      <div className="font-bold text-gray-700 mb-1.5">{label}</div>
      {payload.map((p: any) => p.value != null && (
        <div key={p.dataKey} className="flex items-center justify-between gap-3">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-semibold">{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</span>
        </div>
      ))}
    </div>
  )
}

const ErrorTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  const val = payload.find((p: any) => p.value != null)
  if (!val) return null
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-[11px]">
      <div className="font-bold text-gray-700 mb-1">{label}</div>
      <div className={`font-semibold ${val.value >= 0 ? 'text-blue-600' : 'text-red-500'}`}>
        예측오차: {val.value > 0 ? '+' : ''}{val.value}%
      </div>
      <div className="text-gray-400 mt-0.5">
        {val.value > 0 ? '실주문 > 예측 (과소예측)' : '실주문 < 예측 (과다예측)'}
      </div>
    </div>
  )
}

// ── MAPE 계산 ─────────────────────────────────────────────────
function calcMape(data: ReturnType<typeof generateWeeklyData>): number {
  const past = data.filter(d => d.예측오차율 != null)
  if (!past.length) return 0
  const sum = past.reduce((s, d) => s + Math.abs(d.예측오차율 ?? 0), 0)
  return Math.round((sum / past.length) * 10) / 10
}

// ─────────────────────────────────────────────────────────────
export default function DemandForecastScreen() {
  const [selectedItem, setSelectedItem] = useState('ALL')
  const [weekCount, setWeekCount]       = useState(16)

  const data = useMemo(
    () => generateWeeklyData(weekCount, selectedItem),
    [weekCount, selectedItem]
  )

  const pastData   = data.filter(d => d.isPast)
  const mape       = calcMape(data)
  const latestActual = data.filter(d => d.실제주문 != null).slice(-1)[0]
  const latestFcAvg  = latestActual
    ? Math.round(((latestActual.고객예측 + latestActual.영업예측) / 2))
    : 0
  const bias = latestActual && latestFcAvg > 0
    ? Math.round(((latestActual.실제주문! - latestFcAvg) / latestFcAvg) * 1000) / 10
    : 0

  // 현재 주 구분선 index
  const currentWeekIdx = data.findIndex(d => d.isCurrent)
  const currentWeekLabel = currentWeekIdx >= 0 ? data[currentWeekIdx].week : ''

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-auto">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-violet-600" />
            <h1 className="text-[15px] font-bold text-gray-900">수요예측 분석</h1>
            <span className="text-[11px] text-gray-400 hidden md:block">고객예측 · 영업예측 · 실제주문 (주차 버킷)</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* 품목 선택 */}
            <select
              value={selectedItem}
              onChange={e => setSelectedItem(e.target.value)}
              className="text-[12px] border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700"
            >
              {ITEMS.map(i => <option key={i.code} value={i.code}>{i.name}</option>)}
            </select>
            {/* 기간 선택 */}
            <div className="flex gap-1">
              {WEEK_OPTIONS.map(o => (
                <button
                  key={o.value}
                  onClick={() => setWeekCount(o.value)}
                  className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
                    weekCount === o.value
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
        {[
          {
            label: 'MAPE (평균절대오차율)',
            value: `${mape}%`,
            sub: mape < 10 ? '우수' : mape < 20 ? '보통' : '개선필요',
            icon: <CheckCircle2 className="w-4 h-4 text-green-500" />,
            border: mape < 10 ? 'border-green-200' : mape < 20 ? 'border-amber-200' : 'border-red-200',
            valueColor: mape < 10 ? 'text-green-700' : mape < 20 ? 'text-amber-700' : 'text-red-600',
          },
          {
            label: '최근 오차율 (Bias)',
            value: `${bias > 0 ? '+' : ''}${bias}%`,
            sub: bias > 0 ? '과소예측' : bias < 0 ? '과다예측' : '정확',
            icon: <Activity className="w-4 h-4 text-blue-500" />,
            border: Math.abs(bias) < 5 ? 'border-green-200' : 'border-amber-200',
            valueColor: bias > 0 ? 'text-blue-600' : bias < 0 ? 'text-red-500' : 'text-green-600',
          },
          {
            label: '분석 대상 주차',
            value: `${weekCount}주`,
            sub: `과거 ${Math.floor(weekCount / 2)}주 + 미래 ${Math.ceil(weekCount / 2)}주`,
            icon: <TrendingUp className="w-4 h-4 text-violet-500" />,
            border: 'border-violet-200',
            valueColor: 'text-violet-700',
          },
          {
            label: '과거 실적 주차',
            value: `${pastData.length}주`,
            sub: '오차 계산 기준',
            icon: <AlertTriangle className="w-4 h-4 text-gray-400" />,
            border: 'border-gray-200',
            valueColor: 'text-gray-700',
          },
        ].map(k => (
          <div key={k.label} className={`bg-white rounded-lg border ${k.border} p-3`}>
            <div className="flex items-center gap-2 mb-1">
              {k.icon}
              <span className="text-[11px] text-gray-500">{k.label}</span>
            </div>
            <div className={`text-[20px] font-bold ${k.valueColor}`}>{k.value}</div>
            <div className="text-[10px] text-gray-400 mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="px-4 pb-4 space-y-4">

        {/* ── Chart 1: 고객예측 / 영업예측 / 실제주문 (주차 버킷) */}
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-[13px] font-bold text-gray-800">고객예측 / 영업예측 / 실제주문</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                주차별 수량 비교 — 점선 이후는 미래 예측 구간
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-gray-300 inline-block" style={{ borderTop: '2px dashed #d1d5db' }} />
              <span className="text-[10px] text-gray-400">현재 주({currentWeekLabel})</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis
                dataKey="week"
                tick={{ fontSize: 10, fill: '#9ca3af' }}
                interval={weekCount <= 12 ? 0 : weekCount <= 16 ? 1 : 2}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#9ca3af' }}
                tickFormatter={(v: number) => v >= 1000 ? `${(v/1000).toFixed(1)}k` : String(v)}
                width={42}
              />
              <Tooltip content={<ForecastTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                formatter={(val: string) => <span className="text-gray-600">{val}</span>}
              />
              {/* 현재 주 구분선 */}
              {currentWeekLabel && (
                <ReferenceLine
                  x={currentWeekLabel}
                  stroke="#9ca3af"
                  strokeDasharray="4 3"
                  label={{ value: '현재', fontSize: 10, fill: '#9ca3af', position: 'top' }}
                />
              )}
              {/* 고객예측 — 보라 점선 (미래 포함 항상 표시) */}
              <Line
                dataKey="고객예측"
                stroke="#7c3aed"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                strokeDasharray="5 3"
                connectNulls
              />
              {/* 영업예측 — 파란 실선 */}
              <Line
                dataKey="영업예측"
                stroke="#2563eb"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls
              />
              {/* 실제주문 — 초록 bar (과거/현재만) */}
              <Bar
                dataKey="실제주문"
                fill="#10b981"
                opacity={0.75}
                radius={[2, 2, 0, 0]}
                maxBarSize={18}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* ── Chart 2: 주차별 예측 오차율 */}
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-[13px] font-bold text-gray-800">주차별 예측 오차율</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                (실제주문 − 예측평균) / 예측평균 × 100 &nbsp;|&nbsp; 양수: 과소예측, 음수: 과다예측
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-blue-400 inline-block" /> 과소예측</span>
              <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-red-400 inline-block" /> 과다예측</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis
                dataKey="week"
                tick={{ fontSize: 10, fill: '#9ca3af' }}
                interval={weekCount <= 12 ? 0 : weekCount <= 16 ? 1 : 2}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#9ca3af' }}
                tickFormatter={(v: number) => `${v}%`}
                domain={['auto', 'auto']}
                width={42}
              />
              <Tooltip content={<ErrorTooltip />} />
              {/* 기준선 0% */}
              <ReferenceLine y={0} stroke="#d1d5db" strokeWidth={1.5} />
              {/* 경고선 ±15% */}
              <ReferenceLine y={15}  stroke="#fbbf24" strokeDasharray="3 3" strokeWidth={1}
                label={{ value: '+15%', fontSize: 9, fill: '#d97706', position: 'right' }} />
              <ReferenceLine y={-15} stroke="#fbbf24" strokeDasharray="3 3" strokeWidth={1}
                label={{ value: '-15%', fontSize: 9, fill: '#d97706', position: 'right' }} />
              {/* 현재 주 구분선 */}
              {currentWeekLabel && (
                <ReferenceLine
                  x={currentWeekLabel}
                  stroke="#9ca3af"
                  strokeDasharray="4 3"
                />
              )}
              <Bar
                dataKey="오차양수"
                name="과소예측(+)"
                fill="#3b82f6"
                opacity={0.8}
                radius={[2, 2, 0, 0]}
                maxBarSize={16}
              />
              <Bar
                dataKey="오차음수"
                name="과다예측(−)"
                fill="#f87171"
                opacity={0.8}
                radius={[0, 0, 2, 2]}
                maxBarSize={16}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* 주차별 상세 테이블 (과거 실적만) */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50">
            주차별 예측 vs 실적 상세 ({pastData.length + (data.find(d=>d.isCurrent) ? 1 : 0)}주)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="text-left px-3 py-2 font-medium text-gray-600">주차</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">고객예측</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">영업예측</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">예측평균</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">실제주문</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600">오차율</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">판정</th>
                </tr>
              </thead>
              <tbody>
                {data.filter(d => d.실제주문 != null).map(r => {
                  const avg = Math.round((r.고객예측 + r.영업예측) / 2)
                  const err = r.예측오차율
                  const verdict = err == null ? '-'
                    : Math.abs(err) < 5  ? { label: '우수', cls: 'text-green-700 bg-green-50 border-green-200' }
                    : Math.abs(err) < 15 ? { label: '보통', cls: 'text-amber-700 bg-amber-50 border-amber-200' }
                    : { label: '불량',   cls: 'text-red-600   bg-red-50   border-red-200' }
                  return (
                    <tr key={r.week} className={`border-b border-gray-100 hover:bg-gray-50 ${r.isCurrent ? 'bg-blue-50/40 font-medium' : ''}`}>
                      <td className="px-3 py-1.5 font-mono text-gray-700">
                        {r.week}
                        {r.isCurrent && <span className="ml-1 text-[9px] text-blue-600 bg-blue-100 px-1 rounded">이번주</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right">{r.고객예측.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right">{r.영업예측.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right text-gray-500">{avg.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{r.실제주문?.toLocaleString()}</td>
                      <td className={`px-3 py-1.5 text-right font-semibold ${
                        err == null ? 'text-gray-300'
                          : err > 0 ? 'text-blue-600' : 'text-red-500'
                      }`}>
                        {err != null ? `${err > 0 ? '+' : ''}${err}%` : '-'}
                      </td>
                      <td className="px-3 py-1.5">
                        {typeof verdict === 'object' && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded border ${verdict.cls}`}>{verdict.label}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
