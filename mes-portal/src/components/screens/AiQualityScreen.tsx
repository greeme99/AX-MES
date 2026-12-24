'use client'

import { DESIGN_DEMO_MODE, getAuthToken } from '@/lib/api-client'

import { useState, useEffect, useCallback } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import {
  Brain, AlertTriangle, TrendingUp, TrendingDown, RefreshCw,
  Activity, Zap, ShieldAlert, CheckCircle, ChevronRight,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

// ─────────────────────────────────────────────────────────────────────────────
// 타입
// ─────────────────────────────────────────────────────────────────────────────
interface HeatmapCell {
  workCenterId: string; workCenterName: string
  itemId: string; itemName: string
  defectRate: number; riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  riskColor: string; zScore: number; anomaly: boolean; sampleSize: number
}
interface TrendPoint { date: string; actual: number; predicted: number }
interface Anomaly {
  id: string; workCenterName: string; itemName: string
  defectRate: number; riskLevel: string; zScore: number
  detectedAt: string; message: string
}
interface Summary {
  totalCells: number; avgDefectRate: number; maxDefectRate: number
  criticalCount: number; highCount: number; mediumCount: number; lowCount: number
  anomalyCount: number; generatedAt: string; _fallback?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// API 호출
// ─────────────────────────────────────────────────────────────────────────────
async function fetchAi<T>(path: string): Promise<T> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/ai${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json()
}

// ─────────────────────────────────────────────────────────────────────────────
// KPI 카드
// ─────────────────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, icon: Icon, color = 'text-slate-300' }: {
  label: string; value: string | number; sub?: string
  icon: React.ComponentType<{ className?: string }>; color?: string
}) {
  return (
    <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-slate-400">{label}</span>
        <Icon className={`w-4 h-4 ${color}`} />
      </div>
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 리스크 배지
// ─────────────────────────────────────────────────────────────────────────────
function RiskBadge({ level }: { level: string }) {
  const styles: Record<string, string> = {
    CRITICAL: 'bg-red-500/20 text-red-400 border-red-500/40',
    HIGH:     'bg-orange-500/20 text-orange-400 border-orange-500/40',
    MEDIUM:   'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
    LOW:      'bg-green-500/20 text-green-400 border-green-500/40',
  }
  const labels: Record<string, string> = {
    CRITICAL: '위험', HIGH: '높음', MEDIUM: '보통', LOW: '양호',
  }
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${styles[level] ?? 'bg-slate-700 text-slate-400'}`}>
      {labels[level] ?? level}
    </span>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 히트맵
// ─────────────────────────────────────────────────────────────────────────────
function HeatmapGrid({ cells, onSelect }: {
  cells: HeatmapCell[]
  onSelect: (wc: string, item: string) => void
}) {
  if (!cells.length) return (
    <div className="flex items-center justify-center h-40 text-slate-500 text-sm">데이터 없음</div>
  )

  // 작업장 / 품목 목록
  const workCenters = Array.from(new Set(cells.map(c => c.workCenterId))).map(id => {
    const c = cells.find(x => x.workCenterId === id)!
    return { id, name: c.workCenterName }
  })
  const items = Array.from(new Set(cells.map(c => c.itemId))).map(id => {
    const c = cells.find(x => x.itemId === id)!
    return { id, name: c.itemName }
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr>
            <th className="text-left text-slate-400 font-normal pb-2 pr-3 min-w-[120px]">작업장 / 품목</th>
            {items.map(item => (
              <th key={item.id} className="text-center text-slate-400 font-normal pb-2 px-1 min-w-[90px]">
                {item.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {workCenters.map(wc => (
            <tr key={wc.id}>
              <td className="text-slate-300 pr-3 py-1 font-medium">{wc.name}</td>
              {items.map(item => {
                const cell = cells.find(c => c.workCenterId === wc.id && c.itemId === item.id)
                if (!cell) return <td key={item.id} className="px-1 py-1"><div className="h-10 bg-slate-800/30 rounded" /></td>
                return (
                  <td key={item.id} className="px-1 py-1">
                    <button
                      onClick={() => onSelect(cell.workCenterId, cell.itemId)}
                      className="w-full h-12 rounded-lg flex flex-col items-center justify-center gap-0.5 border transition-all hover:scale-105 hover:shadow-lg"
                      style={{ backgroundColor: `${cell.riskColor}22`, borderColor: `${cell.riskColor}55` }}
                    >
                      <span className="font-bold" style={{ color: cell.riskColor }}>
                        {(cell.defectRate * 100).toFixed(1)}%
                      </span>
                      {cell.anomaly && (
                        <span className="text-[9px] text-white bg-red-500 px-1 rounded-full leading-none py-0.5">이상</span>
                      )}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-3 mt-3 text-[11px] text-slate-400">
        <span>리스크 범례:</span>
        {[['#22c55e', '양호 <2%'], ['#eab308', '보통 2-5%'], ['#f97316', '높음 5-8%'], ['#ef4444', '위험 ≥8%']].map(([color, label]) => (
          <span key={label} className="flex items-center gap-1">
            <span className="w-3 h-3 rounded" style={{ backgroundColor: color }} />{label}
          </span>
        ))}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 메인 화면
// ─────────────────────────────────────────────────────────────────────────────
export default function AiQualityScreen() {
  const [summary, setSummary]       = useState<Summary | null>(null)
  const [heatmap, setHeatmap]       = useState<{ heatmap: HeatmapCell[] } | null>(null)
  const [trend, setTrend]           = useState<{ points: TrendPoint[]; riskLevel: string; trend: string; currentRate: number; predictedRate: number } | null>(null)
  const [anomalies, setAnomalies]   = useState<{ anomalies: Anomaly[] } | null>(null)
  const [loading, setLoading]       = useState(true)
  const [aiOnline, setAiOnline]     = useState<boolean | null>(null)
  const [selectedWc, setSelectedWc] = useState<string | undefined>()
  const [selectedItem, setSelectedItem] = useState<string | undefined>()
  const [lastUpdated, setLastUpdated]   = useState<Date | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    if (DESIGN_DEMO_MODE) { setAiOnline(false); setLoading(false); return }
    try {
      const [s, h, a] = await Promise.all([
        fetchAi<Summary>('/quality/summary').catch(() => null),
        fetchAi<{ heatmap: HeatmapCell[] }>('/quality/heatmap').catch(() => null),
        fetchAi<{ anomalies: Anomaly[] }>('/quality/anomalies').catch(() => null),
      ])
      setSummary(s); setHeatmap(h); setAnomalies(a)
      setAiOnline(s !== null && s._fallback !== true)
      setLastUpdated(new Date())
    } finally {
      setLoading(false)
    }
  }, [])

  const loadTrend = useCallback(async (wcId?: string, itemId?: string) => {
    if (DESIGN_DEMO_MODE) return
    const params = new URLSearchParams({ days: '14' })
    if (wcId)   params.set('workCenterId', wcId)
    if (itemId) params.set('itemId',       itemId)
    const data = await fetchAi<typeof trend>(`/quality/trend?${params}`).catch(() => null)
    setTrend(data)
  }, [])

  useEffect(() => { load(); loadTrend() }, [load, loadTrend])

  const handleCellSelect = (wcId: string, itemId: string) => {
    setSelectedWc(wcId); setSelectedItem(itemId)
    loadTrend(wcId, itemId)
  }

  const cells = heatmap?.heatmap ?? []
  const selectedCell = cells.find(c => c.workCenterId === selectedWc && c.itemId === selectedItem)

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* 헤더 */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-purple-600/20 rounded-lg flex items-center justify-center">
            <Brain className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">AI 품질예측 대시보드</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className={`w-1.5 h-1.5 rounded-full ${aiOnline ? 'bg-green-400' : 'bg-red-400'}`} />
              {aiOnline === null ? '연결 중...' : aiOnline ? 'AI 서비스 연결됨' : DESIGN_DEMO_MODE ? '데모: AI 예측 서비스 미연결' : 'AI 서비스 미기동 (시뮬레이션 모드)'}
              {lastUpdated && <span>· {lastUpdated.toLocaleTimeString('ko-KR')}</span>}
            </div>
          </div>
        </div>
        <button
          onClick={() => { load(); loadTrend(selectedWc, selectedItem) }}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm text-slate-300 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          새로고침
        </button>
      </div>

      {/* AI 서비스 오프라인 배너 */}
      {aiOnline === false && (
        <div className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
          <Zap className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="text-sm text-amber-300">
            AI 서비스(포트 8000)가 실행되지 않았습니다 — 시뮬레이션 데이터로 UI를 표시합니다.
            <code className="ml-2 text-amber-200 bg-amber-500/20 px-1.5 py-0.5 rounded text-xs">cd api-ai && pip install -r requirements.txt && uvicorn main:app --port 8000</code>
          </p>
        </div>
      )}

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label="평균 불량률"
          value={`${((summary?.avgDefectRate ?? 0) * 100).toFixed(1)}%`}
          sub="전체 작업장 평균"
          icon={Activity}
          color="text-blue-400"
        />
        <KpiCard
          label="최대 불량률"
          value={`${((summary?.maxDefectRate ?? 0) * 100).toFixed(1)}%`}
          sub="단일 공정 최고치"
          icon={TrendingUp}
          color={(summary?.maxDefectRate ?? 0) >= 0.08 ? 'text-red-400' : 'text-orange-400'}
        />
        <KpiCard
          label="고위험 공정"
          value={(summary?.criticalCount ?? 0) + (summary?.highCount ?? 0)}
          sub={`위험 ${summary?.criticalCount ?? 0}  높음 ${summary?.highCount ?? 0}`}
          icon={ShieldAlert}
          color={(summary?.criticalCount ?? 0) > 0 ? 'text-red-400' : 'text-orange-400'}
        />
        <KpiCard
          label="이상 탐지"
          value={summary?.anomalyCount ?? 0}
          sub="2σ 초과 셀"
          icon={AlertTriangle}
          color={(summary?.anomalyCount ?? 0) > 0 ? 'text-yellow-400' : 'text-green-400'}
        />
      </div>

      {/* 히트맵 + 이상 탐지 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 히트맵 */}
        <div className="lg:col-span-2 bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-400" />
              불량률 히트맵 (작업장 × 품목)
            </h2>
            <span className="text-xs text-slate-500">셀 클릭 → 추이 차트 갱신</span>
          </div>
          {loading ? (
            <div className="h-40 flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <HeatmapGrid cells={cells} onSelect={handleCellSelect} />
          )}
        </div>

        {/* 이상탐지 알람 */}
        <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400" />
            이상탐지 알람
            {(anomalies?.anomalies.length ?? 0) > 0 && (
              <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full ml-auto">
                {anomalies!.anomalies.length}
              </span>
            )}
          </h2>
          {!anomalies?.anomalies.length ? (
            <div className="flex flex-col items-center justify-center h-32 gap-2">
              <CheckCircle className="w-8 h-8 text-green-400" />
              <span className="text-sm text-green-400">이상 없음</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {anomalies!.anomalies.map(a => (
                <div key={a.id}
                  className="p-3 rounded-lg border border-slate-600/50 bg-slate-700/30 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-white leading-tight">{a.workCenterName}</span>
                    <RiskBadge level={a.riskLevel} />
                  </div>
                  <div className="text-[11px] text-slate-400">{a.itemName}</div>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="text-red-400 font-semibold">{(a.defectRate * 100).toFixed(1)}%</span>
                    <span className="text-slate-500">z={a.zScore}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 추이 차트 */}
      <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-purple-400" />
              불량률 추이 및 AI 예측선 (14일)
            </h2>
            {selectedCell && (
              <span className="flex items-center gap-1 text-xs text-slate-400">
                <ChevronRight className="w-3 h-3" />
                {selectedCell.workCenterName} × {selectedCell.itemName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs">
            {trend && (
              <>
                <span className="text-slate-400">
                  현재 <span className="text-white font-semibold">{((trend.currentRate ?? 0) * 100).toFixed(1)}%</span>
                </span>
                <span className="text-slate-400">
                  예측 <span className="text-purple-400 font-semibold">{((trend.predictedRate ?? 0) * 100).toFixed(1)}%</span>
                </span>
                <span className="flex items-center gap-1 text-slate-400">
                  추세
                  {trend.trend === 'UP'
                    ? <TrendingUp className="w-3.5 h-3.5 text-red-400" />
                    : <TrendingDown className="w-3.5 h-3.5 text-green-400" />
                  }
                </span>
                <RiskBadge level={trend.riskLevel} />
              </>
            )}
          </div>
        </div>

        {loading || !trend?.points?.length ? (
          <div className="h-52 flex items-center justify-center text-slate-500 text-sm">
            {loading ? <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" /> : '데이터 없음'}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trend.points} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis
                tickFormatter={v => `${(v * 100).toFixed(1)}%`}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                width={50}
              />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                labelStyle={{ color: '#94a3b8' }}
                formatter={(v: number, name: string) => [
                  `${(v * 100).toFixed(2)}%`,
                  name === 'actual' ? '실제 불량률' : 'AI 예측선',
                ]}
              />
              <Legend formatter={(v) => v === 'actual' ? '실제 불량률' : 'AI 예측선'} wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine y={0.05} stroke="#f97316" strokeDasharray="4 4" label={{ value: '주의(5%)', fill: '#f97316', fontSize: 10 }} />
              <ReferenceLine y={0.08} stroke="#ef4444" strokeDasharray="4 4" label={{ value: '위험(8%)', fill: '#ef4444', fontSize: 10 }} />
              <Line type="monotone" dataKey="actual"    stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="predicted" stroke="#a855f7" strokeWidth={2} strokeDasharray="5 5" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
