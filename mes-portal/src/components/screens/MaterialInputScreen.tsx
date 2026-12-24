'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
// ─────────────────────────────────────────────────────────────
// Step 2 마무리: 자재투입 관리 화면
// WO 선택 → 자재 목록 + Full-kitting 달성률 + 실투입 등록/수정
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback } from 'react'
import {
  materialInputApi,
  workOrderApi,
  type MaterialInput,
  type KittingStatus,
  type WorkOrder,
  type Item,
  type CreateMaterialInputDto,
  type UpdateMaterialInputDto,
} from '@/lib/api-client'
import { Package, CheckCircle2, AlertTriangle, RefreshCw, Plus, Edit2, X, Save } from 'lucide-react'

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
function KittingBadge({ isKitted, rate }: { isKitted: boolean; rate: number }) {
  if (isKitted) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-50 text-green-700">
      <CheckCircle2 size={10} /> 완료 ({rate}%)
    </span>
  )
  if (rate >= 50) return (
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
  onSave,
  onCancel,
}: {
  input: MaterialInput
  onSave: (id: string, dto: UpdateMaterialInputDto) => Promise<void>
  onCancel: () => void
}) {
  const [actualQty, setActualQty] = useState(String(input.actualQty))
  const [lotNo,     setLotNo]     = useState(input.lotNo ?? '')
  const [saving,    setSaving]    = useState(false)

  async function handleSave() {
    setSaving(true)
    try {
      await onSave(input.id, {
        actualQty: parseFloat(actualQty) || 0,
        lotNo:     lotNo || undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <tr className="bg-blue-50">
      <td className="px-3 py-2 text-[11px] font-mono">{input.material.itemCode}</td>
      <td className="px-3 py-2 text-[11px]">{input.material.name}</td>
      <td className="px-3 py-2 text-[11px] text-right">{input.plannedQty.toLocaleString()}</td>
      <td className="px-3 py-2">
        <input
          type="number"
          value={actualQty}
          onChange={(e) => setActualQty(e.target.value)}
          className="w-24 border border-blue-300 rounded px-2 py-0.5 text-[11px] text-right focus:outline-none focus:ring-1 focus:ring-blue-400"
          min={0}
        />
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
  onClose: () => void
  onCreated: () => void
}

function CreateModal({ workOrderId, onClose, onCreated }: CreateModalProps) {
  const [items, setItems]       = useState<Item[]>([])
  const [form,  setForm]        = useState<Partial<CreateMaterialInputDto>>({ workOrderId })
  const [saving, setSaving]     = useState(false)
  const [error,  setError]      = useState('')

  useEffect(() => {
    // 전체 품목 목록 (간단히 workOrderApi 대신 item API 직접 — api-client itemApi 사용)
    import('@/lib/api-client').then(({ itemApi }) => {
      itemApi.list({ limit: 200 }).then((res) => {
        setItems(res.data)
      })
    })
  }, [])

  async function handleSubmit() {
    if (!form.materialId || !form.plannedQty) {
      setError('자재와 계획 투입량은 필수입니다.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await materialInputApi.create(form as CreateMaterialInputDto)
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
            <select
              value={form.materialId ?? ''}
              onChange={(e) => setForm({ ...form, materialId: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <option value="">— 선택 —</option>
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
              onChange={(e) => setForm({ ...form, plannedQty: parseFloat(e.target.value) || 0 })}
              min={0}
              step="0.001"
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
              onChange={(e) => setForm({ ...form, actualQty: parseFloat(e.target.value) || 0 })}
              min={0}
              step="0.001"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              placeholder="0 (미입력 시 나중에 등록)"
            />
          </div>

          {/* LOT 번호 */}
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
  const [workOrders, setWorkOrders]       = useState<WorkOrder[]>([])
  const [selectedWoId, setSelectedWoId]   = useState<string>('')
  const [inputs,       setInputs]         = useState<MaterialInput[]>([])
  const [kitting,      setKitting]        = useState<KittingStatus | null>(null)
  const [loading,      setLoading]        = useState(false)
  const [editingId,    setEditingId]      = useState<string | null>(null)
  const [showCreate,   setShowCreate]     = useState(false)

  // WO 목록 초기 로드
  useEffect(() => {
    workOrderApi.list({ limit: 100 }).then((res) => {
      const list = res.data ?? []
      setWorkOrders(list)
      if (list.length > 0) setSelectedWoId(list[0].id)
    })
  }, [])

  // WO 변경 시 자재투입 로드
  const loadInputs = useCallback(async (woId: string) => {
    if (!woId) return
    setLoading(true)
    try {
      const [inputData, kittingData] = await Promise.all([
        materialInputApi.list(woId),
        materialInputApi.kittingStatus(woId),
      ])
      setInputs(Array.isArray(inputData) ? inputData : [])
      setKitting(kittingData)
    } catch {
      setInputs([])
      setKitting(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedWoId) loadInputs(selectedWoId)
  }, [selectedWoId, loadInputs])

  async function handleUpdate(id: string, dto: UpdateMaterialInputDto) {
    await materialInputApi.update(id, dto)
    setEditingId(null)
    await loadInputs(selectedWoId)
  }

  async function handleDelete(id: string) {
    if (!confirm('이 자재투입 항목을 삭제하시겠습니까?')) return
    await materialInputApi.remove(id)
    await loadInputs(selectedWoId)
  }

  const selectedWo = workOrders.find((w) => w.id === selectedWoId)

  // KPI 집계
  const totalInputs = inputs.length
  const kittedCount = inputs.filter((i) => i.isKitted).length
  const unInputted  = inputs.filter((i) => i.actualQty === 0).length
  const overallRate = kitting?.rate ?? 0

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
      {/* ── 상단 툴바 ─────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-100 shrink-0">
        <Package size={16} className="text-blue-500 shrink-0" />
        <span className="text-[13px] font-semibold text-gray-700">자재투입 관리</span>

        {/* WO 선택 */}
        <div className="flex items-center gap-2 ml-4">
          <span className="text-[11px] text-gray-500">작업지시:</span>
          <select
            value={selectedWoId}
            onChange={(e) => setSelectedWoId(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white min-w-[200px]"
          >
            {workOrders.map((wo) => (
              <option key={wo.id} value={wo.id}>
                [{wo.woNumber}] {wo.item?.name ?? ''}
              </option>
            ))}
          </select>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => loadInputs(selectedWoId)}
            disabled={loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            새로고침
          </button>
          <button
            onClick={() => setShowCreate(true)}
            disabled={DESIGN_DEMO_MODE || !selectedWoId}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] text-white bg-blue-500 hover:bg-blue-600 disabled:opacity-40 rounded-lg"
          >
            <Plus size={12} /> 자재 추가
          </button>
        </div>
      </div>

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
                    <p>등록된 자재투입이 없습니다.</p>
                    <p className="text-[11px] mt-1">"자재 추가" 버튼으로 자재를 등록하세요.</p>
                  </td>
                </tr>
              )}

              {!loading && inputs.map((input) => (
                editingId === input.id ? (
                  <InlineEditRow
                    key={input.id}
                    input={input}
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
                      {input.plannedQty.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-right font-medium">
                      <span className={
                        input.actualQty >= input.plannedQty
                          ? 'text-green-600'
                          : input.actualQty > 0
                          ? 'text-yellow-600'
                          : 'text-red-400'
                      }>
                        {input.actualQty.toLocaleString()}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-center text-gray-500">
                      {input.material.unit}
                    </td>
                    <td className="px-3 py-2 text-[11px] font-mono text-gray-500">
                      {input.lotNo ?? <span className="text-gray-300 italic">미등록</span>}
                    </td>
                    <td className="px-3 py-2">
                      <KittingBadge isKitted={input.isKitted} rate={input.kittingRate} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <button
                          disabled={DESIGN_DEMO_MODE} onClick={() => setEditingId(input.id)}
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] bg-blue-50 text-blue-600 hover:bg-blue-100"
                        >
                          <Edit2 size={9} /> 투입
                        </button>
                        <button
                          disabled={DESIGN_DEMO_MODE} onClick={() => handleDelete(input.id)}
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
      {showCreate && selectedWoId && (
        <CreateModal
          workOrderId={selectedWoId}
          onClose={() => setShowCreate(false)}
          onCreated={() => loadInputs(selectedWoId)}
        />
      )}
    </div>
  )
}
