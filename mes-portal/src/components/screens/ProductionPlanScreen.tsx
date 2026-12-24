// ─────────────────────────────────────────────────────────────
// ProductionPlanScreen – 생산계획 조회 (prod-010)
// WO 목록을 날짜/상태 기준으로 계획 vs 실적 비교
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import LogisticsPager from '@/components/ui/LogisticsPager'
import { workOrderApi, DESIGN_DEMO_MODE, WorkOrder, WoStatus, WorkOrderPlanSummary } from '@/lib/api-client'
import StatusBadge from '@/components/ui/StatusBadge'
import { CalendarDays, RefreshCw, TrendingUp, AlertTriangle, CheckCircle2, Clock } from 'lucide-react'

// 상태 한글 라벨
const WO_STATUS_LABEL: Record<WoStatus, string> = {
  PLANNED:     '계획',
  RELEASED:    '릴리즈',
  IN_PROGRESS: '진행중',
  ON_HOLD:     '보류',
  COMPLETED:   '완료',
  CLOSED:      '마감',
  CANCELLED:   '취소',
}

type DateRange = 'today' | 'week' | 'month'

const DATE_RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: 'today', label: '오늘' },
  { value: 'week',  label: '이번 주' },
  { value: 'month', label: '이번 달' },
]

function getDateRange(range: DateRange): { from: string; to: string } {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
  if (range === 'today') {
    const s = fmt(now)
    return { from: s, to: s }
  }
  if (range === 'week') {
    const day = now.getDay()
    const mon = new Date(now); mon.setDate(now.getDate() - (day === 0 ? 6 : day - 1))
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6)
    return { from: fmt(mon), to: fmt(sun) }
  }
  // month
  const from = `${now.getFullYear()}-${pad(now.getMonth()+1)}-01`
  const lastDay = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate()
  const to = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${lastDay}`
  return { from, to }
}

function achieveRate(wo: WorkOrder): number {
  if (!wo.plannedQty || wo.plannedQty <= 0) return 0
  return Math.round((Number(wo.completedQty) / Number(wo.plannedQty)) * 1000) / 10
}

function progressColor(rate: number): string {
  if (rate >= 90) return 'bg-green-500'
  if (rate >= 60) return 'bg-amber-400'
  return 'bg-red-400'
}

function isDelayed(wo: WorkOrder): boolean {
  const now = new Date()
  const end = new Date(wo.plannedEnd)
  return end < now && !['COMPLETED','CLOSED','CANCELLED'].includes(wo.status)
}

export default function ProductionPlanScreen({ componentsOnly = false }: { componentsOnly?: boolean }) {
  const [dateRange, setDateRange] = useState<DateRange>('week')
  const [statusFilter, setStatusFilter] = useState<WoStatus | 'ALL'>('ALL')
  const [rows, setRows] = useState<WorkOrder[]>([])
  const [summary, setSummary] = useState<WorkOrderPlanSummary|null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search,setSearch]=useState('')
  const [page,setPage]=useState(1)
  const [tick,setTick]=useState(0)
  const [total,setTotal]=useState(0)
  const limit=50
  useEffect(()=>{
    let stopped=false
    const timer=setTimeout(()=>{
      setLoading(true);setError(null)
      const {from,to}=getDateRange(dateRange)
      const params={plannedStartFrom:from,plannedStartTo:to,status:statusFilter==='ALL'?undefined:statusFilter,planScope:componentsOnly?'components' as const:'all' as const,search:search.trim()||undefined}
      Promise.all([workOrderApi.list({...params,page,limit}),workOrderApi.planSummary(params)])
        .then(([list,sum])=>{if(!stopped){setRows(list.data);setTotal(list.total);setSummary(sum)}})
        .catch(e=>{if(!stopped){setRows([]);setTotal(0);setSummary(null);setError(e instanceof Error?e.message:'생산계획 조회 실패')}})
        .finally(()=>{if(!stopped)setLoading(false)})
    },160)
    return ()=>{stopped=true;clearTimeout(timer)}
  },[dateRange,statusFilter,componentsOnly,search,page,tick])
  const completed=summary?.completed??0, delayed=summary?.delayed??0, inProg=summary?.inProgress??0, planRate=summary?.completionRate??0
  const qty=(n:number|string)=>Number(n).toLocaleString('ko-KR',{maximumFractionDigits:3})

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-blue-600" />
            <h1 className="text-[15px] font-bold text-gray-900">{componentsOnly?'부품생산계획':'생산계획 조회'}</h1>
            <span className="text-xs text-gray-500">{componentsOnly?'부품·반제품 작업지시 기준 (MRP 자동 산출 아님)':'작업지시 계획 시작일 기준'}</span>
            {DESIGN_DEMO_MODE && <span className="text-xs text-indigo-700">데모 데이터 · 조회 전용</span>}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* 날짜 범위 */}
            <div className="flex rounded-md overflow-hidden border border-gray-200 text-[12px]">
              {DATE_RANGE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => {setDateRange(opt.value);setPage(1)}}
                  className={`px-3 py-1.5 ${dateRange === opt.value
                    ? 'bg-blue-600 text-white font-medium'
                    : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <input placeholder="WO/품목/LOT 검색" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} className="border rounded p-1 text-xs" />
            {/* 상태 필터 */}
            <select
              value={statusFilter}
              onChange={e => {setStatusFilter(e.target.value as WoStatus | 'ALL');setPage(1)}}
              className="text-[12px] border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700"
            >
              <option value="ALL">전체 상태</option>
              {(Object.keys(WO_STATUS_LABEL) as WoStatus[]).map(s => (
                <option key={s} value={s}>{WO_STATUS_LABEL[s]}</option>
              ))}
            </select>
            <button
              onClick={()=>setTick(n=>n+1)}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600"
            >
              <RefreshCw className="w-3 h-3" />
              새로고침
            </button>
          </div>
        </div>
      </div>

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
        {[
          { label: '계획 WO', value: summary?.activeTotal??0,    unit: '건', icon: <CalendarDays className="w-4 h-4 text-blue-500" />, color: 'border-blue-200' },
          { label: '완료',    value: completed, unit: '건', icon: <CheckCircle2 className="w-4 h-4 text-green-500" />, color: 'border-green-200' },
          { label: '진행중',  value: inProg,    unit: '건', icon: <Clock className="w-4 h-4 text-amber-500" />, color: 'border-amber-200' },
          { label: '지연',    value: delayed,   unit: '건', icon: <AlertTriangle className="w-4 h-4 text-red-500" />, color: 'border-red-200' },
        ].map(k => (
          <div key={k.label} className={`bg-white rounded-lg border ${k.color} p-3 flex items-center gap-3`}>
            <div className="shrink-0">{k.icon}</div>
            <div>
              <div className="text-[11px] text-gray-500">{k.label}</div>
              <div className="text-[18px] font-bold text-gray-900">{k.value}<span className="text-[11px] font-normal ml-0.5 text-gray-400">{k.unit}</span></div>
            </div>
          </div>
        ))}
      </div>

      {/* 계획달성률 바 */}
      <div className="px-4 pb-3 shrink-0">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-medium text-gray-700 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
              작업지시 완료율 (취소 제외)
            </span>
            <span className="text-[14px] font-bold text-blue-600">{planRate}%</span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${progressColor(planRate)}`}
              style={{ width: `${planRate}%` }}
            />
          </div>
          <div className="text-[10px] text-gray-400 mt-1">{completed}/{summary?.activeTotal??0}건 완료 · 취소 {summary?.cancelled??0}건</div>
        </div>
      </div>

      <div className="px-4 pb-2 text-xs flex gap-3 flex-wrap">
        {summary?.byUnit.map(u=><div key={u.unit} className="border bg-white rounded p-2">계획 <b>{qty(u.plannedQty)} {u.unit}</b> · 양품 실적 <b>{qty(u.completedQty)} {u.unit}</b></div>)}
        <span className="text-gray-500">검색 전체 기준 · 서로 다른 단위 합산 제외</span>
      </div>
      {/* 테이블 */}
      <div className="flex-1 overflow-auto px-4 pb-4 min-h-0">
        {error && (
          <div className="text-[12px] text-red-500 bg-red-50 border border-red-200 rounded p-3 mb-3">{error}</div>
        )}
        {loading ? (
          <div className="flex items-center justify-center h-32 text-[13px] text-gray-400 gap-2">
            <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            로딩 중…
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-3 py-2 font-medium text-gray-600 w-8">#</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">WO 번호</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">품목</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">상태</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">계획 수량</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">실적 수량</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600">달성률</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">계획 기간</th>
                  <th className="text-center px-3 py-2 font-medium text-gray-600 hidden md:table-cell">지연</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-10 text-gray-400">해당 기간에 작업지시가 없습니다</td>
                  </tr>
                ) : (
                  rows.map((wo, i) => {
                    const rate = achieveRate(wo)
                    const delayed = isDelayed(wo)
                    return (
                      <tr key={wo.id} className={`border-b border-gray-100 hover:bg-gray-50 ${delayed ? 'bg-red-50' : ''}`}>
                        <td className="px-3 py-2 text-gray-400">{(page-1)*limit+i+1}</td>
                        <td className="px-3 py-2 font-mono font-medium text-blue-700">{wo.woNumber}</td>
                        <td className="px-3 py-2 hidden md:table-cell text-gray-700">
                          <div className="font-medium">{wo.item?.itemCode}</div>
                          <div className="text-[11px] text-gray-400">{wo.item?.name}</div>
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={wo.status} />
                        </td>
                        <td className="px-3 py-2 text-right hidden md:table-cell text-gray-700">{qty(wo.plannedQty)} {wo.item?.unit}</td>
                        <td className="px-3 py-2 text-right hidden md:table-cell font-medium text-gray-900">{qty(wo.completedQty)} {wo.item?.unit}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden min-w-[40px]">
                              <div className={`h-full rounded-full ${progressColor(rate)}`} style={{ width: `${Math.min(rate,100)}%` }} />
                            </div>
                            <span className="text-[11px] text-gray-600 font-medium">{rate}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 hidden md:table-cell text-gray-500 whitespace-nowrap">
                          {new Date(wo.plannedStart).toLocaleDateString('ko-KR')} ~<br className="md:hidden" /> {new Date(wo.plannedEnd).toLocaleDateString('ko-KR')}
                        </td>
                        <td className="px-3 py-2 text-center hidden md:table-cell">
                          {delayed && <span className="text-[10px] text-red-600 bg-red-100 px-1.5 py-0.5 rounded">지연</span>}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
            <LogisticsPager total={total} page={page} limit={limit} busy={loading} onPage={setPage} />
          </div>
        )}
      </div>
    </div>
  )
}
