// ─────────────────────────────────────────────────────────────
// ProductionOrderScreen – 생산오더(ERP 수주) 관리 (Phase B)
// scm-ord-001 수주 현황 조회 / scm-ord-002 수주 대비 납기 분석
// 오더 목록 + WO 진척 + 상태머신 전이 + ERP 동기화 시뮬레이션
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  productionOrderApi, integrationApi, DESIGN_DEMO_MODE,
  type ProductionOrder, type ProductionOrderStatus, type PoSummary, type ErpSyncResult,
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

export default function ProductionOrderScreen() {
  const [orders, setOrders] = useState<ProductionOrder[]>([])
  const [summary, setSummary] = useState<PoSummary | null>(null)
  const [selected, setSelected] = useState<ProductionOrder | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProductionOrderStatus | 'ALL'>('ALL')
  const [syncResult, setSyncResult] = useState<ErpSyncResult | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [acting, setActing] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [sum, list] = await Promise.all([
        productionOrderApi.summary(),
        productionOrderApi.list({ limit: 200 }),
      ])
      setSummary(sum)
      setOrders(list.data ?? [])
    } catch {
      setError('수주 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  // ERP 동기화 시뮬레이션 — 현재 품목으로 신규 오더 1건 페이로드 생성
  const simulateSync = async () => {
    if (orders.length === 0 && !confirm('오더가 없습니다. 샘플 오더로 시뮬레이션할까요?')) return
    setSyncing(true); setSyncResult(null); setError(null)
    try {
      const now = new Date()
      const stamp = now.toISOString().slice(0, 10).replace(/-/g, '')
      const seq = String(Math.floor(Math.random() * 900) + 100)
      const base = orders[0]
      const result = await integrationApi.syncErpOrders({
        requestId: `ERP-SYNC-${stamp}-${seq}`,
        orders: [{
          erpOrderNo: `SO-${stamp}-${seq}`,
          productCode: base?.itemCode ?? 'FG-CX500',
          planQty: 500,
          dueDate: new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10),
          priorityCode: 'HIGH',
          customer: 'ERP-DEMO',
        }],
      })
      setSyncResult(result)
      await loadAll()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSyncing(false)
    }
  }

  const changeStatus = async (po: ProductionOrder, status: ProductionOrderStatus) => {
    setActing(true); setError(null)
    try {
      const updated = await productionOrderApi.changeStatus(po.id, status)
      setSelected(updated)
      await loadAll()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setActing(false)
    }
  }

  const createWo = async (po: ProductionOrder) => {
    setActing(true); setError(null)
    try {
      const updated = await productionOrderApi.createWorkOrder(po.id)
      setSelected(updated)
      await loadAll()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setActing(false)
    }
  }

  const q = search.trim().toLowerCase()
  const filtered = orders.filter(o => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false
    if (q && !o.erpOrderNo.toLowerCase().includes(q) && !o.itemCode.toLowerCase().includes(q) &&
        !o.itemName.toLowerCase().includes(q) && !(o.customer ?? '').toLowerCase().includes(q)) return false
    return true
  })

  const statusCount = (s: ProductionOrderStatus) =>
    summary?.byStatus.find(b => b.status === s)?.count ?? 0

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-indigo-600" />
            <h1 className="text-[15px] font-bold text-gray-900">생산오더 관리 (ERP 수주)</h1>
            <span className="text-[11px] text-gray-400 hidden md:block">오더 ↔ 작업지시 연결</span>
            {DESIGN_DEMO_MODE && <span className="text-[11px] text-indigo-700">데모 데이터 · 조회 전용</span>}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={simulateSync} disabled={DESIGN_DEMO_MODE || syncing}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 rounded text-white disabled:opacity-50">
              <Zap className="w-3 h-3" /> {syncing ? '동기화 중…' : 'ERP 동기화 시뮬레이션'}
            </button>
            <button onClick={loadAll}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600">
              <RefreshCw className="w-3 h-3" /> 새로고침
            </button>
          </div>
        </div>
      </div>

      {/* KPI 카드 */}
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

      {/* 동기화 결과 */}
      {syncResult && (
        <div className="mx-4 mb-1 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded text-[12px] text-indigo-800 shrink-0">
          ERP 동기화 [{syncResult.requestId}] — 수신 {syncResult.received} / 생성 {syncResult.created} / 갱신 {syncResult.updated}
          {syncResult.skipped.length > 0 && ` / 스킵 ${syncResult.skipped.length} (${syncResult.skipped[0].reason})`}
        </div>
      )}

      {/* 필터 */}
      <div className="px-4 py-1 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex gap-1 flex-wrap">
          {(['ALL', 'RECEIVED', 'PLANNED', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const).map(s => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={`px-2.5 py-1 text-[11px] rounded border transition-colors ${
                statusFilter === s
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>
              {s === 'ALL' ? '전체' : STATUS_MAP[s].label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="오더/품목/고객 검색"
            className="pl-8 pr-3 py-1.5 text-[12px] border border-gray-200 rounded-md w-48 focus:outline-none focus:ring-1 focus:ring-indigo-400" />
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-2 px-3 py-2 bg-red-50 border border-red-200 rounded text-[12px] text-red-700 shrink-0">{error}</div>
      )}

      {/* 본문: 목록 + 상세 */}
      <div className="flex-1 overflow-hidden p-4 flex gap-4">
        {/* 목록 */}
        <div className="flex-1 bg-white rounded-lg border border-gray-200 overflow-auto">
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
                    <tr key={o.id} onClick={() => setSelected(o)}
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
                        {new Date(o.dueDate).toLocaleDateString('ko-KR', { month: '2-digit', day: '2-digit' })}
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
        </div>

        {/* 상세 패널 */}
        {selected && (
          <div className="w-80 shrink-0 bg-white rounded-lg border border-gray-200 p-4 overflow-auto hidden md:block">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[13px] font-bold text-gray-900">{selected.erpOrderNo}</h2>
              <span className={`px-2 py-0.5 rounded border text-[11px] ${STATUS_MAP[selected.status].color}`}>
                {STATUS_MAP[selected.status].label}
              </span>
            </div>

            <dl className="space-y-1.5 text-[12px]">
              <Row k="품목" v={`${selected.itemCode} ${selected.itemName}`} />
              <Row k="계획수량" v={`${selected.planQty.toLocaleString()} ${selected.unit}`} />
              <Row k="완료수량" v={`${selected.completedQty.toLocaleString()} (${selected.progressRate}%)`} />
              <Row k="납기" v={new Date(selected.dueDate).toLocaleDateString('ko-KR')} />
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
            <div className="mt-4 space-y-2">
              {!['COMPLETED', 'CANCELLED'].includes(selected.status) && (
                <button onClick={() => createWo(selected)} disabled={DESIGN_DEMO_MODE || acting}
                  className="w-full flex items-center justify-center gap-1 text-[12px] px-3 py-2 bg-indigo-600 hover:bg-indigo-700 rounded text-white disabled:opacity-50">
                  <ChevronRight className="w-3.5 h-3.5" /> 잔량으로 작업지시 생성
                </button>
              )}
              <div className="flex gap-2">
                {NEXT_STATUS[selected.status].map(s => (
                  <button key={s} onClick={() => changeStatus(selected, s)} disabled={DESIGN_DEMO_MODE || acting}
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
