// ─────────────────────────────────────────────────────────────
// LogisticsMoveScreen – 이동지시 처리/입출고 현황
// log-010 이동지시 처리현황 / log-011 이동지시 입출고현황
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import LogisticsPager from '@/components/ui/LogisticsPager'
import { shipmentApi, DESIGN_DEMO_MODE, type LogisticsMove, type MoveSummary } from '@/lib/api-client'
import {
  ArrowLeftRight, RefreshCw, CheckCircle2, Zap, AlertTriangle, Search, Filter,
} from 'lucide-react'

type TabId = 'plan' | 'processing' | 'inout' | 'history'

const TABS: { id: TabId; label: string }[] = [
  { id: 'plan', label: '이동요청 계획 조회' },
  { id: 'processing', label: '이동지시 처리현황' },
  { id: 'inout',      label: '입출고 현황' },
  { id: 'history',    label: '이동지시 이력' },
]

type MoveStatus = 'PENDING' | 'ASSIGNED' | 'IN_TRANSIT' | 'DELAYED' | 'COMPLETED' | 'CANCELLED'

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  PENDING:    { label: '대기',   color: 'text-gray-600  bg-gray-50  border-gray-200'  },
  ASSIGNED:   { label: '배정', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  DELAYED:    { label: '지연', color: 'text-red-600 bg-red-50 border-red-200' },
  IN_TRANSIT: { label: '이동중', color: 'text-blue-700  bg-blue-50  border-blue-200'  },
  COMPLETED:  { label: '완료',   color: 'text-green-700 bg-green-50 border-green-200' },
  CANCELLED:  { label: '취소',   color: 'text-red-600   bg-red-50   border-red-200'   },
}

const MOVE_TYPE_MAP: Record<string, { label: string; inIcon: boolean }> = {
  INBOUND:      { label: '입고',   inIcon: true  },
  OUTBOUND:     { label: '출고',   inIcon: false },
  INTERNAL:     { label: '내부이동', inIcon: true  },
  WIP_TRANSFER: { label: 'WIP이동', inIcon: true  },
  PICKING:      { label: '출하피킹', inIcon: false },
}

export default function LogisticsMoveScreen({ initialTab = "processing" }: { initialTab?: TabId }) {
  const [tab,setTab] = useState<TabId>(initialTab)
  const [summary,setSummary] = useState<MoveSummary|null>(null)
  const [rows,setRows] = useState<LogisticsMove[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState<string|null>(null)
  const [summaryError,setSummaryError] = useState<string|null>(null)
  const [search,setSearch] = useState('')
  const [statusFilter,setStatusFilter] = useState<MoveStatus|'ALL'>(initialTab === 'plan' ? 'PENDING' : 'ALL')
  const [typeFilter,setTypeFilter] = useState('ALL')
  const [dateFrom,setDateFrom] = useState('')
  const [dateTo,setDateTo] = useState('')
  const [page,setPage] = useState(1)
  const [total,setTotal] = useState(0)
  const [tick,setTick] = useState(0)
  const limit=50

  useEffect(()=>{
    let cancelled=false
    shipmentApi.moveSummary().then(s=>{if(!cancelled){setSummary(s);setSummaryError(null)}})
      .catch(()=>{if(!cancelled)setSummaryError('이동지시 요약 조회 실패')})
    return ()=>{cancelled=true}
  },[tick])

  useEffect(()=>{
    let cancelled=false
    const timer=setTimeout(()=>{
      setLoading(true);setError(null)
      shipmentApi.listMoves({scope:tab==='plan'?'processing':tab,page,limit,q:search.trim()||undefined,status:statusFilter==='ALL'?undefined:statusFilter,moveType:typeFilter==='ALL'?undefined:typeFilter,dateFrom:dateFrom||undefined,dateTo:dateTo||undefined})
        .then(r=>{if(!cancelled){setRows(r.data??[]);setTotal(r.total)}})
        .catch(e=>{if(!cancelled){setRows([]);setTotal(0);setError(e instanceof Error?e.message:'이동지시 조회 실패')}})
        .finally(()=>{if(!cancelled)setLoading(false)})
    },180)
    return ()=>{cancelled=true;clearTimeout(timer)}
  },[tab,page,search,statusFilter,typeFilter,dateFrom,dateTo,tick])

  function resetPage(){setPage(1);setLoading(true)}
  function changeTab(next:TabId){setTab(next);setRows([]);setSearch('');setStatusFilter(next==='plan'?'PENDING':'ALL');setTypeFilter('ALL');setDateFrom('');setDateTo('');resetPage()}

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
            <h1 className="text-[15px] font-bold text-gray-900">{tab==='plan'?'이동지시 계획 조회':'이동지시 관리'}</h1>
            {DESIGN_DEMO_MODE && <span className="text-[11px] text-indigo-700">데모 데이터 · 조회 전용</span>}
            <span className="text-[11px] text-gray-400 hidden md:block">{tab==='plan'?'저장된 대기 요청 조회 · 계획 생성/확정 미지원':'처리현황·입출고'}</span>
          </div>
          <button onClick={()=>{setTick(t=>t+1);setLoading(true)}} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600">
            <RefreshCw className="w-3 h-3" /> 새로고침
          </button>
        </div>
      </div>

      {tab==='plan' && <div className="border-b border-indigo-100 bg-indigo-50 px-4 py-1.5 text-[11px] text-indigo-800">기존 이동요청 중 대기 상태를 표시합니다. 계획 생성, 이동 확정, 재고 반영은 수행하지 않습니다.</div>}

      {/* KPI 카드 */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
          {[
            {
              label: '전체 이동지시',
              value: summary.total,
              unit: '건',
              icon: <ArrowLeftRight className="w-4 h-4 text-gray-400" />,
              border: 'border-gray-200',
              valueColor: 'text-gray-900',
            },
            {
              label: '완료',
              value: summary.completed,
              unit: '건',
              icon: <CheckCircle2 className="w-4 h-4 text-green-500" />,
              border: 'border-green-200',
              valueColor: 'text-green-700',
            },
            {
              label: '완료율',
              value: summary.completionRate,
              unit: '%',
              icon: <CheckCircle2 className="w-4 h-4 text-blue-500" />,
              border: 'border-blue-200',
              valueColor: summary.completionRate >= 90 ? 'text-green-600' : summary.completionRate >= 70 ? 'text-amber-600' : 'text-red-600',
            },
            {
              label: '자동화 비율',
              value: summary.autoRate,
              unit: '%',
              icon: <Zap className="w-4 h-4 text-amber-500" />,
              border: 'border-amber-200',
              valueColor: 'text-amber-700',
            },
          ].map(k => (
            <div key={k.label} className={`bg-white rounded-lg border ${k.border} p-3 flex items-center gap-3`}>
              <div className="shrink-0">{k.icon}</div>
              <div>
                <div className="text-[11px] text-gray-500">{k.label}</div>
                <div className={`text-[18px] font-bold ${k.valueColor}`}>
                  {k.value}<span className="text-[11px] font-normal ml-0.5 text-gray-400">{k.unit}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 탭 */}
      <div className="border-b border-gray-200 bg-white shrink-0 px-4">
        <div className="flex gap-0 text-[12px]">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => changeTab(t.id)}
              className={`px-4 py-2 border-b-2 font-medium transition-colors ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
              <span className="ml-1 text-[10px] text-gray-400">
                {tab===t.id ? "("+total+")" : ""}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 검색/필터 */}
      <div className="px-4 py-2 flex items-center gap-3 flex-wrap shrink-0 bg-white border-b border-gray-100">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="이동번호·품목코드·위치"
            value={search}
            onChange={e => {setSearch(e.target.value);resetPage()}}
            className="pl-8 text-[12px] border border-gray-200 rounded px-3 py-1.5 bg-white w-48"
          />
        </div>
        <div className="flex items-center gap-1 text-[12px]">
          <Filter className="w-3.5 h-3.5 text-gray-400" />
          <select
            value={statusFilter}
            aria-label="이동 상태" onChange={e => {setStatusFilter(e.target.value as MoveStatus | 'ALL');resetPage()}}
            className="border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700"
          >
            <option value="ALL">전체 상태</option>
            {Object.entries(STATUS_MAP).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select
            value={typeFilter}
            aria-label="이동 유형" onChange={e => {setTypeFilter(e.target.value);resetPage()}}
            className="border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700"
          >
            <option value="ALL">전체 유형</option>
            {Object.entries(MOVE_TYPE_MAP).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        <input type="date" aria-label="시작일" value={dateFrom} onChange={e=>{setDateFrom(e.target.value);resetPage()}} className="border rounded px-2 py-1 text-[11px]" />
        <input type="date" aria-label="종료일" value={dateTo} onChange={e=>{setDateTo(e.target.value);resetPage()}} className="border rounded px-2 py-1 text-[11px]" />
      </div>
      {tab==='history' && <div className="px-4 py-1 text-[11px] text-gray-600">저장된 이동지시 이력 조회 · 전표/물류표 원문 미연동</div>}

      {/* 본문 */}
      <div className="flex-1 overflow-auto px-4 py-3 min-h-0">
        {summaryError && <p role="alert" className="text-red-600 text-[11px]">{summaryError}</p>}
        {error && (
          <div className="flex items-center gap-2 text-[12px] text-red-500 bg-red-50 border border-red-200 rounded p-3 mb-3">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {error}
          </div>
        )}
        {loading ? (
          <div className="flex items-center justify-center h-32 text-[13px] text-gray-400 gap-2">
            <span className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
            로딩 중…
          </div>
        ) : (
          <>
            <MoveTable rows={rows} tab={tab} total={total} />
            <LogisticsPager total={total} page={page} limit={limit} busy={loading} onPage={p=>{setPage(p);setLoading(true)}} />
          </>
        )}
      </div>
    </div>
  )
}

// ── 이동지시 테이블 ───────────────────────────────────────────
function MoveTable({ rows, tab, total }: { rows: LogisticsMove[]; tab: TabId; total:number }) {
  const title = tab === 'plan' ? '대기 이동요청 계획' : tab === 'processing' ? '이동지시 처리 현황' : tab==='history'?'이동지시 이력':'입출고 현황'
  const quantities=new Map<string,number>()
  for(const row of rows)quantities.set(row.uom,(quantities.get(row.uom)??0)+Number(row.qty))

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50 flex items-center justify-between">
        <span>{title} ({total}건)</span>
        {tab === 'processing' && (
          <span className="text-[11px] text-gray-400">미완료 이동지시 목록</span>
        )}
      </div>
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            <th className="text-left px-3 py-2 font-medium text-gray-600">이동번호</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">이동일</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">유형</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">품목</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">출발지</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">도착지</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">수량</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">자동화</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">상태</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">완료시각</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={10} className="text-center py-10 text-gray-400">데이터 없음</td>
            </tr>
          ) : rows.map(r => {
            const statusCfg  = STATUS_MAP[r.status] ?? { label: r.status, color: 'text-gray-600 bg-gray-50 border-gray-200' }
            const typeCfg    = MOVE_TYPE_MAP[r.moveType] ?? { label: r.moveType, inIcon: true }
            const isPending  = r.status === 'PENDING'
            const isTransit  = r.status === 'IN_TRANSIT'

            return (
              <tr
                key={r.id}
                className={`border-b border-gray-100 hover:bg-gray-50 ${isPending ? '' : isTransit ? 'bg-blue-50/40' : ''}`}
              >
                <td className="px-3 py-2 font-mono text-indigo-700">{r.moveId}</td>
                <td className="px-3 py-2 text-gray-500 hidden md:table-cell">{r.moveDate?.slice(0, 10)}</td>
                <td className="px-3 py-2">
                  <span title={r.sourceMoveType ?? r.moveType} className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                    typeCfg.inIcon
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-orange-700 bg-orange-50 border-orange-200'
                  }`}>
                    {typeCfg.label}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-800">{r.item.itemCode}</div>
                  <div className="text-[11px] text-gray-400 hidden md:block">{r.item.name}</div>
                </td>
                <td className="px-3 py-2 text-gray-500 hidden md:table-cell">{r.sourceLocation}</td>
                <td className="px-3 py-2 text-gray-500 hidden md:table-cell">{r.targetLocation}</td>
                <td className="px-3 py-2 text-right font-medium">{Number(r.qty).toLocaleString()} <span className="text-gray-400 font-normal">{r.uom}</span></td>
                <td className="px-3 py-2">
                  {r.automationFlag ? (
                    <span className="flex items-center gap-1 text-[10px] text-amber-700 font-medium">
                      <Zap className="w-3 h-3" /> 자동
                    </span>
                  ) : (
                    <span className="text-[10px] text-gray-400">수동</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span title={r.sourceStatus ?? r.status} className={`text-[10px] font-medium px-2 py-0.5 rounded border ${statusCfg.color}`}>
                    {statusCfg.label}
                  </span>
                </td>
                <td className="px-3 py-2 text-gray-400 hidden md:table-cell">
                  {r.completedTime ? new Date(r.completedTime).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '-'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {/* 집계 푸터 */}
      {rows.length > 0 && (
        <div className="border-t border-gray-200 px-3 py-2 bg-gray-50 flex items-center gap-6 text-[11px] text-gray-500">
          <span>현재 페이지 {rows.length}건</span>
          <span>자동화 {rows.filter(r => r.automationFlag).length}건 ({rows.length > 0 ? Math.round(rows.filter(r => r.automationFlag).length / rows.length * 100) : 0}%)</span>
          <span>페이지 수량 {Array.from(quantities,([unit,qty])=>qty.toLocaleString("ko-KR",{maximumFractionDigits:3})+" "+unit).join(" · ")}</span>
        </div>
      )}
    </div>
  )
}
