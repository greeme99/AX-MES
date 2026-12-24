// ─────────────────────────────────────────────────────────────
// ProductionOrderScreen – 생산오더(ERP 수주) 관리 (Phase B)
// scm-ord-001 수주 현황 조회 / scm-ord-002 수주 대비 납기 분석
// 오더 목록 + WO 배분/진척 + 상태머신 전이 (실제 ERP 연계 별도)
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import LogisticsPager from '@/components/ui/LogisticsPager'
import {
  productionOrderApi, DESIGN_DEMO_MODE,
  type ProductionOrder, type ProductionOrderStatus, type PoSummary,
} from '@/lib/api-client'
import {
  ClipboardList, RefreshCw, AlertTriangle, Search, Zap, ChevronRight, Factory,
} from 'lucide-react'

const STATUS_MAP: Record<ProductionOrderStatus, { label: string; color: string }> = {
  RECEIVED:    { label: '수신',   color: 'text-gray-600   bg-gray-50   border-gray-200'   },
  PLANNED:     { label: '계획',   color: 'text-blue-700   bg-blue-50   border-blue-200'   },
  RELEASED:    { label: '배포',   color: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  IN_PROGRESS: { label: '진행',   color: 'text-amber-700  bg-amber-50  border-amber-200'  },
  COMPLETED:   { label: '완료',   color: 'text-green-700  bg-green-50  border-green-200'  },
  CANCELLED:   { label: '취소',   color: 'text-red-600    bg-red-50    border-red-200'    },
}

// 상태머신 (백엔드와 동일 규칙 — 버튼 노출용)
const NEXT_STATUS: Record<ProductionOrderStatus, ProductionOrderStatus[]> = {
  RECEIVED:    ['PLANNED', 'CANCELLED'],
  PLANNED:     ['RELEASED', 'CANCELLED'],
  RELEASED:    ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED:   [],
  CANCELLED:   [],
}

export default function ProductionOrderScreen({ analysisOnly = false }: { analysisOnly?: boolean }) {
  const { can } = useAuth()
  const canWrite = !DESIGN_DEMO_MODE && !analysisOnly && can('wo:*')
  const [orders, setOrders] = useState<ProductionOrder[]>([])
  const [summary, setSummary] = useState<PoSummary | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selected, setSelected] = useState<ProductionOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summaryError, setSummaryError] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProductionOrderStatus | 'ALL'>('ALL')
  const [dueFrom, setDueFrom] = useState('')
  const [dueTo, setDueTo] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [tick, setTick] = useState(0)
  const [acting, setActing] = useState(false)
  const [qty, setQty] = useState('')
  const [plannedStart, setPlannedStart] = useState('')
  const [plannedEnd, setPlannedEnd] = useState('')
  const limit = 50
  const q = search.trim()

  useEffect(() => {
    let cancelled = false
    productionOrderApi.summary().then(s => { if (!cancelled) { setSummary(s); setSummaryError(false) } })
      .catch(() => { if (!cancelled) { setSummary(null); setSummaryError(true) } })
    return () => { cancelled = true }
  }, [tick])
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      setLoading(true); setError(null)
      productionOrderApi.list({ page, limit, q: q || undefined, status: statusFilter === 'ALL' ? undefined : statusFilter, dueFrom: dueFrom || undefined, dueTo: dueTo || undefined })
        .then(list => { if (!cancelled) { setOrders(list.data); setTotal(list.total) } })
        .catch(e => { if (!cancelled) { setOrders([]); setTotal(0); setError(e instanceof Error ? e.message : '수주 조회 실패') } })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, 160)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [page, q, statusFilter, dueFrom, dueTo, tick])
  useEffect(() => {
    if (!selectedId) return
    let cancelled = false
    productionOrderApi.get(selectedId).then(order => { if (!cancelled) setSelected(order) })
      .catch(e => { if (!cancelled) { setSelected(null); setActionError(e instanceof Error ? e.message : '상세 조회 실패') } })
      .finally(() => { if (!cancelled) setDetailLoading(false) })
    return () => { cancelled = true }
  }, [selectedId, tick])

  const refresh = () => { if (selectedId) setDetailLoading(true); setTick(n => n + 1) }
  const resetPage = () => setPage(1)
  const select = (order: ProductionOrder) => {
    if (acting || selectedId === order.id) return
    setDetailLoading(true); setSelected(order); setSelectedId(order.id); setQty(''); setPlannedStart(''); setPlannedEnd(''); setActionError(null)
  }
  const changeStatus = async (po: ProductionOrder, status: ProductionOrderStatus) => {
    if (!canWrite || acting || detailLoading) return
    setActing(true); setActionError(null)
    try {
      setSelected(await productionOrderApi.changeStatus(po.id, status))
      refresh()
    } catch (e) { setActionError(e instanceof Error ? e.message : '상태 변경 실패') }
    finally { setActing(false) }
  }
  const createWo = async (po: ProductionOrder, remaining = false) => {
    if (!canWrite || acting || detailLoading || po.remainingQty <= 0) return
    if (!remaining && (!/^\d+(\.\d{1,3})?$/.test(qty) || Number(qty) <= 0 || Number(qty) > po.remainingQty)) {
      setActionError('양수이며 잔량 이하인 수량을 입력하세요. (최대 소수 3자리)'); return
    }
    if (plannedStart && plannedEnd && new Date(plannedEnd) <= new Date(plannedStart)) {
      setActionError('계획 종료는 시작 이후여야 합니다.'); return
    }
    setActing(true); setActionError(null)
    try {
      setSelected(await productionOrderApi.createWorkOrder(po.id, {
        qty: remaining ? undefined : Number(qty),
        plannedStart: plannedStart ? new Date(plannedStart).toISOString() : undefined,
        plannedEnd: plannedEnd ? new Date(plannedEnd).toISOString() : undefined,
      }))
      setQty(''); refresh()
    } catch (e) { setActionError(e instanceof Error ? e.message : '작업지시 생성 실패') }
    finally { setActing(false) }
  }
  const filtered = orders
  const statusCount = (s: ProductionOrderStatus) =>
    summary?.byStatus.find(b => b.status === s)?.count ?? 0

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-indigo-600" />
            <h1 className="text-[15px] font-bold text-gray-900">{analysisOnly ? '수주 대비 납기 분석' : '생산오더 관리 (ERP 수주)'}</h1>
            <span className="text-[11px] text-gray-400 hidden md:block">오더 ↔ 작업지시 연결</span>
            {DESIGN_DEMO_MODE && <span className="text-[11px] text-indigo-700">데모 데이터 · 조회 전용</span>}
          </div>
          <div className="flex items-center gap-2">
            <button disabled title="실제 ERP 연계 설정이 필요합니다. 운영 화면에서 임의 샘플 수주를 생성하지 않습니다."
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 rounded text-white disabled:opacity-50">
              <Zap className="w-3 h-3" /> ERP 동기화 (연계 설정 필요)
            </button>
            <button onClick={refresh} disabled={acting}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600">
              <RefreshCw className="w-3 h-3" /> 새로고침
            </button>
          </div>
        </div>
      </div>

      {/* KPI 카드 */}
      {summaryError && <p role="alert" className="px-4 py-2 text-xs text-red-700">수주 요약 조회 실패 · 새로고침 후 다시 확인하세요.</p>}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
          <Kpi label="전체 오더" value={summary.total} unit="건" border="border-gray-200" valueColor="text-gray-900" />
          <Kpi label="납기 지연" value={summary.overdue} unit="건"
            border={summary.overdue > 0 ? 'border-red-300' : 'border-gray-200'}
            valueColor={summary.overdue > 0 ? 'text-red-600' : 'text-gray-900'} />
          <Kpi label="진행 중" value={statusCount('IN_PROGRESS')} unit="건" border="border-amber-200" valueColor="text-amber-700" />
          <Kpi label="완료" value={statusCount('COMPLETED')} unit="건" border="border-green-200" valueColor="text-green-700" />
        </div>
      )}

      {/* 필터 */}
      <div className="px-4 py-1 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex gap-1 flex-wrap">
          {(['ALL', 'RECEIVED', 'PLANNED', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const).map(s => (
            <button key={s} onClick={() => { setStatusFilter(s); resetPage() }}
              className={`px-2.5 py-1 text-[11px] rounded border transition-colors ${
                statusFilter === s
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>
              {s === 'ALL' ? '전체' : STATUS_MAP[s].label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-[11px]">납기 시작일 <input type="date" aria-label="납기 시작일" value={dueFrom} onChange={e => {setDueFrom(e.target.value);resetPage()}} className="border rounded p-1" /></label>
          <label className="text-[11px]">납기 종료일 <input type="date" aria-label="납기 종료일" value={dueTo} onChange={e => {setDueTo(e.target.value);resetPage()}} className="border rounded p-1" /></label>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={e => {setSearch(e.target.value);resetPage()}} placeholder="오더/품목/고객 검색"
            className="pl-8 pr-3 py-1.5 text-[12px] border border-gray-200 rounded-md w-48 focus:outline-none focus:ring-1 focus:ring-indigo-400" />
        </div></div>
      </div>

      {error && (
        <div className="mx-4 mt-2 px-3 py-2 bg-red-50 border border-red-200 rounded text-[12px] text-red-700 shrink-0">{error}</div>
      )}

      {!selected && actionError && <p role="alert" className="px-4 text-xs text-red-700">{actionError}</p>}
      {/* 본문: 목록 + 상세 */}
      <div className="flex-1 overflow-auto p-4 flex flex-col md:flex-row gap-4">
        {/* 목록 */}
        <div className="min-h-48 flex-1 bg-white rounded-lg border border-gray-200 overflow-auto">
          {loading ? (
            <div className="text-center text-[13px] text-gray-400 py-12">불러오는 중…</div>
          ) : filtered.length === 0 ? (
            <div className="text-center text-[13px] text-gray-400 py-12">
              {q || statusFilter !== 'ALL' ? '조건에 맞는 생산오더가 없습니다.' : '조회 가능한 생산오더가 없습니다.'}
            </div>
          ) : (
            <table className="w-full text-[12px]">
              <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2">ERP 오더번호</th>
                  <th className="text-left px-3 py-2">품목</th>
                  <th className="text-left px-3 py-2 hidden md:table-cell">고객</th>
                  <th className="text-right px-3 py-2">계획수량</th>
                  <th className="text-left px-3 py-2">진척</th>
                  <th className="text-left px-3 py-2">납기</th>
                  <th className="text-center px-3 py-2">상태</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(o => {
                  const st = STATUS_MAP[o.status]
                  return (
                    <tr key={o.id} onClick={() => select(o)}
                      className={`border-b border-gray-100 cursor-pointer ${
                        selected?.id === o.id ? 'bg-indigo-50/60' : o.isOverdue ? 'bg-red-50/50 hover:bg-red-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-3 py-2 font-medium text-gray-900">{o.erpOrderNo}</td>
                      <td className="px-3 py-2 text-gray-600">{o.itemCode}</td>
                      <td className="px-3 py-2 hidden md:table-cell text-gray-500">{o.customer ?? '-'}</td>
                      <td className="px-3 py-2 text-right">{o.planQty.toLocaleString()}</td>
                      <td className="px-3 py-2 w-28">
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 h-1.5 bg-gray-100 rounded overflow-hidden">
                            <div className={`h-full ${o.progressRate >= 100 ? 'bg-green-500' : 'bg-indigo-500'}`}
                              style={{ width: `${Math.min(o.progressRate, 100)}%` }} />
                          </div>
                          <span className="text-[10px] text-gray-500 w-9 text-right">{o.progressRate}%</span>
                        </div>
                      </td>
                      <td className={`px-3 py-2 ${o.isOverdue ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>
                        {o.dueDate.slice(0,10)}
                        {o.isOverdue && <AlertTriangle className="w-3 h-3 inline ml-1" />}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[11px] ${st.color}`}>{st.label}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <LogisticsPager total={total} page={page} limit={limit} busy={loading} onPage={p => {setPage(p);setLoading(true)}} />
        </div>

        {/* 상세 패널 */}
        {selected && (
          <div className="w-full md:w-80 shrink-0 bg-white rounded-lg border border-gray-200 p-4 overflow-auto">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[13px] font-bold text-gray-900">{selected.erpOrderNo}</h2>
              <span className={`px-2 py-0.5 rounded border text-[11px] ${STATUS_MAP[selected.status].color}`}>
                {STATUS_MAP[selected.status].label}
              </span>
            </div>

            <dl className="space-y-1.5 text-[12px]">
              <Row k="품목" v={`${selected.itemCode} ${selected.itemName}`} />
              <Row k="계획수량" v={`${selected.planQty.toLocaleString()} ${selected.unit}`} />
              <Row k="배분수량" v={`${selected.allocatedQty.toLocaleString()} ${selected.unit}`} />
              <Row k="미배분 잔량" v={`${selected.remainingQty.toLocaleString()} ${selected.unit}`} />
              <Row k="완료수량" v={`${selected.completedQty.toLocaleString()} (${selected.progressRate}%)`} />
              <Row k="납기" v={selected.dueDate.slice(0,10)} />
              <Row k="우선순위" v={selected.priorityCode} />
              <Row k="고객" v={selected.customer ?? '-'} />
              <Row k="동기화" v={new Date(selected.syncedAt).toLocaleString('ko-KR')} />
            </dl>

            {/* 연결 WO */}
            <h3 className="mt-4 mb-2 text-[12px] font-semibold text-gray-700 flex items-center gap-1">
              <Factory className="w-3.5 h-3.5" /> 작업지시 ({selected.workOrders.length})
            </h3>
            {selected.workOrders.length === 0 ? (
              <p className="text-[11px] text-gray-400">연결된 WO 없음</p>
            ) : (
              <ul className="space-y-1">
                {selected.workOrders.map(w => (
                  <li key={w.id} className="flex items-center justify-between text-[11px] px-2 py-1.5 bg-gray-50 rounded">
                    <span className="font-medium text-gray-800">{w.woNumber}</span>
                    <span className="text-gray-500">{w.completedQty}/{w.plannedQty} · {w.status}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* 액션 */}
            {actionError && <div role="alert" className="mt-2 text-red-700 text-xs">{actionError}</div>}
            <div className="mt-4 space-y-2">
              {!canWrite && <p className="text-xs text-gray-500">조회 전용</p>}
              {!['COMPLETED', 'CANCELLED'].includes(selected.status) && (
                <div className="space-y-2">
                <label className="block text-xs">작업지시 수량 <input type="number" aria-label="작업지시 수량" min="0.001" step="0.001" max={selected.remainingQty} value={qty} onChange={e => setQty(e.target.value)} disabled={!canWrite || acting || selected.remainingQty <= 0} className="w-full border rounded p-1" /></label>
                <label className="block text-xs">계획 시작 (선택) <input type="datetime-local" value={plannedStart} onChange={e => setPlannedStart(e.target.value)} disabled={!canWrite || acting} className="w-full border rounded p-1" /></label>
                <label className="block text-xs">계획 종료 (선택) <input type="datetime-local" value={plannedEnd} onChange={e => setPlannedEnd(e.target.value)} disabled={!canWrite || acting} className="w-full border rounded p-1" /></label>
                <button onClick={() => createWo(selected)} disabled={!canWrite || acting || detailLoading || !qty || selected.remainingQty <= 0} className="w-full border rounded p-2 text-xs disabled:opacity-50">작업지시 생성</button>
                <button onClick={() => createWo(selected, true)} disabled={!canWrite || acting || detailLoading || selected.remainingQty <= 0}
                  className="w-full flex items-center justify-center gap-1 text-[12px] px-3 py-2 bg-indigo-600 hover:bg-indigo-700 rounded text-white disabled:opacity-50">
                  <ChevronRight className="w-3.5 h-3.5" /> 잔량으로 작업지시 생성
                </button>
                </div>
              )}
              <div className="flex gap-2">
                {NEXT_STATUS[selected.status].map(s => (
                  <button key={s} onClick={() => changeStatus(selected, s)} disabled={!canWrite || acting || detailLoading || (s === 'CANCELLED' && selected.workOrders.some(w => w.status !== 'CANCELLED')) || (s === 'COMPLETED' && (selected.remainingQty > 0 || !selected.workOrders.some(w => w.status === 'COMPLETED') || selected.workOrders.some(w => !['CANCELLED','COMPLETED'].includes(w.status))))}
                    className={`flex-1 text-[12px] px-2 py-1.5 rounded border disabled:opacity-50 ${
                      s === 'CANCELLED'
                        ? 'border-red-200 text-red-600 hover:bg-red-50'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
                    {STATUS_MAP[s].label}로 전이
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Kpi({ label, value, unit, border, valueColor }: {
  label: string; value: number; unit: string; border: string; valueColor: string
}) {
  return (
    <div className={`bg-white rounded-lg border ${border} p-3`}>
      <span className="text-[11px] text-gray-500">{label}</span>
      <div className={`mt-1 text-xl font-bold ${valueColor}`}>
        {value.toLocaleString()} <span className="text-[11px] font-normal text-gray-400">{unit}</span>
      </div>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-gray-500 shrink-0">{k}</dt>
      <dd className="text-gray-900 text-right">{v}</dd>
    </div>
  )
}
