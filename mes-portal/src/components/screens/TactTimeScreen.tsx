// ─────────────────────────────────────────────────────────────
// TactTimeScreen – Tact Time 관리 / 실적분석 (prod-020, prod-021)
// 표준 Tact Time vs 실측 사이클타임 비교
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import { kpiAnalysisApi, DESIGN_DEMO_MODE, TactTimeRow } from '@/lib/api-client'
import { Timer, RefreshCw, AlertTriangle, CheckCircle2, TrendingUp, TrendingDown } from 'lucide-react'

const STATUS_CONFIG = {
  normal:  { label: '정상',    color: 'text-green-700 bg-green-50 border-green-200' },
  warning: { label: '주의',    color: 'text-amber-700 bg-amber-50 border-amber-200' },
  danger:  { label: '초과',    color: 'text-red-700 bg-red-50 border-red-200' },
  no_data: { label: '데이터없음', color: 'text-gray-500 bg-gray-50 border-gray-200' },
}

type FilterStatus = 'ALL' | 'normal' | 'warning' | 'danger' | 'no_data'
type ViewMode = 'manage' | 'analysis'

export default function TactTimeScreen({initialMode = 'manage', title}: {initialMode?: ViewMode; title?: string}) {
  const [rows, setRows]         = useState<TactTimeRow[]>([])
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const [filter, setFilter]     = useState<FilterStatus>('ALL')
  const [viewMode, setViewMode] = useState<ViewMode>(initialMode)
  const [itemFilter, setItemFilter] = useState('')

  const [tick,setTick]=useState(0)
  useEffect(()=>{
    let stopped=false
    const timer=setTimeout(()=>{
      setLoading(true);setError(null)
      kpiAnalysisApi.getTactTime().then(data=>{if(!stopped)setRows(data)})
        .catch(e=>{if(!stopped){setRows([]);setError(e instanceof Error?e.message:'Tact Time 조회 실패')}})
        .finally(()=>{if(!stopped)setLoading(false)})
    },0)
    return ()=>{stopped=true;clearTimeout(timer)}
  },[tick])

  const filtered = rows.filter(r => {
    if (filter !== 'ALL' && r.status !== filter) return false
    if (itemFilter && !r.itemCode.toLowerCase().includes(itemFilter.toLowerCase()) &&
        !r.itemName.toLowerCase().includes(itemFilter.toLowerCase()) &&
        !r.operationCode.toLowerCase().includes(itemFilter.toLowerCase())) return false
    return true
  })

  // 요약
  const counts = {
    total:   rows.length,
    normal:  rows.filter(r => r.status === 'normal').length,
    warning: rows.filter(r => r.status === 'warning').length,
    danger:  rows.filter(r => r.status === 'danger').length,
    no_data: rows.filter(r => r.status === 'no_data').length,
  }

  // 분석: 아이템별 집계 (analysis 뷰용)
  const itemAnalysis = (() => {
    const map = new Map<string, { itemCode: string; itemName: string; rows: TactTimeRow[] }>()
    for (const r of filtered) {
      if (!map.has(r.itemCode)) map.set(r.itemCode, { itemCode: r.itemCode, itemName: r.itemName, rows: [] })
      map.get(r.itemCode)!.rows.push(r)
    }
    return Array.from(map.values()).sort((a, b) => a.itemCode.localeCompare(b.itemCode))
  })()

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-blue-600" />
            <h1 className="text-[15px] font-bold text-gray-900">{title ?? (initialMode==='analysis'?'Tact Time 실적분석':'Tact Time 관리')}</h1>
            {DESIGN_DEMO_MODE && <span className="text-xs text-indigo-700">데모 데이터</span>}
            <span className="text-[11px] text-gray-400 hidden md:block">표준시간 vs 실측 경과시간/처리수량 (조회 전용)</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* 뷰 토글 */}
            <div className="flex rounded-md overflow-hidden border border-gray-200 text-[12px]">
              <button
                onClick={() => setViewMode('manage')}
                className={`px-3 py-1.5 ${viewMode === 'manage' ? 'bg-blue-600 text-white font-medium' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                공정별 관리
              </button>
              <button
                onClick={() => setViewMode('analysis')}
                className={`px-3 py-1.5 ${viewMode === 'analysis' ? 'bg-blue-600 text-white font-medium' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                품목별 분석
              </button>
            </div>
            <button onClick={()=>setTick(n=>n+1)} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600">
              <RefreshCw className="w-3 h-3" /> 새로고침
            </button>
          </div>
        </div>
      </div>

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
        {/* 전체 카드 (필터 없음) */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 flex items-center gap-3">
          <Timer className="w-4 h-4 text-gray-400 shrink-0" />
          <div>
            <div className="text-[11px] text-gray-500">전체 공정</div>
            <div className="text-[18px] font-bold text-gray-900">{counts.total}<span className="text-[11px] font-normal ml-0.5 text-gray-400">건</span></div>
          </div>
        </div>
        {([
          { key: 'normal',  label: '표준 내',         color: 'border-green-200',  icon: <CheckCircle2 className="w-4 h-4 text-green-500" /> },
          { key: 'warning', label: '주의 (1~20%초과)', color: 'border-amber-200',  icon: <TrendingUp className="w-4 h-4 text-amber-500" /> },
          { key: 'danger',  label: '초과 (>20%)',      color: 'border-red-200',    icon: <AlertTriangle className="w-4 h-4 text-red-500" /> },
        ] as const).map(k => (
          <button
            key={k.key}
            onClick={() => setFilter(filter === k.key ? 'ALL' : k.key)}
            className={`bg-white rounded-lg border ${k.color} p-3 flex items-center gap-3 text-left hover:shadow-sm transition-shadow ${filter === k.key ? 'ring-2 ring-blue-400' : ''}`}
          >
            <div className="shrink-0">{k.icon}</div>
            <div>
              <div className="text-[11px] text-gray-500">{k.label}</div>
              <div className="text-[18px] font-bold text-gray-900">{counts[k.key]}<span className="text-[11px] font-normal ml-0.5 text-gray-400">건</span></div>
            </div>
          </button>
        ))}
      </div>

      {/* 검색 */}
      <div className="px-4 pb-2 shrink-0">
        <input
          type="text"
          placeholder="품목코드 · 품목명 · 공정코드 검색"
          value={itemFilter}
          onChange={e => setItemFilter(e.target.value)}
          className="w-full max-w-xs text-[12px] border border-gray-200 rounded px-3 py-1.5 bg-white"
        />
      </div>

      {/* 본문 */}
      <div className="flex-1 overflow-auto px-4 pb-4 min-h-0">
        {error && <div className="text-[12px] text-red-500 bg-red-50 border border-red-200 rounded p-3 mb-3">{error}</div>}
        {loading ? (
          <div className="flex items-center justify-center h-32 text-[13px] text-gray-400 gap-2">
            <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            로딩 중…
          </div>
        ) : viewMode === 'manage' ? (
          <ManageTable rows={filtered} />
        ) : (
          <AnalysisView items={itemAnalysis} />
        )}
      </div>
    </div>
  )
}

// ── 공정별 관리 테이블 ───────────────────────────────────────
function ManageTable({ rows }: { rows: TactTimeRow[] }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="text-left px-3 py-2 font-medium text-gray-600">품목</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">공정</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">작업장</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">표준 (분/단위)</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">실측 가중평균 (분/단위)</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">표준 대비</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">샘플수</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">상태</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={8} className="text-center py-10 text-gray-400">데이터 없음</td></tr>
          ) : rows.map(r => {
            const cfg = STATUS_CONFIG[r.status]
            const diff = r.actualAvgMin !== null && r.standardTimeMin > 0
              ? r.actualAvgMin - r.standardTimeMin
              : null
            return (
              <tr key={r.stepId} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900">{r.itemCode}</div>
                  <div className="text-[11px] text-gray-400 truncate max-w-[120px]">{r.itemName}</div>
                </td>
                <td className="px-3 py-2">
                  <div className="font-mono text-blue-700">{r.operationCode}</div>
                  <div className="text-[11px] text-gray-500">{r.sequence}. {r.operationName}</div>
                </td>
                <td className="px-3 py-2 text-gray-600 hidden md:table-cell">{r.workCenterName}</td>
                <td className="px-3 py-2 text-right font-medium text-gray-900">
                  {r.standardTimeMin > 0 ? r.standardTimeMin.toFixed(1) : '–'}
                </td>
                <td className="px-3 py-2 text-right font-medium">
                  {r.actualAvgMin !== null ? (
                    <span className={r.status === 'danger' ? 'text-red-600' : r.status === 'warning' ? 'text-amber-600' : 'text-green-600'}>
                      {r.actualAvgMin.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-gray-400">–</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right hidden md:table-cell">
                  {diff !== null ? (
                    <span className={`flex items-center justify-end gap-0.5 font-medium ${diff > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {diff > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {diff > 0 ? '+' : ''}{diff.toFixed(2)}분
                    </span>
                  ) : <span className="text-gray-400">–</span>}
                </td>
                <td className="px-3 py-2 text-gray-500 hidden md:table-cell">{r.sampleCount}건</td>
                <td className="px-3 py-2">
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${cfg.color}`}>{cfg.label}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── 품목별 분석 뷰 ────────────────────────────────────────────
function AnalysisView({ items }: { items: { itemCode: string; itemName: string; rows: TactTimeRow[] }[] }) {
  return (
    <div className="space-y-4">
      {items.length === 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center text-[13px] text-gray-400">
          분석할 데이터가 없습니다
        </div>
      )}
      {items.map(item => {
        const withData = item.rows.filter(r => r.actualAvgMin !== null)
        const danger   = item.rows.filter(r => r.status === 'danger').length
        const warning  = item.rows.filter(r => r.status === 'warning').length
        return (
          <div key={item.itemCode} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            {/* 품목 헤더 */}
            <div className={`px-4 py-2.5 border-b border-gray-100 flex items-center justify-between ${danger > 0 ? 'bg-red-50' : warning > 0 ? 'bg-amber-50' : 'bg-gray-50'}`}>
              <div>
                <span className="font-mono font-bold text-gray-900 text-[13px]">{item.itemCode}</span>
                <span className="ml-2 text-[12px] text-gray-500">{item.itemName}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                {danger > 0 && <span className="text-red-700 bg-red-100 px-1.5 py-0.5 rounded border border-red-200">초과 {danger}건</span>}
                {warning > 0 && <span className="text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200">주의 {warning}건</span>}
                <span className="text-gray-500">{item.rows.length}공정 | 실적 {withData.length}건</span>
              </div>
            </div>
            {/* 공정 라인 */}
            <div className="p-3 flex flex-wrap gap-2">
              {item.rows.map(r => {
                const cfg = STATUS_CONFIG[r.status]
                const ratio = r.achieveRatio
                return (
                  <div key={r.stepId} className={`flex flex-col gap-1 p-2.5 rounded border min-w-[140px] ${cfg.color}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[12px]">{r.sequence}. {r.operationCode}</span>
                      <span className="text-[10px] font-medium px-1 py-0.5 rounded bg-white bg-opacity-50">{cfg.label}</span>
                    </div>
                    <div className="text-[11px] opacity-80 truncate">{r.operationName}</div>
                    <div className="flex gap-2 text-[11px] mt-0.5">
                      <span>표준: <b>{r.standardTimeMin > 0 ? r.standardTimeMin.toFixed(1) : '–'}분</b></span>
                      <span>실측: <b>{r.actualAvgMin !== null ? r.actualAvgMin.toFixed(1) : '–'}분</b></span>
                    </div>
                    {ratio !== null && (
                      <div className="text-[10px] opacity-80">표준대비 {ratio}%</div>
                    )}
                    {/* 막대 시각화 */}
                    {r.actualAvgMin !== null && r.standardTimeMin > 0 && (() => {
                      const maxW = Math.max(r.standardTimeMin, r.actualAvgMin) * 1.2
                      const stdPct  = (r.standardTimeMin  / maxW) * 100
                      const actPct  = (r.actualAvgMin     / maxW) * 100
                      return (
                        <div className="space-y-0.5 mt-1">
                          <div className="flex items-center gap-1">
                            <span className="text-[9px] w-6 opacity-70">표준</span>
                            <div className="flex-1 h-1.5 bg-white bg-opacity-50 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-400 rounded-full" style={{ width: `${stdPct}%` }} />
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[9px] w-6 opacity-70">실측</span>
                            <div className="flex-1 h-1.5 bg-white bg-opacity-50 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${r.status === 'danger' ? 'bg-red-500' : r.status === 'warning' ? 'bg-amber-400' : 'bg-green-500'}`} style={{ width: `${actPct}%` }} />
                            </div>
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
