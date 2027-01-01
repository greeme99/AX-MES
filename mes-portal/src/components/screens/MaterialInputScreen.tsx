'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
// ─────────────────────────────────────────────────────────────
// Step 2 마무리: 자재투입 관리 화면
// WO 선택 → 자재 목록 + Full-kitting 달성률 + 실투입 등록/수정
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback, useRef, type FormEvent } from 'react'
import { useAuth } from '@/hooks/useAuth'
import {
  materialInputApi,
  workOrderApi, itemApi,
  type MaterialInput,
  type PaginatedResponse,
  type MaterialBomReference,
  type KittingStatus,
  type WorkOrder,
  type Item,
  type CreateMaterialInputDto,
  type UpdateMaterialInputDto,
} from '@/lib/api-client'
import { Package, CheckCircle2, AlertTriangle, RefreshCw, Plus, Edit2, X, Save } from 'lucide-react'

const formatQty = (qty: number) => qty.toLocaleString('ko-KR', { maximumFractionDigits: 6 })
const validQty = (qty: number) => Number.isFinite(qty) && qty >= 0 &&
  qty <= 999999999.999999 && Number(qty.toFixed(6)) === qty

// ── KPI 카드 ─────────────────────────────────────────────────
function KpiCard({ label, value, sub, color }: {
  label: string; value: string | number; sub?: string; color: string
}) {
  return (
    <div className={`bg-white rounded-lg border px-4 py-3 border-l-4 ${color} shadow-sm min-w-[120px]`}>
      <p className="text-[11px] text-gray-500 mb-0.5">{label}</p>
      <p className="text-xl font-bold text-gray-800 leading-tight">{value}</p>
      {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

// ── Full-kitting 달성률 바 ─────────────────────────────────
function KittingBar({ rate, kitted, total }: { rate: number; kitted: number; total: number }) {
  const color = rate === 100 ? 'bg-green-500' : rate >= 70 ? 'bg-yellow-400' : 'bg-red-400'
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 bg-gray-100 rounded-full h-2">
        <div
          className={`h-2 rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${rate}%` }}
        />
      </div>
      <span className="text-[11px] text-gray-600 whitespace-nowrap shrink-0">
        {kitted}/{total} 완료 ({rate}%)
      </span>
    </div>
  )
}

// ── 투입 상태 배지 ─────────────────────────────────────────
function KittingBadge({ isKitted, rate, actualQty }: { isKitted: boolean; rate: number; actualQty: number }) {
  if (isKitted) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-50 text-green-700">
      <CheckCircle2 size={10} /> 완료 ({rate}%)
    </span>
  )
  if (actualQty > 0) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-yellow-50 text-yellow-700">
      <AlertTriangle size={10} /> 진행 ({rate}%)
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-50 text-red-700">
      <AlertTriangle size={10} /> 미투입 ({rate}%)
    </span>
  )
}

// ── 실투입 인라인 편집 폼 ────────────────────────────────
function InlineEditRow({
  input,
  scanRequired,
  onSave,
  onCancel,
}: {
  input: MaterialInput
  scanRequired: boolean
  onSave: (id: string, dto: UpdateMaterialInputDto) => Promise<void>
  onCancel: () => void
}) {
  const [actualQty, setActualQty] = useState(String(input.actualQty))
  const [lotNo,     setLotNo]     = useState(input.lotNo ?? '')
  const [materialLabel, setMaterialLabel] = useState('')
  const [saving,    setSaving]    = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    const qty = Number(actualQty)
    if (!actualQty.trim() || !validQty(qty)) {
      setError('실투입량을 정확히 입력하세요(0 이상, 소수점 이하 최대 6자리).')
      return
    }
    setSaving(true); setError('')
    try {
      if (scanRequired && qty > 0 && !materialLabel.trim()) throw new Error('자재 LOT 바코드를 스캔하세요.')
      const verified = scanRequired && qty > 0 ? await materialInputApi.verifyScan({
        workOrderId: input.workOrderId, materialId: input.material.id, inputId: input.id,
        actualQty: qty, label: materialLabel.trim(),
      }) : null
      await onSave(input.id, {
        actualQty: qty,
        lotNo: verified?.lotNo ?? (lotNo.trim() || null),
        ...(verified ? { scanProof: verified.proof } : {}),
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : '투입 수정 실패')
    } finally {
      setSaving(false)
    }
  }

  return (
    <tr className="bg-blue-50">
      <td className="px-3 py-2 text-[11px] font-mono">{input.material.itemCode}</td>
      <td className="px-3 py-2 text-[11px]">{input.material.name}</td>
      <td className="px-3 py-2 text-[11px] text-right">{formatQty(input.plannedQty)}</td>
      <td className="px-3 py-2">
        <input
          type="number"
          value={actualQty}
          onChange={(e) => setActualQty(e.target.value)}
          className="w-24 border border-blue-300 rounded px-2 py-0.5 text-[11px] text-right focus:outline-none focus:ring-1 focus:ring-blue-400"
          min={0} step="0.000001"
        />
        {error && <p role="alert" className="text-[10px] text-red-600 mt-1">{error}</p>}
      </td>
      <td className="px-3 py-2 text-[11px] text-center">{input.material.unit}</td>
      <td className="px-3 py-2">
        <input
          type="text"
          value={lotNo}
          onChange={(e) => setLotNo(e.target.value)}
          placeholder="LOT 번호"
          className="w-28 border border-blue-300 rounded px-2 py-0.5 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
        />
        {scanRequired && <input aria-label="수정 자재 LOT 바코드" value={materialLabel} onChange={e => setMaterialLabel(e.target.value)}
          placeholder="AX1|MAT|P01|WMS LOT ID" className="mt-1 w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-[var(--color-text-primary)]" />}
      </td>
      <td className="px-3 py-2 text-center">—</td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
          >
            <Save size={10} /> {saving ? '저장 중…' : '저장'}
          </button>
          <button
            onClick={onCancel}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-gray-100 text-gray-600 hover:bg-gray-200"
          >
            <X size={10} /> 취소
          </button>
        </div>
      </td>
    </tr>
  )
}

// ── 투입 등록 모달 ────────────────────────────────────────
interface CreateModalProps {
  workOrderId: string
  scanRequired: boolean
  onClose: () => void
  onCreated: () => void
}

function CreateModal({ workOrderId, scanRequired, onClose, onCreated }: CreateModalProps) {
  const [items, setItems]       = useState<Item[]>([])
  const [query, setQuery] = useState('')
  const [itemsLoading, setItemsLoading] = useState(true)
  const [form,  setForm]        = useState<Partial<CreateMaterialInputDto>>({ workOrderId })
  const [saving, setSaving]     = useState(false)
  const [error,  setError]      = useState('')
  const [materialLabel, setMaterialLabel] = useState('')

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      itemApi.list({ limit: 100, search: query.trim() || undefined })
        .then(res => { if (!cancelled) setItems(res.data ?? []) })
        .catch(() => { if (!cancelled) setError('자재 품목을 불러오지 못했습니다.') })
        .finally(() => { if (!cancelled) setItemsLoading(false) })
    }, 200)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query])

  async function handleSubmit() {
    if (!form.materialId || form.plannedQty === undefined || !validQty(form.plannedQty) || form.plannedQty <= 0) {
      setError('자재와 양수 계획 투입량(소수점 이하 최대 6자리)이 필요합니다.')
      return
    }
    if (form.actualQty !== undefined && !validQty(form.actualQty)) {
      setError('실투입량을 정확히 입력하세요(0 이상, 소수점 이하 최대 6자리).')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (scanRequired && (form.actualQty ?? 0) > 0 && !materialLabel.trim()) throw new Error('자재 LOT 바코드를 스캔하세요.')
      const verified = scanRequired && (form.actualQty ?? 0) > 0 ? await materialInputApi.verifyScan({
        workOrderId, materialId: form.materialId, actualQty: form.actualQty!, label: materialLabel.trim(),
      }) : null
      await materialInputApi.create({ ...form as CreateMaterialInputDto,
        ...(verified ? { lotNo: verified.lotNo, scanProof: verified.proof } : {}),
      })
      onCreated()
      onClose()
    } catch (e: any) {
      setError(e?.message ?? '등록 실패')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-[420px] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 className="text-[13px] font-semibold text-gray-800">자재투입 등록</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* 자재 선택 */}
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">자재 품목 *</label>
            <input type="search" placeholder="자재 품목코드 또는 품목명 검색" value={query}
              onChange={e => { setQuery(e.target.value); setItemsLoading(true); setError(''); setForm(f => ({ ...f, materialId: undefined })) }}
              className="w-full mb-2 border border-gray-200 rounded px-2 py-1 text-[11px]" />
            <select
              disabled={itemsLoading}
              value={form.materialId ?? ''}
              onChange={(e) => setForm({ ...form, materialId: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <option value="">{itemsLoading ? "품목 조회 중…" : "— 선택 —"}</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  [{item.itemCode}] {item.name}
                </option>
              ))}
            </select>
          </div>

          {/* 계획 투입량 */}
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">계획 투입량 *</label>
            <input
              type="number"
              value={form.plannedQty ?? ''}
              onChange={(e) => setForm({ ...form, plannedQty: e.target.value === '' ? undefined : Number(e.target.value) })}
              min={0}
              step="0.000001"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              placeholder="0"
            />
          </div>

          {/* 실 투입량 (선택) */}
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">실 투입량</label>
            <input
              type="number"
              value={form.actualQty ?? ''}
              onChange={(e) => setForm({ ...form, actualQty: e.target.value === '' ? undefined : Number(e.target.value) })}
              min={0}
              step="0.000001"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              placeholder="0 (미입력 시 나중에 등록)"
            />
          </div>

          {/* LOT 번호 */}
          {scanRequired && <div>
            <label className="block text-[var(--color-text-secondary)]">자재 LOT 바코드 (실투입 시 필수)</label>
            <input aria-label="자재 LOT 바코드" value={materialLabel} onChange={e => setMaterialLabel(e.target.value)}
              placeholder="AX1|MAT|P01|WMS LOT ID" className="w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-[var(--color-text-primary)]" />
          </div>}
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">자재 LOT 번호</label>
            <input
              type="text"
              value={form.lotNo ?? ''}
              onChange={(e) => setForm({ ...form, lotNo: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] font-mono focus:outline-none focus:ring-2 focus:ring-blue-400"
              placeholder="예: MAT-LOT-2025-001"
            />
          </div>

          {error && (
            <p className="text-[11px] text-red-500 bg-red-50 rounded px-3 py-2">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-5 py-4 border-t">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-[12px] text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
          >
            취소
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="px-4 py-1.5 text-[12px] text-white bg-blue-500 hover:bg-blue-600 disabled:opacity-50 rounded-lg"
          >
            {saving ? '등록 중…' : '등록'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// 메인 화면
// ─────────────────────────────────────────────────────────────
export default function MaterialInputScreen() {
  const { can } = useAuth()
  const [scanGateRequired, setScanGateRequired] = useState<boolean | null>(DESIGN_DEMO_MODE ? false : null)
  const canManage = !DESIGN_DEMO_MODE && can('material:*') && scanGateRequired !== null
  const currentWo = useRef('')
  const requestId = useRef(0)
  const [error, setError] = useState('')
  useEffect(() => {
    if (DESIGN_DEMO_MODE) return
    let active = true
    materialInputApi.scanGateStatus().then(result => { if (active) setScanGateRequired(result.required) })
      .catch(() => { if (active) { setScanGateRequired(null); setError('자재 스캔 게이트 상태를 확인할 수 없어 저장을 중단했습니다.') } })
    return () => { active = false }
  }, [])
  const [workOrders, setWorkOrders]       = useState<WorkOrder[]>([])
  const [workOrderTotal, setWorkOrderTotal] = useState(0)
  const [workOrderSearch, setWorkOrderSearch] = useState('')
  const [workOrdersLoading, setWorkOrdersLoading] = useState(false)
  const [workOrderError, setWorkOrderError] = useState('')
  const [selectedWo, setSelectedWo] = useState<WorkOrder | null>(null)
  const selectedWoId = selectedWo?.id ?? ''
  const [scanText, setScanText] = useState('')
  const [scanMessage, setScanMessage] = useState('')
  const [scanError, setScanError] = useState(false)
  const [scanBusy, setScanBusy] = useState(false)
  const scanEpoch = useRef(0)
  const scanRef = useRef<HTMLInputElement>(null)
  const [inputs,       setInputs]         = useState<MaterialInput[]>([])
  const [kitting,      setKitting]        = useState<KittingStatus | null>(null)
  const [loading,      setLoading]        = useState(false)
  const [editingId,    setEditingId]      = useState<string | null>(null)
  const [showCreate,   setShowCreate]     = useState(false)
  const [traceText, setTraceText] = useState('')
  const [traceBusy, setTraceBusy] = useState(false)
  const [traceError, setTraceError] = useState('')
  const [trace, setTrace] = useState<{ itemId: string; lotNo: string; result: PaginatedResponse<MaterialInput> } | null>(null)
  const traceEpoch = useRef(0)
  const traceRef = useRef<HTMLInputElement>(null)
  const [bomReference, setBomReference] = useState<MaterialBomReference | null>(null)
  const [bomBusy, setBomBusy] = useState(false)
  const [bomError, setBomError] = useState('')
  const bomEpoch = useRef(0)

  function clearBomReference() {
    bomEpoch.current++
    setBomReference(null); setBomBusy(false); setBomError('')
  }

  async function loadBomReference() {
    if (!selectedWoId || loading) return
    const epoch = ++bomEpoch.current
    setBomBusy(true); setBomReference(null); setBomError('')
    try {
      const result = await materialInputApi.bomReference(selectedWoId)
      if (epoch === bomEpoch.current && currentWo.current === selectedWoId) setBomReference(result)
    } catch (e) {
      if (epoch === bomEpoch.current) setBomError(e instanceof Error ? e.message : 'BOM 참고 대조에 실패했습니다.')
    } finally {
      if (epoch === bomEpoch.current) setBomBusy(false)
    }
  }

  function clearTrace() {
    traceEpoch.current++
    setTrace(null); setTraceBusy(false); setTraceError('')
  }

  async function loadTrace(itemId: string, lotNo: string, page = 1) {
    const epoch = ++traceEpoch.current
    setTraceBusy(true); setTraceError(''); setTrace(null)
    try {
      const result = await materialInputApi.traceLot(itemId, lotNo, page, 50)
      if (epoch === traceEpoch.current) setTrace({ itemId, lotNo, result })
    } catch (e) {
      if (epoch === traceEpoch.current) setTraceError(e instanceof Error ? e.message : '자재 LOT 역조회에 실패했습니다.')
    } finally {
      if (epoch === traceEpoch.current) setTraceBusy(false)
    }
  }

  function handleLotScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const lotNo = traceText.trim()
    clearTrace()
    if (!lotNo || loading || !selectedWoId) {
      setTraceError(!lotNo ? '자재 LOT 번호를 입력하세요.' : '작업지시의 자재투입 기록을 먼저 확인하세요.')
      traceRef.current?.focus(); return
    }
    const matches = inputs.filter(input => input.lotNo === lotNo && input.actualQty > 0)
    const materialIds = [...new Set(matches.map(input => input.material.id))]
    if (materialIds.length !== 1) {
      setTraceError(materialIds.length ? '같은 LOT 번호가 여러 품목에 기록됐습니다. 아래 품목 행에서 직접 역조회하세요.' : '선택한 작업지시에 이 LOT의 실투입 기록이 없습니다.')
      traceRef.current?.focus(); return
    }
    void loadTrace(materialIds[0], lotNo)
    traceRef.current?.focus()
  }

  // 서버 검색 결과만 표시한다. 목록 첫 행을 자동 선택하지 않는다.
  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      setWorkOrdersLoading(true)
      setWorkOrderError('')
      workOrderApi.list({ limit: 100, search: workOrderSearch.trim() || undefined }).then(res => {
        if (cancelled) return
        setWorkOrders(res.data ?? [])
        setWorkOrderTotal(res.total ?? 0)
      }).catch(() => { if (!cancelled) { setWorkOrders([]); setWorkOrderTotal(0); setWorkOrderError('작업지시를 불러오지 못했습니다.') } })
        .finally(() => { if (!cancelled) setWorkOrdersLoading(false) })
    }, 200)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [workOrderSearch])

  const loadInputs = useCallback(async (woId: string) => {
    if (!woId || currentWo.current !== woId) return
    const id = ++requestId.current
    setLoading(true); setError('')
    try {
      const [inputData, kittingData] = await Promise.all([
        materialInputApi.list(woId),
        materialInputApi.kittingStatus(woId),
      ])
      if (requestId.current !== id || currentWo.current !== woId) return
      setInputs(Array.isArray(inputData) ? inputData : [])
      setKitting(kittingData)
    } catch {
      if (requestId.current === id && currentWo.current === woId) {
        setInputs([]); setKitting(null); setError('자재투입 데이터를 불러오지 못했습니다.')
      }
    } finally {
      if (requestId.current === id && currentWo.current === woId) setLoading(false)
    }
  }, [])

  function selectWo(wo: WorkOrder) {
    const woId = wo.id
    if (woId === currentWo.current) return
    currentWo.current = woId; requestId.current++
    clearTrace(); clearBomReference(); setTraceText('')
    setSelectedWo(wo); setInputs([]); setKitting(null)
    setEditingId(null); setShowCreate(false); setError(''); setLoading(true)
  }

  async function handleScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const number = scanText.trim()
    if (!number) { setScanError(true); setScanMessage('작업지시 번호를 스캔하거나 입력하세요.'); scanRef.current?.focus(); return }
    const epoch = ++scanEpoch.current
    setScanBusy(true); setScanError(false); setScanMessage('조회 중…')
    try {
      const wo = await workOrderApi.findByNumber(number)
      if (epoch !== scanEpoch.current) return
      selectWo(wo)
      setScanText('')
      setScanMessage(`${wo.woNumber} 선택됨`)
    } catch (e) {
      if (epoch !== scanEpoch.current) return
      setScanError(true)
      setScanMessage(`${number}: ${e instanceof Error ? e.message : '작업지시 조회에 실패했습니다.'}`)
    } finally {
      if (epoch === scanEpoch.current) { setScanBusy(false); scanRef.current?.focus() }
    }
  }

  useEffect(() => {
    if (selectedWoId) loadInputs(selectedWoId)
  }, [selectedWoId, loadInputs])

  async function handleUpdate(id: string, dto: UpdateMaterialInputDto) {
    if (!canManage || !inputs.some(input => input.id === id && input.workOrderId === selectedWoId)) {
      throw new Error('자재투입 변경 권한 또는 작업지시를 확인하세요.')
    }
    await materialInputApi.update(id, dto)
    clearTrace(); clearBomReference()
    if (currentWo.current === selectedWoId) {
      setEditingId(null)
      await loadInputs(selectedWoId)
    }
  }

  async function handleDelete(id: string) {
    if (!canManage || !inputs.some(input => input.id === id && input.workOrderId === selectedWoId)) return
    if (!confirm('이 자재투입 항목을 삭제하시겠습니까?')) return
    try {
      await materialInputApi.remove(id)
      clearTrace(); clearBomReference()
      await loadInputs(selectedWoId)
    } catch (e) {
      if (currentWo.current === selectedWoId) setError(e instanceof Error ? e.message : '삭제 실패')
    }
  }

  const workOrderOptions = selectedWo && !workOrders.some(wo => wo.id === selectedWo.id)
    ? [selectedWo, ...workOrders] : workOrders

  // KPI 집계
  const totalInputs = inputs.length
  const kittedCount = inputs.filter((i) => i.isKitted).length
  const unInputted  = inputs.filter((i) => i.actualQty === 0).length
  const overallRate = kitting?.rate ?? 0

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
      {scanGateRequired && <div role="status" className="border-b border-[var(--color-border)] bg-[var(--color-status-warning-bg)] px-4 py-2 text-[var(--color-status-warning)]">실투입은 자재 바코드·WMS LOT·현재 BOM 대조 후 저장됩니다. WMS 조회는 재고 예약이 아닙니다.</div>}
      {/* ── 상단 툴바 ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 bg-white border-b border-gray-100 shrink-0">
        <Package size={16} className="text-blue-500 shrink-0" />
        <span className="text-[13px] font-semibold text-gray-700">자재투입 관리</span>

        <form onSubmit={handleScan} role="search" aria-label="자재투입 작업지시 스캔" className="flex items-center gap-2">
          <input ref={scanRef} aria-label="자재투입 작업지시 바코드" value={scanText}
            onChange={e => { scanEpoch.current++; setScanBusy(false); setScanError(false); setScanMessage(''); setScanText(e.target.value) }}
            placeholder="WO 번호 스캔 후 Enter" autoComplete="off"
            className="min-h-14 w-56 rounded-lg border-2 border-blue-400 px-3 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600" />
          <button type="submit" disabled={scanBusy} className="min-h-14 rounded-lg bg-blue-700 px-5 text-base font-semibold text-white disabled:opacity-60">조회</button>
        </form>
        {/* 수동 서버 검색 및 선택 */}
        <div className="flex items-center gap-2 ml-4">
          <span className="text-[11px] text-gray-500">작업지시:</span>
          <input type="search" aria-label="작업지시 목록 검색" value={workOrderSearch}
            onChange={e => { setWorkOrdersLoading(true); setWorkOrderSearch(e.target.value) }} placeholder="WO번호 또는 품목 검색"
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-[12px] w-44" />
          <select
            value={selectedWoId}
            disabled={workOrdersLoading}
            onChange={(e) => { const wo = workOrderOptions.find(row => row.id === e.target.value); if (wo) { scanEpoch.current++; setScanBusy(false); setScanMessage(''); selectWo(wo) } }}
            aria-label="작업지시 선택"
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white min-w-[200px]"
          >
            <option value="">{workOrdersLoading ? '조회 중…' : '— 작업지시 선택 —'}</option>
            {workOrderOptions.map((wo) => (
              <option key={wo.id} value={wo.id}>
                [{wo.woNumber}] {wo.item?.name ?? ''}
              </option>
            ))}
          </select>
        </div>

        {!workOrdersLoading && workOrderTotal > workOrders.length && <span role="status" className="text-[11px] text-amber-800">검색 결과 {workOrderTotal}건 중 {workOrders.length}건 표시</span>}

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => { clearTrace(); clearBomReference(); loadInputs(selectedWoId) }}
            disabled={loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            새로고침
          </button>
          <button
            onClick={() => { if (canManage) setShowCreate(true) }}
            disabled={!canManage || !selectedWoId}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] text-white bg-blue-500 hover:bg-blue-600 disabled:opacity-40 rounded-lg"
          >
            <Plus size={12} /> 자재 추가
          </button>
        </div>
      </div>

      {scanMessage && <p role="status" aria-live="polite" className={`border-b px-4 py-2 text-sm font-medium ${scanError ? 'border-red-200 bg-red-50 text-red-900' : 'border-blue-200 bg-blue-50 text-blue-900'}`}>{scanMessage}</p>}
      {workOrderError && <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-900">{workOrderError}</p>}
      <div className="px-4 py-1 text-[10px] text-gray-500">자재투입 기록이며 재고 차감은 별도 입출고 처리입니다.</div>
      {error && <div role="alert" className="mx-4 my-1 text-[11px] text-red-600">{error}</div>}

      {selectedWoId && <section className="mx-4 my-2 rounded-lg border border-blue-200 bg-white p-3" aria-label="자재 LOT 역추적">
        <form onSubmit={handleLotScan} className="flex flex-wrap items-center gap-2">
          <label htmlFor="material-lot-scan" className="text-sm font-semibold">자재 LOT 역추적</label>
          <input id="material-lot-scan" ref={traceRef} aria-label="자재 LOT 바코드" value={traceText}
            onChange={e => { clearTrace(); setTraceText(e.target.value) }} placeholder="현재 WO의 자재 LOT 스캔 후 Enter" autoComplete="off"
            className="min-h-12 w-72 rounded-lg border-2 border-blue-400 px-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-600" />
          <button type="submit" disabled={loading || traceBusy} className="min-h-12 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-60">관련 WO 조회</button>
          <span className="text-xs text-gray-500">현재 MES 실투입 기록 조회 · 실물 LOT/재고 검증 아님</span>
        </form>
        {traceError && <p role="alert" className="mt-2 text-sm text-red-700">{traceError}</p>}
        {traceBusy && <p role="status" className="mt-2 text-sm text-gray-600">LOT 기록 조회 중…</p>}
        {trace && <div className="mt-3 text-xs">
          <p role="status" className="font-semibold">{trace.lotNo} · 품목 {trace.result.data[0]?.material.itemCode ?? '기록 없음'} · 현재 기록 {trace.result.total}건</p>
          <p className="mt-1 text-gray-500">수정·삭제 가능한 현재 기록입니다. 과거 사용 이력이나 출하 적합성 증거가 아닙니다.</p>
          {trace.result.data.length > 0 && <div className="mt-2 max-h-40 overflow-auto"><table className="w-full text-left"><thead><tr><th>작업지시</th><th>품목</th><th>실투입량</th><th>기록 시각</th></tr></thead><tbody>
            {trace.result.data.map(row => <tr key={row.id} className="border-t"><td>{row.workOrder.woNumber}</td><td>{row.material.itemCode}</td><td>{formatQty(row.actualQty)} {row.material.unit}</td><td>{row.inputAt ? new Date(row.inputAt).toLocaleString('ko-KR') : '시각 미기록'}</td></tr>)}
          </tbody></table></div>}
          {trace.result.total > trace.result.limit && <div className="mt-2 flex items-center gap-2"><button type="button" disabled={traceBusy || trace.result.page <= 1} onClick={() => void loadTrace(trace.itemId, trace.lotNo, trace.result.page - 1)}>이전</button><span>{trace.result.page} / {Math.ceil(trace.result.total / trace.result.limit)}</span><button type="button" disabled={traceBusy || trace.result.page * trace.result.limit >= trace.result.total} onClick={() => void loadTrace(trace.itemId, trace.lotNo, trace.result.page + 1)}>다음</button></div>}
        </div>}
      </section>}

      {selectedWoId && <section className="mx-4 my-2 rounded-lg border border-amber-200 bg-white p-3 text-xs" aria-label="BOM 참고 대조">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-sm">현재 BOM 참고 대조</strong>
          <button type="button" onClick={() => void loadBomReference()} disabled={loading || bomBusy} className="min-h-12 rounded-lg bg-amber-700 px-4 font-semibold text-white disabled:opacity-60">BOM 참고 조회</button>
          <span className="text-gray-600">WO 확정 BOM 스냅샷·투입 승인 판정 아님</span>
        </div>
        {bomBusy && <p role="status" className="mt-2">BOM 참고 자료 조회 중…</p>}
        {bomError && <p role="alert" className="mt-2 text-red-700">{bomError}</p>}
        {bomReference && <div className="mt-2" role="status">
          {bomReference.status === 'NO_REFERENCE' && <p className="text-amber-800">조회 시점에 유효한 활성 BOM이 없습니다. 비교 불가.</p>}
          {bomReference.status === 'AMBIGUOUS_REFERENCE' && <p className="text-amber-800">유효기간이 겹치는 활성 BOM이 있습니다. 비교 불가.</p>}
          {bomReference.status === 'COMPARABLE' && <>
            <p>조회 시각 {new Date(bomReference.asOf).toLocaleString('ko-KR')} · 현재 BOM 버전 {bomReference.reference?.version} · 실투입 품목 {bomReference.recorded.length}종</p>
            <p className="mt-1 text-amber-800">참고 BOM에 없는 실투입 기록 {bomReference.notInReference.length}종 · 실투입 기록이 없는 참고 BOM 구성품 {bomReference.notRecorded.length}종</p>
            {bomReference.notInReference.length > 0 && <p className="mt-1">참고 BOM에 없는 기록: {bomReference.notInReference.map(x => `${x.itemCode} (${x.recordCount}건)`).join(', ')}</p>}
            {bomReference.notRecorded.length > 0 && <p className="mt-1">실투입 기록 없음: {bomReference.notRecorded.map(x => x.itemCode).join(', ')}</p>}
          </>}
          <p className="mt-1 text-gray-500">수량·단위·재고·LOT·품질 적합성은 대조하지 않습니다. BOM 변경 뒤에는 현재 기준으로 다시 조회됩니다.</p>
        </div>}
      </section>}

      {/* ── KPI 행 ───────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 shrink-0 overflow-x-auto">
        <KpiCard
          label="전체 자재 수"
          value={totalInputs}
          color="border-l-blue-400"
        />
        <KpiCard
          label="투입 완료"
          value={kittedCount}
          sub={`${totalInputs > 0 ? Math.round((kittedCount / totalInputs) * 100) : 0}%`}
          color="border-l-green-400"
        />
        <KpiCard
          label="미투입"
          value={unInputted}
          color={unInputted > 0 ? 'border-l-red-400' : 'border-l-gray-200'}
        />
        <KpiCard
          label="Full-kitting 달성률"
          value={`${overallRate}%`}
          sub={kitting ? `${kitting.kitted}/${kitting.total} 완료` : '-'}
          color={overallRate === 100 ? 'border-l-green-500' : overallRate >= 70 ? 'border-l-yellow-400' : 'border-l-red-400'}
        />
      </div>

      {/* ── 달성률 바 ─────────────────────────────────────────── */}
      {kitting && kitting.total > 0 && (
        <div className="px-4 pb-3 shrink-0">
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-gray-700">
                Full-kitting 달성률
                {selectedWo && (
                  <span className="text-gray-400 font-normal ml-2">
                    — {selectedWo.woNumber} / {selectedWo.item?.name}
                  </span>
                )}
              </span>
              <span className={`text-[11px] font-bold ${overallRate === 100 ? 'text-green-600' : overallRate >= 70 ? 'text-yellow-600' : 'text-red-600'}`}>
                {overallRate === 100 ? '✓ 충족' : overallRate >= 70 ? '▲ 진행 중' : '✗ 미충족'}
              </span>
            </div>
            <KittingBar rate={overallRate} kitted={kitting.kitted} total={kitting.total} />
          </div>
        </div>
      )}

      {/* ── 자재 목록 테이블 ────────────────────────────────── */}
      <div className="flex-1 overflow-auto px-4 pb-4">
        <div className="bg-white rounded-lg border border-gray-100 shadow-sm overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-28">품목코드</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500">품목명</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 text-right w-24">계획량</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 text-right w-24">실투입량</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 text-center w-16">단위</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-32">LOT 번호</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-28">상태</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-24">액션</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-[12px] text-gray-400">
                    <RefreshCw size={16} className="inline animate-spin mr-2" />
                    로딩 중…
                  </td>
                </tr>
              )}

              {!loading && inputs.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-12 text-center text-[12px] text-gray-400">
                    <Package size={32} className="mx-auto mb-2 text-gray-300" />
                    <p>{selectedWoId ? '등록된 자재투입이 없습니다.' : '작업지시를 스캔하거나 명시적으로 선택하세요.'}</p>
                    {selectedWoId && <p className="text-[11px] mt-1">"자재 추가" 버튼으로 자재를 등록하세요.</p>}
                  </td>
                </tr>
              )}

              {!loading && inputs.map((input) => (
                canManage && editingId === input.id ? (
                  <InlineEditRow
                    key={input.id}
                    input={input}
                    scanRequired={scanGateRequired === true}
                    onSave={handleUpdate}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <tr
                    key={input.id}
                    className={`border-b border-gray-50 hover:bg-gray-50 transition-colors ${
                      input.isKitted ? 'bg-green-50/30' : input.kittingRate === 0 ? 'bg-red-50/20' : ''
                    }`}
                  >
                    <td className="px-3 py-2 text-[11px] font-mono text-gray-700">
                      {input.material.itemCode}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-gray-800">
                      {input.material.name}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-right text-gray-700">
                      {formatQty(input.plannedQty)}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-right font-medium">
                      <span className={
                        input.actualQty >= input.plannedQty
                          ? 'text-green-600'
                          : input.actualQty > 0
                          ? 'text-yellow-600'
                          : 'text-red-400'
                      }>
                        {formatQty(input.actualQty)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-center text-gray-500">
                      {input.material.unit}
                    </td>
                    <td className="px-3 py-2 text-[11px] font-mono text-gray-500">
                      {input.lotNo ?? <span className="text-gray-300 italic">미등록</span>}
                      {input.lotNo && input.actualQty > 0 && <button type="button" onClick={() => { setTraceText(input.lotNo!); void loadTrace(input.material.id, input.lotNo!) }} className="ml-2 text-blue-700 underline" aria-label={`${input.material.itemCode} ${input.lotNo} 역추적`}>역추적</button>}
                    </td>
                    <td className="px-3 py-2">
                      <KittingBadge isKitted={input.isKitted} rate={input.kittingRate} actualQty={input.actualQty} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <button
                          disabled={!canManage} onClick={() => { if (canManage) setEditingId(input.id) }}
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] bg-blue-50 text-blue-600 hover:bg-blue-100"
                        >
                          <Edit2 size={9} /> 투입
                        </button>
                        <button
                          disabled={!canManage} onClick={() => handleDelete(input.id)} aria-label="자재투입 삭제"
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] bg-red-50 text-red-400 hover:bg-red-100"
                        >
                          <X size={9} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 투입 등록 모달 ─────────────────────────────────── */}
      {showCreate && canManage && selectedWoId && (
        <CreateModal
          workOrderId={selectedWoId}
          scanRequired={scanGateRequired === true}
          onClose={() => setShowCreate(false)}
          onCreated={() => { clearTrace(); clearBomReference(); loadInputs(selectedWoId) }}
        />
      )}
    </div>
  )
}
