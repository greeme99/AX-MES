// ─────────────────────────────────────────────────────────────
// ShipmentScreen – 출하 계획/실적 통합 화면
// log-030 출하계획 조회 / log-031 계획대비진행 / log-040 실적 조회
// log-041 모델별 실적 / log-045 당일출하 모수현황
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  shipmentApi, Shipment, ShipmentStatus, ShipmentSummary, ShipmentByItem,
} from '@/lib/api-client'
import {
  Truck, RefreshCw, CheckCircle2, Clock, AlertTriangle, Package,
  TrendingUp, Search, Filter,
} from 'lucide-react'

type TabId = 'today' | 'plan' | 'result' | 'byItem'

const TABS: { id: TabId; label: string }[] = [
  { id: 'today',  label: '당일 모수현황' },
  { id: 'plan',   label: '계획 조회' },
  { id: 'result', label: '실적 조회' },
  { id: 'byItem', label: '모델별 실적' },
]

const STATUS_MAP: Record<ShipmentStatus, { label: string; color: string }> = {
  PLANNED:     { label: '계획',   color: 'text-gray-600   bg-gray-50   border-gray-200' },
  IN_PROGRESS: { label: '진행중', color: 'text-blue-700   bg-blue-50   border-blue-200' },
  PARTIAL:     { label: '부분',   color: 'text-amber-700  bg-amber-50  border-amber-200' },
  COMPLETED:   { label: '완료',   color: 'text-green-700  bg-green-50  border-green-200' },
  CANCELLED:   { label: '취소',   color: 'text-red-600    bg-red-50    border-red-200' },
}

function progressColor(rate: number): string {
  if (rate >= 95) return 'bg-green-500'
  if (rate >= 70) return 'bg-amber-400'
  return 'bg-red-400'
}

export default function ShipmentScreen({ initialTab = "today" }: { initialTab?: TabId }) {
  const [tab, setTab]         = useState<TabId>(initialTab)
  const [summary, setSummary] = useState<ShipmentSummary | null>(null)
  const [rows, setRows]       = useState<Shipment[]>([])
  const [byItem, setByItem]   = useState<ShipmentByItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const [search, setSearch]   = useState('')
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | 'ALL'>('ALL')

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [sumData, listData, byItemData] = await Promise.all([
        shipmentApi.summary(),
        shipmentApi.list({ limit: 200 }),
        shipmentApi.byItem(),
      ])
      setSummary(sumData)
      setRows(listData.data ?? [])
      setByItem(byItemData)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  const filtered = rows.filter(r => {
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
    if (search && !r.shipmentId.toLowerCase().includes(search.toLowerCase()) &&
        !r.customer.toLowerCase().includes(search.toLowerCase()) &&
        !r.item.itemCode.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  // 탭별 추가 필터
  const planRows   = filtered.filter(r => ['PLANNED','IN_PROGRESS','PARTIAL'].includes(r.status))
  const resultRows = filtered.filter(r => ['COMPLETED','PARTIAL'].includes(r.status))

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-600" />
            <h1 className="text-[15px] font-bold text-gray-900">출하 관리</h1>
            <span className="text-[11px] text-gray-400 hidden md:block">계획·실적·당일 모수</span>
          </div>
          <button onClick={loadAll} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded text-gray-600">
            <RefreshCw className="w-3 h-3" /> 새로고침
          </button>
        </div>
      </div>

      {/* KPI 카드 */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 shrink-0">
          {[
            { label: '전체 출하건',  value: summary.total,           unit: '건', icon: <Package className="w-4 h-4 text-gray-400" />,  border: 'border-gray-200' },
            { label: '완료',         value: summary.completed,        unit: '건', icon: <CheckCircle2 className="w-4 h-4 text-green-500" />, border: 'border-green-200' },
            { label: '진행/부분',    value: summary.inProgress + summary.partial, unit: '건', icon: <Clock className="w-4 h-4 text-amber-500" />, border: 'border-amber-200' },
            { label: '당일 달성률',  value: summary.planAchieveRate, unit: '%',  icon: <TrendingUp className="w-4 h-4 text-blue-500" />, border: 'border-blue-200',
              valueColor: summary.planAchieveRate >= 90 ? 'text-green-600' : summary.planAchieveRate >= 70 ? 'text-amber-600' : 'text-red-600' },
          ].map(k => (
            <div key={k.label} className={`bg-white rounded-lg border ${k.border} p-3 flex items-center gap-3`}>
              <div className="shrink-0">{k.icon}</div>
              <div>
                <div className="text-[11px] text-gray-500">{k.label}</div>
                <div className={`text-[18px] font-bold ${(k as any).valueColor ?? 'text-gray-900'}`}>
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
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 border-b-2 font-medium transition-colors ${
                tab === t.id
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 검색/필터 (plan·result 탭만) */}
      {(tab === 'plan' || tab === 'result') && (
        <div className="px-4 py-2 flex items-center gap-3 flex-wrap shrink-0 bg-white border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              type="text"
              placeholder="출하번호·고객사·품목코드"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8 text-[12px] border border-gray-200 rounded px-3 py-1.5 bg-white w-52"
            />
          </div>
          <div className="flex items-center gap-1 text-[12px]">
            <Filter className="w-3.5 h-3.5 text-gray-400" />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as ShipmentStatus | 'ALL')}
              className="border border-gray-200 rounded px-2 py-1.5 bg-white text-gray-700"
            >
              <option value="ALL">전체</option>
              {(Object.keys(STATUS_MAP) as ShipmentStatus[]).map(s => (
                <option key={s} value={s}>{STATUS_MAP[s].label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* 본문 */}
      <div className="flex-1 overflow-auto px-4 py-3 min-h-0">
        {error && <div className="text-[12px] text-red-500 bg-red-50 border border-red-200 rounded p-3 mb-3">{error}</div>}
        {loading ? (
          <div className="flex items-center justify-center h-32 text-[13px] text-gray-400 gap-2">
            <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            로딩 중…
          </div>
        ) : (
          <>
            {tab === 'today'  && summary && <TodayView summary={summary} rows={rows} />}
            {tab === 'plan'   && <ShipmentTable rows={planRows} title="출하 계획 현황" />}
            {tab === 'result' && <ShipmentTable rows={resultRows} title="출하 실적 조회" />}
            {tab === 'byItem' && <ByItemView items={byItem} />}
          </>
        )}
      </div>
    </div>
  )
}

// ── 당일 모수현황 ──────────────────────────────────────────────
function TodayView({ summary, rows }: { summary: ShipmentSummary; rows: Shipment[] }) {
  const today = new Date().toISOString().slice(0, 10)
  const todayRows = rows.filter(r => r.shipDate?.slice(0, 10) === today)
  const totalPlanned = todayRows.reduce((s, r) => s + Number(r.plannedQty), 0)
  const totalShipped = todayRows.reduce((s, r) => s + Number(r.shippedQty), 0)
  const rate = totalPlanned > 0 ? Math.round((totalShipped / totalPlanned) * 1000) / 10 : 0

  return (
    <div className="space-y-4">
      {/* 당일 출하 달성률 바 */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[13px] font-bold text-gray-800">오늘 출하 달성률</span>
          <span className={`text-[20px] font-bold ${rate >= 90 ? 'text-green-600' : rate >= 70 ? 'text-amber-600' : 'text-red-600'}`}>{rate}%</span>
        </div>
        <div className="h-3 bg-gray-100 rounded-full overflow-hidden mb-1.5">
          <div className={`h-full rounded-full transition-all ${progressColor(rate)}`} style={{ width: `${Math.min(100, rate)}%` }} />
        </div>
        <div className="flex justify-between text-[11px] text-gray-500">
          <span>출하: {totalShipped.toLocaleString()} EA</span>
          <span>계획: {totalPlanned.toLocaleString()} EA</span>
        </div>
      </div>

      {/* 전체 현황 도넛 요약 */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {[
          { label: '계획',   value: summary.planned,    color: 'border-gray-200  text-gray-600'  },
          { label: '진행중', value: summary.inProgress, color: 'border-blue-200  text-blue-700'  },
          { label: '부분완료',value: summary.partial,   color: 'border-amber-200 text-amber-700' },
          { label: '완료',   value: summary.completed,  color: 'border-green-200 text-green-700' },
          { label: '취소',   value: summary.cancelled,  color: 'border-red-200   text-red-600'   },
        ].map(k => (
          <div key={k.label} className={`bg-white rounded-lg border ${k.color.split(' ')[0]} p-3 text-center`}>
            <div className={`text-[20px] font-bold ${k.color.split(' ')[1]}`}>{k.value}</div>
            <div className="text-[11px] text-gray-500">{k.label}</div>
          </div>
        ))}
      </div>

      {/* 오늘 출하 목록 */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50">
          오늘 출하 예정 ({todayRows.length}건)
        </div>
        {todayRows.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-gray-400">오늘 출하 예정 없음</div>
        ) : (
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left px-3 py-2 font-medium text-gray-600">출하번호</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">고객사</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600">품목</th>
                <th className="text-right px-3 py-2 font-medium text-gray-600">계획/출하</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600">달성률</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600">상태</th>
              </tr>
            </thead>
            <tbody>
              {todayRows.map(r => {
                const pct = r.progressRate ?? (Number(r.plannedQty) > 0 ? Math.round((Number(r.shippedQty)/Number(r.plannedQty))*1000)/10 : 0)
                const cfg = STATUS_MAP[r.status]
                return (
                  <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono text-blue-700">{r.shipmentId}</td>
                    <td className="px-3 py-2 text-gray-600 hidden md:table-cell">{r.customer}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.item.itemCode}</div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span className="text-green-600 font-medium">{Number(r.shippedQty).toLocaleString()}</span>
                      <span className="text-gray-400"> / {Number(r.plannedQty).toLocaleString()}</span>
                    </td>
                    <td className="px-3 py-2 w-28">
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${progressColor(pct)}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <span className="text-[11px] font-medium">{pct.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${cfg.color}`}>{cfg.label}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

// ── 출하 테이블 (계획/실적 공통) ─────────────────────────────
function ShipmentTable({ rows, title }: { rows: Shipment[]; title: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50">
        {title} ({rows.length}건)
      </div>
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            <th className="text-left px-3 py-2 font-medium text-gray-600">출하번호</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">출하일</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">고객사</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">품목</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">계획 수량</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">출하 수량</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">달성률</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">상태</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">지연사유</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={9} className="text-center py-10 text-gray-400">데이터 없음</td></tr>
          ) : rows.map(r => {
            const pct = r.progressRate ?? (Number(r.plannedQty) > 0 ? Math.round((Number(r.shippedQty)/Number(r.plannedQty))*1000)/10 : 0)
            const cfg = STATUS_MAP[r.status]
            return (
              <tr key={r.id} className={`border-b border-gray-100 hover:bg-gray-50 ${r.delayReason ? 'bg-amber-50' : ''}`}>
                <td className="px-3 py-2 font-mono text-blue-700">{r.shipmentId}</td>
                <td className="px-3 py-2 text-gray-500 hidden md:table-cell">{r.shipDate?.slice(0,10)}</td>
                <td className="px-3 py-2 font-medium text-gray-800">{r.customer}</td>
                <td className="px-3 py-2 hidden md:table-cell">
                  <div className="font-medium">{r.item.itemCode}</div>
                  <div className="text-[11px] text-gray-400">{r.item.name}</div>
                </td>
                <td className="px-3 py-2 text-right">{Number(r.plannedQty).toLocaleString()}</td>
                <td className="px-3 py-2 text-right font-medium text-green-600">{Number(r.shippedQty).toLocaleString()}</td>
                <td className="px-3 py-2 w-28">
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${progressColor(pct)}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <span className="text-[11px] font-medium">{pct.toFixed(1)}%</span>
                  </div>
                </td>
                <td className="px-3 py-2">
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${cfg.color}`}>{cfg.label}</span>
                </td>
                <td className="px-3 py-2 hidden md:table-cell">
                  {r.delayReason && <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">{r.delayReason}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── 모델별 출하 실적 ──────────────────────────────────────────
function ByItemView({ items }: { items: ShipmentByItem[] }) {
  const maxShipped = Math.max(...items.map(i => i.shippedQty), 1)

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 text-[12px] font-medium text-gray-700 bg-gray-50">
        모델별 출하 실적 ({items.length}종)
      </div>
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            <th className="text-left px-3 py-2 font-medium text-gray-600 w-8">#</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">품목코드</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600 hidden md:table-cell">품목명</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">계획 수량</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600">출하 수량</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">달성률</th>
            <th className="text-left px-3 py-2 font-medium text-gray-600">출하 분포</th>
            <th className="text-right px-3 py-2 font-medium text-gray-600 hidden md:table-cell">건수</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr><td colSpan={8} className="text-center py-10 text-gray-400">데이터 없음</td></tr>
          ) : items.map((r, i) => (
            <tr key={r.itemCode} className="border-b border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 text-gray-400">{i+1}</td>
              <td className="px-3 py-2 font-mono font-medium text-blue-700">{r.itemCode}</td>
              <td className="px-3 py-2 text-gray-700 hidden md:table-cell">{r.itemName}</td>
              <td className="px-3 py-2 text-right">{r.plannedQty.toLocaleString()}</td>
              <td className="px-3 py-2 text-right font-bold text-gray-900">{r.shippedQty.toLocaleString()}</td>
              <td className="px-3 py-2 w-28">
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${progressColor(r.achieveRate)}`} style={{ width: `${Math.min(100, r.achieveRate)}%` }} />
                  </div>
                  <span className={`text-[11px] font-medium ${r.achieveRate >= 90 ? 'text-green-600' : r.achieveRate >= 70 ? 'text-amber-600' : 'text-red-600'}`}>
                    {r.achieveRate.toFixed(1)}%
                  </span>
                </div>
              </td>
              <td className="px-3 py-2 w-24">
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${(r.shippedQty / maxShipped) * 100}%` }} />
                </div>
              </td>
              <td className="px-3 py-2 text-right text-gray-500 hidden md:table-cell">{r.count}건</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
