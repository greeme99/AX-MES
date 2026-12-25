// ─────────────────────────────────────────────────────────────
// InventoryScreen – 재고/WIP 관리 (Phase A, 명세서 v2 FE-06)
// log-060 재고 현황 / WIP 현황판 / 입출고 이력 + 입출고 등록 모달
// ─────────────────────────────────────────────────────────────
'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

import { useEffect, useState, useCallback, useRef } from 'react'
import {
  inventoryApi, itemApi,
  InventoryStock, WipRow, StockMovementRow, InventorySummary,
  MovementType, Item,
} from '@/lib/api-client'
import {
  Package, RefreshCw, AlertTriangle, Search, Plus, ArrowLeftRight, Layers,
} from 'lucide-react'

type TabId = 'stocks' | 'wip' | 'movements'

const TABS: { id: TabId; label: string }[] = [
  { id: 'stocks',    label: '재고 현황' },
  { id: 'wip',       label: 'WIP 현황판' },
  { id: 'movements', label: '입출고 이력' },
]

const MOVE_TYPE_MAP: Record<MovementType, { label: string; color: string }> = {
  RECEIPT:  { label: '입고', color: 'text-green-700 bg-green-50 border-green-200' },
  ISSUE:    { label: '출고', color: 'text-blue-700  bg-blue-50  border-blue-200'  },
  TRANSFER: { label: '이동', color: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  ADJUST:   { label: '조정', color: 'text-amber-700 bg-amber-50 border-amber-200' },
}

export default function InventoryScreen() {
  const { can } = useAuth()
  const canManage = !DESIGN_DEMO_MODE && can('*')
  const [tab, setTab] = useState<TabId>('stocks')
  const [summary, setSummary] = useState<InventorySummary | null>(null)
  const [stocks, setStocks] = useState<InventoryStock[]>([])
  const [wips, setWips] = useState<WipRow[]>([])
  const [movements, setMovements] = useState<StockMovementRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [shortageOnly, setShortageOnly] = useState(false)
  const [showModal, setShowModal] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [sum, stockRows, wipRows, moveRows] = await Promise.all([
        inventoryApi.summary(),
        inventoryApi.stocks(),
        inventoryApi.wip(),
        inventoryApi.movements({ limit: 150 }),
      ])
      setSummary(sum)
      setStocks(stockRows)
      setWips(wipRows)
      setMovements(moveRows)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  const q = search.toLowerCase()
  const filteredStocks = stocks.filter(s => {
    if (shortageOnly && !s.isShortage) return false
    if (q && !s.itemCode.toLowerCase().includes(q) && !s.itemName.toLowerCase().includes(q) &&
        !s.locationCode.toLowerCase().includes(q)) return false
    return true
  })
  const filteredWips = wips.filter(w =>
    !q || w.woNumber.toLowerCase().includes(q) || w.itemCode.toLowerCase().includes(q) ||
    w.itemName.toLowerCase().includes(q) || w.processCode.toLowerCase().includes(q))
  const filteredMoves = movements.filter(m =>
    !q || m.itemCode.toLowerCase().includes(q) || m.itemName.toLowerCase().includes(q) ||
    (m.referenceNo ?? '').toLowerCase().includes(q))

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* 헤더 */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-indigo-600" />
            <h1 className="text-[15px] font-bold text-gray-900">재고/WIP 관리</h1>
            <span className="text-[11px] text-gray-400 hidden md:block">재고·재공품·입출고</span>
          </div>
          <div className="flex items-center gap-2">
            <button disabled={!canManage} onClick={() => { if (canManage) setShowModal(true) }}
              className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 rounded text-white">
              <Plus className="w-3 h-3" /> 입출고 등록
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
          <KpiCard label="재고 레코드" value={summary.totalStockItems} unit="건"
            icon={<Package className="w-4 h-4 text-gray-400" />} border="border-gray-200" valueColor="text-gray-900" />
          <KpiCard label="부족 품목" value={summary.shortageCount} unit="건"
            icon={<AlertTriangle className="w-4 h-4 text-red-500" />} border={summary.shortageCount > 0 ? 'border-red-300' : 'border-gray-200'}
            valueColor={summary.shortageCount > 0 ? 'text-red-600' : 'text-gray-900'} />
          <KpiCard label="WIP 총량" value={summary.totalWipQty} unit="EA"
            icon={<Layers className="w-4 h-4 text-blue-500" />} border="border-blue-200" valueColor="text-blue-700" />
          <KpiCard label="당일 입출고" value={summary.todayMovements} unit="건"
            icon={<ArrowLeftRight className="w-4 h-4 text-indigo-500" />} border="border-indigo-200" valueColor="text-indigo-700" />
        </div>
      )}

      {/* 탭 + 필터 */}
      <div className="px-4 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-[12px] rounded-md transition-colors ${
                tab === t.id ? 'bg-white shadow text-gray-900 font-semibold' : 'text-gray-500 hover:text-gray-700'}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {tab === 'stocks' && (
            <label className="flex items-center gap-1.5 text-[12px] text-gray-600">
              <input type="checkbox" checked={shortageOnly} onChange={e => setShortageOnly(e.target.checked)} />
              부족만
            </label>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="품목/위치/WO 검색"
              className="pl-8 pr-3 py-1.5 text-[12px] border border-gray-200 rounded-md w-48 focus:outline-none focus:ring-1 focus:ring-indigo-400" />
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded text-[12px] text-red-700 shrink-0">
          {error}
        </div>
      )}

      {/* 본문 */}
      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="text-center text-[13px] text-gray-400 py-12">불러오는 중…</div>
        ) : tab === 'stocks' ? (
          <StockTable rows={filteredStocks} />
        ) : tab === 'wip' ? (
          <WipTable rows={filteredWips} />
        ) : (
          <MovementTable rows={filteredMoves} />
        )}
      </div>

      {showModal && canManage && (
        <MovementModal
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); loadAll() }}
        />
      )}
    </div>
  )
}

// ── KPI 카드 ─────────────────────────────────────────────────
function KpiCard({ label, value, unit, icon, border, valueColor }: {
  label: string; value: number; unit: string
  icon: React.ReactNode; border: string; valueColor: string
}) {
  return (
    <div className={`bg-white rounded-lg border ${border} p-3`}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-gray-500">{label}</span>
        {icon}
      </div>
      <div className={`mt-1 text-xl font-bold ${valueColor}`}>
        {value.toLocaleString()} <span className="text-[11px] font-normal text-gray-400">{unit}</span>
      </div>
    </div>
  )
}

// ── 재고 테이블 ───────────────────────────────────────────────
function StockTable({ rows }: { rows: InventoryStock[] }) {
  if (rows.length === 0) return <Empty msg="재고 데이터가 없습니다." />
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
          <tr>
            <th className="text-left px-3 py-2">품목코드</th>
            <th className="text-left px-3 py-2 hidden md:table-cell">품목명</th>
            <th className="text-left px-3 py-2">위치</th>
            <th className="text-left px-3 py-2 hidden md:table-cell">LOT</th>
            <th className="text-right px-3 py-2">현재고</th>
            <th className="text-right px-3 py-2 hidden md:table-cell">할당</th>
            <th className="text-right px-3 py-2">가용</th>
            <th className="text-right px-3 py-2 hidden md:table-cell">안전재고</th>
            <th className="text-center px-3 py-2">상태</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(s => (
            <tr key={s.id} className={`border-b border-gray-100 ${s.isShortage ? 'bg-red-50/60' : 'hover:bg-gray-50'}`}>
              <td className="px-3 py-2 font-medium text-gray-900">{s.itemCode}</td>
              <td className="px-3 py-2 hidden md:table-cell text-gray-600">{s.itemName}</td>
              <td className="px-3 py-2 text-gray-600">{s.locationCode}</td>
              <td className="px-3 py-2 hidden md:table-cell text-gray-400">{s.lotNo ?? '-'}</td>
              <td className="px-3 py-2 text-right font-semibold">{s.qtyOnHand.toLocaleString()}</td>
              <td className="px-3 py-2 text-right hidden md:table-cell text-gray-500">{s.qtyAllocated.toLocaleString()}</td>
              <td className="px-3 py-2 text-right">{s.qtyAvailable.toLocaleString()}</td>
              <td className="px-3 py-2 text-right hidden md:table-cell text-gray-500">{s.safetyStock ?? '-'}</td>
              <td className="px-3 py-2 text-center">
                {s.isShortage ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] text-red-600 bg-red-50 border-red-200">
                    <AlertTriangle className="w-3 h-3" /> 부족
                  </span>
                ) : (
                  <span className="inline-block px-2 py-0.5 rounded border text-[11px] text-green-700 bg-green-50 border-green-200">정상</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── WIP 테이블 ────────────────────────────────────────────────
function WipTable({ rows }: { rows: WipRow[] }) {
  if (rows.length === 0) return <Empty msg="WIP 데이터가 없습니다." />
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
          <tr>
            <th className="text-left px-3 py-2">WO번호</th>
            <th className="text-left px-3 py-2">품목</th>
            <th className="text-left px-3 py-2">공정</th>
            <th className="text-left px-3 py-2 hidden md:table-cell">라인</th>
            <th className="text-right px-3 py-2">재공수량</th>
            <th className="text-left px-3 py-2 hidden md:table-cell">WO상태</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(w => (
            <tr key={w.id} className="border-b border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 font-medium text-gray-900">{w.woNumber}</td>
              <td className="px-3 py-2 text-gray-600">{w.itemCode} <span className="text-gray-400 hidden md:inline">{w.itemName}</span></td>
              <td className="px-3 py-2 text-gray-600">{w.processCode}</td>
              <td className="px-3 py-2 hidden md:table-cell text-gray-400">{w.lineCode ?? '-'}</td>
              <td className="px-3 py-2 text-right font-semibold text-blue-700">{w.qtyWip.toLocaleString()}</td>
              <td className="px-3 py-2 hidden md:table-cell text-gray-500">{w.woStatus}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── 입출고 이력 테이블 ─────────────────────────────────────────
function MovementTable({ rows }: { rows: StockMovementRow[] }) {
  if (rows.length === 0) return <Empty msg="입출고 이력이 없습니다." />
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
          <tr>
            <th className="text-left px-3 py-2">일시</th>
            <th className="text-center px-3 py-2">유형</th>
            <th className="text-left px-3 py-2">품목</th>
            <th className="text-left px-3 py-2">위치</th>
            <th className="text-right px-3 py-2">수량</th>
            <th className="text-left px-3 py-2 hidden md:table-cell">참조</th>
            <th className="text-left px-3 py-2 hidden md:table-cell">비고</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(m => {
            const mt = MOVE_TYPE_MAP[m.movementType]
            return (
              <tr key={m.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-3 py-2 text-gray-500">{new Date(m.createdAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded border text-[11px] ${mt.color}`}>{mt.label}</span>
                </td>
                <td className="px-3 py-2 text-gray-900">{m.itemCode} <span className="text-gray-400 hidden md:inline">{m.itemName}</span></td>
                <td className="px-3 py-2 text-gray-600">{m.locationCode}</td>
                <td className="px-3 py-2 text-right font-semibold">{m.qty.toLocaleString()}</td>
                <td className="px-3 py-2 hidden md:table-cell text-gray-400">{m.referenceNo ?? '-'}</td>
                <td className="px-3 py-2 hidden md:table-cell text-gray-400">{m.note ?? '-'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Empty({ msg }: { msg: string }) {
  return <div className="text-center text-[13px] text-gray-400 py-12">{msg}</div>
}

// ── 입출고 등록 모달 ───────────────────────────────────────────
function MovementModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [items, setItems] = useState<Item[]>([])
  const [itemQuery, setItemQuery] = useState('')
  const [itemsLoading, setItemsLoading] = useState(true)
  const [itemLookupError, setItemLookupError] = useState<string | null>(null)
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)
  const [form, setForm] = useState({
    itemId: '', locationCode: '', lotNo: '', movementType: 'RECEIPT' as MovementType,
    qty: '', targetLocationCode: '', referenceNo: '', note: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const movementRequest = useRef<{ fingerprint: string; key: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      setItemsLoading(true)
      setItemLookupError(null)
      itemApi.list({ isActive: true, search: itemQuery.trim() || undefined, page: 1, limit: 100 })
        .then(res => { if (!cancelled) setItems(res.data ?? []) })
        .catch((e: unknown) => {
          if (!cancelled) setItemLookupError(e instanceof Error ? e.message : '품목 후보를 불러오지 못했습니다.')
        })
        .finally(() => { if (!cancelled) setItemsLoading(false) })
    }, 200)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [itemQuery])

  const submit = async () => {
    if (!form.itemId || !form.locationCode || !form.qty) {
      setError('품목, 위치, 수량은 필수입니다.'); return
    }
    setSaving(true); setError(null)
    try {
      const payload = {
        itemId: form.itemId,
        locationCode: form.locationCode,
        lotNo: form.lotNo || undefined,
        movementType: form.movementType,
        qty: Number(form.qty),
        targetLocationCode: form.targetLocationCode || undefined,
        referenceNo: form.referenceNo || undefined,
        note: form.note || undefined,
      }
      const fingerprint = JSON.stringify(payload)
      if (!movementRequest.current || movementRequest.current.fingerprint !== fingerprint) {
        movementRequest.current = { fingerprint, key: window.crypto.randomUUID() }
      }
      await inventoryApi.createMovement({ ...payload, idempotencyKey: movementRequest.current.key })
      onSaved()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const set = (k: string, v: string) => {
    movementRequest.current = null
    setForm(prev => ({ ...prev, [k]: v }))
  }
  const selectItem = (id: string) => {
    set('itemId', id)
    setSelectedItem(items.find(item => item.id === id) ?? null)
  }
  const movementItems = selectedItem && !items.some(item => item.id === selectedItem.id)
    ? [selectedItem, ...items]
    : items

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
        <h2 className="text-[14px] font-bold text-gray-900 mb-4">입출고 등록</h2>

        <div className="space-y-3 text-[12px]">
          <div>
            <label htmlFor="inventory-item-search" className="block text-gray-600 mb-1">품목 검색</label>
            <input
              id="inventory-item-search"
              aria-label="입출고 품목 검색"
              type="search"
              value={itemQuery}
              onChange={e => setItemQuery(e.target.value)}
              placeholder="품목코드 또는 품목명"
              className="w-full border border-gray-200 rounded px-2 py-1.5"
            />
            <p className="mt-1 text-[10px] text-gray-400">검색 결과 최대 100건입니다. 품목코드 또는 품명으로 좁혀 주세요.</p>
            <label htmlFor="inventory-item-select" className="block text-gray-600 mb-1 mt-2">품목 *</label>
            <select id="inventory-item-select" aria-label="입출고 품목 선택" value={form.itemId}
              disabled={itemsLoading} onChange={e => selectItem(e.target.value)}
              className="w-full border border-gray-200 rounded px-2 py-1.5 disabled:bg-gray-50">
              <option value="">{itemsLoading ? '품목 검색 중…' : '선택하세요'}</option>
              {movementItems.map(i => <option key={i.id} value={i.id}>{i.itemCode} — {i.name}</option>)}
            </select>
            {itemLookupError && <p role="alert" className="mt-1 text-[10px] text-red-600">{itemLookupError}</p>}
            {!itemsLoading && !itemLookupError && items.length === 0 &&
              <p className="mt-1 text-[10px] text-gray-500">검색 결과가 없습니다.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 mb-1">유형 *</label>
              <select value={form.movementType} onChange={e => set('movementType', e.target.value)}
                className="w-full border border-gray-200 rounded px-2 py-1.5">
                <option value="RECEIPT">입고</option>
                <option value="ISSUE">출고</option>
                <option value="TRANSFER">이동</option>
                <option value="ADJUST">조정</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-600 mb-1">수량 *</label>
              <input type="number" min="0" value={form.qty} onChange={e => set('qty', e.target.value)}
                className="w-full border border-gray-200 rounded px-2 py-1.5" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 mb-1">위치 *</label>
              <input value={form.locationCode} onChange={e => set('locationCode', e.target.value)}
                placeholder="WH-01" className="w-full border border-gray-200 rounded px-2 py-1.5" />
            </div>
            <div>
              <label className="block text-gray-600 mb-1">LOT</label>
              <input value={form.lotNo} onChange={e => set('lotNo', e.target.value)}
                className="w-full border border-gray-200 rounded px-2 py-1.5" />
            </div>
          </div>
          {form.movementType === 'TRANSFER' && (
            <div>
              <label className="block text-gray-600 mb-1">이동 목적지 위치 *</label>
              <input value={form.targetLocationCode} onChange={e => set('targetLocationCode', e.target.value)}
                placeholder="WH-02" className="w-full border border-gray-200 rounded px-2 py-1.5" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 mb-1">참조번호</label>
              <input value={form.referenceNo} onChange={e => set('referenceNo', e.target.value)}
                placeholder="WO-… / SHP-…" className="w-full border border-gray-200 rounded px-2 py-1.5" />
            </div>
            <div>
              <label className="block text-gray-600 mb-1">비고</label>
              <input value={form.note} onChange={e => set('note', e.target.value)}
                className="w-full border border-gray-200 rounded px-2 py-1.5" />
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded text-[12px] text-red-700">{error}</div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-[12px] rounded bg-gray-100 hover:bg-gray-200 text-gray-600">취소</button>
          <button onClick={submit} disabled={saving}
            className="px-3 py-1.5 text-[12px] rounded bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50">
            {saving ? '저장 중…' : '등록'}
          </button>
        </div>
      </div>
    </div>
  )
}
