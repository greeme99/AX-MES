'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

// ─────────────────────────────────────────────────────────────
// NcrScreen – 부적합 보고서(NCR) & Hold/재작업 프로세스 화면
// Step 2-D: WO ON_HOLD 연동, NCR 생성 → 재작업 지시 → 종결
// ─────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from 'react'
import {
  AlertTriangle, CheckCircle, RefreshCw, Plus, X,
  Layers, ArrowRight, Tag,
} from 'lucide-react'
import {
  ncrApi, workOrderApi, operationApi, type Operation,
  type Ncr, type NcrStatus, type NcrDisposition, type DefectType,
  type WorkOrder, ApiError,
} from '@/lib/api-client'
import Modal from '@/components/ui/Modal'
import DataTable from '@/components/ui/DataTable'

// ── 상수 ─────────────────────────────────────────────────────
const NCR_STATUS_LABEL: Record<NcrStatus, string> = {
  OPEN:                '개설',
  REWORK_IN_PROGRESS:  '재작업중',
  CLOSED:              '종결',
  SCRAPPED:            '폐기',
}
const NCR_STATUS_COLOR: Record<NcrStatus, string> = {
  OPEN:               'bg-red-100 text-red-700',
  REWORK_IN_PROGRESS: 'bg-yellow-100 text-yellow-700',
  CLOSED:             'bg-green-100 text-green-700',
  SCRAPPED:           'bg-gray-100 text-gray-500',
}

const DISPOSITION_LABEL: Record<NcrDisposition, string> = {
  REWORK:        '재작업',
  SCRAP:         '폐기',
  USE_AS_IS:     '특채 사용',
  RETURN_VENDOR: '반품',
}
const DISPOSITION_OPTIONS: NcrDisposition[] = ['REWORK', 'SCRAP', 'USE_AS_IS', 'RETURN_VENDOR']

const DEFECT_TYPE_LABEL: Record<DefectType, string> = {
  MATERIAL: '자재', PROCESS: '공정', MACHINE: '설비', OPERATOR: '작업자', OTHER: '기타',
}
const DEFECT_TYPES: DefectType[] = ['MATERIAL', 'PROCESS', 'MACHINE', 'OPERATOR', 'OTHER']

function fmt(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleDateString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

// ── 상태 배지 ─────────────────────────────────────────────────
function StatusBadge({ status }: { status: NcrStatus }) {
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${NCR_STATUS_COLOR[status]}`}>
      {NCR_STATUS_LABEL[status]}
    </span>
  )
}

// ── NCR 생성 모달 ─────────────────────────────────────────────
interface CreateModalProps {
  open:     boolean
  onClose:  () => void
  onCreated: () => void
}

function CreateNcrModal({ open, onClose, onCreated }: CreateModalProps) {
  const [wos,     setWos]     = useState<WorkOrder[]>([])
  const [operations, setOperations] = useState<Operation[]>([])
  const [opLoading, setOpLoading] = useState(false)
  const [form, setForm] = useState({
    workOrderId: '', operationId: '', defectType: 'PROCESS' as DefectType,
    defectQty: '', description: '', disposition: 'REWORK' as NcrDisposition,
  })
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.all([
      workOrderApi.list({ status: 'ON_HOLD', limit: 50 }),
      workOrderApi.list({ status: 'IN_PROGRESS', limit: 50 }),
    ]).then(([held, active]) => {
      if (!cancelled) setWos(Array.from(new Map([...held.data, ...active.data].map(wo => [wo.id, wo])).values()))
    }).catch(() => { if (!cancelled) setErr('작업지시를 불러오지 못했습니다.') })
    return () => { cancelled = true }
  }, [open])

  useEffect(() => {
    if (!open || !form.workOrderId) return
    let cancelled = false
    operationApi.listByWorkOrder(form.workOrderId)
      .then(rows => { if (!cancelled) setOperations(rows) })
      .catch(() => { if (!cancelled) setErr('작업지시 공정을 불러오지 못했습니다.') })
      .finally(() => { if (!cancelled) setOpLoading(false) })
    return () => { cancelled = true }
  }, [open, form.workOrderId])

  async function handleSubmit() {
    if (!form.workOrderId || !form.description || !form.defectQty) {
      setErr('작업지시, 불량 수량, 설명은 필수입니다.'); return
    }
    setSaving(true); setErr(null)
    try {
      await ncrApi.create({
        workOrderId:  form.workOrderId,
        operationId:  form.operationId || undefined,
        defectType:   form.defectType,
        defectQty:    parseFloat(form.defectQty),
        description:  form.description,
        disposition:  form.disposition,
      })
      onCreated(); onClose()
      setForm({ workOrderId: '', operationId: '', defectType: 'PROCESS', defectQty: '', description: '', disposition: 'REWORK' })
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'NCR 생성 실패')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="NCR 생성 (부적합 보고서)"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-[11px] rounded border border-gray-300 text-gray-600 hover:bg-gray-50">취소</button>
          <button onClick={handleSubmit} disabled={saving || opLoading}
            className="px-4 py-1.5 text-[11px] rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 flex items-center gap-1">
            {saving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
            NCR 등록
          </button>
        </div>
      }
    >
      <div className="space-y-3 py-1">
        {err && <div className="text-[11px] text-red-500 bg-red-50 px-3 py-2 rounded">{err}</div>}

        <div>
          <label className="block text-[10px] text-gray-500 mb-1">작업지시 (ON_HOLD / 진행중) *</label>
          <select value={form.workOrderId} onChange={e => {
            setOperations([]); setOpLoading(!!e.target.value); setErr(null)
            setForm(f => ({ ...f, workOrderId: e.target.value, operationId: '' }))
          }}
            className="w-full border border-gray-200 rounded px-2 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-red-400">
            <option value="">선택...</option>
            {wos.map(wo => (
              <option key={wo.id} value={wo.id}>
                {wo.woNumber} — {wo.item.name} [{wo.status}]
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-gray-500 mb-1">발생 공정 (선택)</label>
          <select value={form.operationId} disabled={!form.workOrderId || opLoading}
            onChange={e => setForm(f => ({ ...f, operationId: e.target.value }))}
            className="w-full border border-gray-200 rounded px-2 py-1.5 text-[11px]">
            <option value="">{opLoading ? '공정 조회 중…' : '작업지시 단위 (공정 미지정)'}</option>
            {operations.map(op => (
              <option key={op.id} value={op.id}>#{op.sequence} {op.routingStep?.operationName ?? ('공정 ' + op.sequence)}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-gray-500 mb-1">불량 유형 *</label>
            <div className="flex flex-wrap gap-1">
              {DEFECT_TYPES.map(t => (
                <button key={t} onClick={() => setForm(f => ({ ...f, defectType: t }))}
                  className={`text-[10px] px-2 py-1 rounded border ${form.defectType === t ? 'bg-gray-800 text-white border-gray-800' : 'border-gray-200 text-gray-600'}`}>
                  {DEFECT_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 mb-1">처리 방향 *</label>
            <div className="flex flex-wrap gap-1">
              {DISPOSITION_OPTIONS.map(d => (
                <button key={d} onClick={() => setForm(f => ({ ...f, disposition: d }))}
                  className={`text-[10px] px-2 py-1 rounded border ${form.disposition === d ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-200 text-gray-600'}`}>
                  {DISPOSITION_LABEL[d]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-gray-500 mb-1">불량 수량 *</label>
            <input type="number" min={0} value={form.defectQty}
              onChange={e => setForm(f => ({ ...f, defectQty: e.target.value }))}
              className="w-full border border-gray-200 rounded px-2 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-red-400" />
          </div>
          <div className="self-end pb-1 text-[10px] text-gray-500">보고자: 현재 로그인 계정으로 자동 기록</div>
        </div>

        <div>
          <label className="block text-[10px] text-gray-500 mb-1">불량 상세 설명 *</label>
          <textarea rows={3} value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="부적합 내용, 발생 경위 등을 입력하세요..."
            className="w-full border border-gray-200 rounded px-2 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-red-400 resize-none" />
        </div>
      </div>
    </Modal>
  )
}

// ── 종결 모달 ─────────────────────────────────────────────────
function CloseModal({ ncr, onClose, onClosed }: { ncr: Ncr; onClose: () => void; onClosed: () => void }) {
  const [disposition, setDisposition] = useState<NcrDisposition>(ncr.disposition)
  const [closedNote, setClosedNote] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleClose() {
    setSaving(true)
    try {
      await ncrApi.close(ncr.id, { disposition, closedNote })
      onClosed(); onClose()
    } catch { /* ignore */ } finally { setSaving(false) }
  }

  return (
    <Modal open title={`NCR 종결 — ${ncr.ncrNumber}`} onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-[11px] rounded border border-gray-300">취소</button>
          <button onClick={handleClose} disabled={saving}
            className="px-4 py-1.5 text-[11px] rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50">
            {saving ? '처리 중…' : '종결 확정'}
          </button>
        </div>
      }
    >
      <div className="space-y-3 py-1">
        <div>
          <label className="block text-[10px] text-gray-500 mb-1">최종 처리 방향</label>
          <div className="flex gap-1 flex-wrap">
            {DISPOSITION_OPTIONS.map(d => (
              <button key={d} onClick={() => setDisposition(d)}
                className={`text-[10px] px-2 py-1 rounded border ${disposition === d ? 'bg-blue-600 text-white' : 'border-gray-200 text-gray-600'}`}>
                {DISPOSITION_LABEL[d]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-[10px] text-gray-500 mb-1">종결 메모</label>
          <textarea rows={3} value={closedNote} onChange={e => setClosedNote(e.target.value)}
            placeholder="종결 사유, 개선 조치 내용 등..."
            className="w-full border border-gray-200 rounded px-2 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-green-400 resize-none" />
        </div>
      </div>
    </Modal>
  )
}

// ── 메인 화면 ─────────────────────────────────────────────────
export default function NcrScreen({ reworkOnly = false }: { reworkOnly?: boolean } = {}) {
  const { can } = useAuth()
  const canWrite = !DESIGN_DEMO_MODE && can('ncr:*')
  const [ncrs,      setNcrs]      = useState<Ncr[]>([])
  const [total,     setTotal]     = useState(0)
  const [page,      setPage]      = useState(1)
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<NcrStatus | undefined>()
  const [tick,      setTick]      = useState(0)

  const [showCreate, setShowCreate] = useState(false)
  const [closeTarget, setCloseTarget] = useState<Ncr | null>(null)
  const [selected,   setSelected]    = useState<Ncr | null>(null)
  const [reworkCandidates, setReworkCandidates] = useState<WorkOrder[]>([])
  const [reworkWoId, setReworkWoId] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)

  const refresh = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)
    ncrApi.list({ status: statusFilter, page: reworkOnly ? 1 : page, limit: reworkOnly ? 100 : 30 })
      .then(r => {
        if (!cancelled) {
          const rows = reworkOnly ? (r.data ?? []).filter(n => n.disposition === 'REWORK') : (r.data ?? [])
          setNcrs(reworkOnly ? rows.slice((page - 1) * 30, page * 30) : rows)
          setTotal(reworkOnly ? rows.length : (r.total ?? 0))
        }
      })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof ApiError ? e.message : '데이터 로드 실패') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [statusFilter, page, tick, reworkOnly])

  useEffect(() => {
    let cancelled = false
    if (!selected || !reworkOnly || selected.disposition !== 'REWORK' || selected.status !== 'OPEN' || selected.reworkWo) {
      setReworkCandidates([]); setReworkWoId(''); setLinkError(null)
      return
    }
    workOrderApi.list({ limit: 100 }).then(result => {
      if (cancelled) return
      const itemCode = selected.workOrder?.item.itemCode
      const candidates = (result.data ?? []).filter(wo => wo.id !== selected.workOrderId && wo.item.itemCode === itemCode && wo.status !== 'CANCELLED')
      setReworkCandidates(candidates)
      setReworkWoId('')
    }).catch(() => { if (!cancelled) setLinkError('재작업 작업지시 후보를 불러오지 못했습니다.') })
    return () => { cancelled = true }
  }, [selected, reworkOnly])

  async function linkSelectedRework() {
    if (!selected || !reworkWoId || !canWrite) return
    setLinkBusy(true); setLinkError(null)
    try { await ncrApi.linkReworkWo(selected.id, reworkWoId); const linked = await ncrApi.get(selected.id); refresh(); setSelected(linked) }
    catch (e) { setLinkError(e instanceof Error ? e.message : '재작업 WO 연결 실패') }
    finally { setLinkBusy(false) }
  }

  // 미확인 Open 수
  const openCount    = ncrs.filter(n => n.status === 'OPEN').length
  const reworkCount  = ncrs.filter(n => n.status === 'REWORK_IN_PROGRESS').length

  const columns = [
    { key: 'ncrNumber', header: 'NCR 번호', render: (r: Ncr) => (
      <span className="font-mono text-[11px]">{r.ncrNumber}</span>
    )},
    { key: 'workOrder', header: 'WO / 품목', render: (r: Ncr) => (
      <div>
        <div className="font-mono text-[11px]">{r.workOrder?.woNumber ?? '-'}</div>
        <div className="text-[10px] text-gray-400">{r.workOrder?.item.name}</div>
        {r.operation && <div className="text-[10px] text-gray-600">{r.operation.routingStep?.operationName ?? ("공정 " + r.operation.sequence)}</div>}
      </div>
    )},
    { key: 'defectType', header: '유형', render: (r: Ncr) => (
      <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
        {DEFECT_TYPE_LABEL[r.defectType]}
      </span>
    )},
    { key: 'defectQty', header: '불량수량', render: (r: Ncr) => (
      <span className="font-semibold text-red-600 text-[11px]">{r.defectQty}</span>
    )},
    { key: 'disposition', header: '처리방향', render: (r: Ncr) => (
      <span className="text-[10px]">{DISPOSITION_LABEL[r.disposition]}</span>
    )},
    { key: 'status', header: '상태', render: (r: Ncr) => <StatusBadge status={r.status} /> },
    { key: 'createdAt', header: '등록일시', render: (r: Ncr) => (
      <span className="text-[10px] text-gray-400">{fmt(r.createdAt)}</span>
    )},
    { key: 'actions', header: '', render: (r: Ncr) => (
      <div className="flex gap-1">
        {r.status !== 'CLOSED' && r.status !== 'SCRAPPED' && (
          <button disabled={!canWrite} onClick={e => { e.stopPropagation(); setCloseTarget(r) }}
            className="text-[10px] px-2 py-1 rounded border border-green-300 text-green-700 hover:bg-green-50">
            종결
          </button>
        )}
      </div>
    )},
  ]

  return (
    <div className="flex h-full overflow-hidden">

      {/* ── 좌측: 목록 ───────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-white border-b border-gray-200 px-4 py-3 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              <span className="text-[13px] font-semibold text-gray-800">{reworkOnly ? '재작업 의뢰' : 'NCR / 부적합 관리'}</span>
              {openCount > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{openCount}</span>
              )}
            </div>
            <div className="flex gap-2">
              <button onClick={refresh} disabled={loading}
                className="text-[11px] px-3 py-1.5 rounded border border-gray-300 text-gray-600 hover:bg-gray-50 flex items-center gap-1">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 새로고침
              </button>
              <button disabled={!canWrite} onClick={() => setShowCreate(true)}
                className="text-[11px] px-3 py-1.5 rounded bg-red-600 text-white hover:bg-red-700 flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> {reworkOnly ? '재작업 의뢰 등록' : 'NCR 등록'}
              </button>
            </div>
          </div>

          {/* KPI 배지 */}
          <div className="flex gap-2 flex-wrap text-[10px]">
            <span className="text-gray-400">총 {total}건</span>
            {openCount > 0 && <span className="text-red-600 font-semibold">개설 {openCount}건</span>}
            {reworkCount > 0 && <span className="text-yellow-600 font-semibold">재작업중 {reworkCount}건</span>}
          </div>

          {/* 필터 */}
          <div className="flex gap-1 mt-2 flex-wrap">
            {([undefined, 'OPEN', 'REWORK_IN_PROGRESS', 'CLOSED', 'SCRAPPED'] as (NcrStatus | undefined)[]).map(s => (
              <button key={s ?? 'all'} onClick={() => { setStatusFilter(s); setPage(1) }}
                className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
                  statusFilter === s
                    ? 'bg-gray-800 text-white border-gray-800'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}>
                {s ? NCR_STATUS_LABEL[s] : '전체'}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="px-4 py-2 text-[11px] text-red-500 bg-red-50 border-b">{error}</div>
        )}

        <div className="flex-1 overflow-auto">
          <DataTable
            columns={columns}
            data={ncrs}
            rowKey="id"
            loading={loading}
            emptyText="NCR 없음"
            total={total}
            page={page}
            limit={30}
            onPageChange={setPage}
            selectedRowKey={selected?.id}
            onRowClick={r => setSelected(r === selected ? null : r)}
          />
        </div>
      </div>

      {/* ── 우측: 상세 패널 ─────────────────────────────── */}
      {selected && (
        <div className="w-72 border-l border-gray-200 bg-white flex flex-col overflow-y-auto shrink-0">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100">
            <span className="text-[11px] font-semibold text-gray-800">NCR 상세</span>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 space-y-3 text-[11px]">
            <div>
              <div className="text-[10px] text-gray-400">NCR 번호</div>
              <div className="font-mono font-semibold text-gray-800">{selected.ncrNumber}</div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.status} />
              <span className="text-gray-500">{DISPOSITION_LABEL[selected.disposition]}</span>
            </div>
            <div>
              <div className="text-[10px] text-gray-400 mb-0.5">작업지시</div>
              <div className="flex items-center gap-1">
                <Tag className="w-3 h-3 text-gray-400" />
                <span className="font-mono">{selected.workOrder?.woNumber}</span>
              </div>
              <div className="text-gray-400 text-[10px]">{selected.workOrder?.item.name}</div>
              {selected.operation && <div className="text-[10px] text-gray-600">발생 공정: {selected.operation.routingStep?.operationName ?? ("공정 " + selected.operation.sequence)}</div>}
            </div>
            <div>
              <div className="text-[10px] text-gray-400">불량 유형 / 수량</div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="px-1.5 py-0.5 bg-gray-100 rounded text-[10px]">{DEFECT_TYPE_LABEL[selected.defectType]}</span>
                <span className="font-semibold text-red-600">{selected.defectQty}개</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-gray-400">설명</div>
              <div className="text-gray-700 mt-0.5 leading-relaxed">{selected.description}</div>
            </div>
            {selected.reworkWo && (
              <div>
                <div className="text-[10px] text-gray-400 mb-0.5">재작업 WO</div>
                <div className="flex items-center gap-1 text-blue-600">
                  <ArrowRight className="w-3 h-3" />
                  <span className="font-mono">{selected.reworkWo.woNumber}</span>
                  <span className="text-[10px] text-gray-400">[{selected.reworkWo.status}]</span>
                </div>
              </div>
            )}
            {reworkOnly && selected.disposition === 'REWORK' && selected.status === 'OPEN' && !selected.reworkWo && (
              <div className="space-y-2 border-t border-gray-100 pt-2">
                <label className="block text-[10px] text-gray-500">동일 품목 재작업 작업지시 연결</label>
                <select aria-label="재작업 작업지시" value={reworkWoId} onChange={e => setReworkWoId(e.target.value)} disabled={!canWrite || linkBusy} className="w-full rounded border px-2 py-1.5 text-[11px]">
                  <option value="">작업지시 선택…</option>
                  {reworkCandidates.map(wo => <option key={wo.id} value={wo.id}>{wo.woNumber} [{wo.status}]</option>)}
                </select>
                {!reworkCandidates.length && !linkError && <p className="text-[10px] text-gray-500">연결 가능한 동일 품목 작업지시가 없습니다.</p>}
                {linkError && <p role="alert" className="text-[10px] text-red-600">{linkError}</p>}
                <button disabled={!canWrite || !reworkWoId || linkBusy} onClick={linkSelectedRework} className="w-full rounded bg-blue-600 py-1.5 text-[11px] text-white disabled:opacity-50">{linkBusy ? '연결 중…' : '재작업 WO 연결'}</button>
              </div>
            )}
            {selected.closedNote && (
              <div>
                <div className="text-[10px] text-gray-400">종결 메모</div>
                <div className="text-gray-600 mt-0.5">{selected.closedNote}</div>
              </div>
            )}
            <div className="flex items-center gap-2 text-[10px] text-gray-400 pt-1 border-t border-gray-100">
              <Layers className="w-3 h-3" />
              등록 {fmt(selected.createdAt)}
              {selected.closedAt && ` · 종결 ${fmt(selected.closedAt)}`}
            </div>
            {selected.status !== 'CLOSED' && selected.status !== 'SCRAPPED' && (
              <button disabled={!canWrite} onClick={() => setCloseTarget(selected)}
                className="w-full text-[11px] py-1.5 rounded bg-green-600 text-white hover:bg-green-700 flex items-center justify-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" /> NCR 종결
              </button>
            )}
          </div>
        </div>
      )}

      {/* 모달 */}
      {showCreate && canWrite && (
        <CreateNcrModal
          open={showCreate}
          onClose={() => setShowCreate(false)}
          onCreated={refresh}
        />
      )}
      {closeTarget && canWrite && (
        <CloseModal
          ncr={closeTarget}
          onClose={() => setCloseTarget(null)}
          onClosed={() => { refresh(); setSelected(null) }}
        />
      )}
    </div>
  )
}
