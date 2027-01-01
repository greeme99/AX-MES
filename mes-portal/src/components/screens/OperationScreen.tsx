// ─────────────────────────────────────────────────────────────
// OperationScreen – 공정실적 입력
// ─────────────────────────────────────────────────────────────
'use client'

import { ApiError, DESIGN_DEMO_MODE } from '@/lib/api-client'

import { useState, useRef, useEffect, type FormEvent } from 'react'
import { useWorkOrders } from '@/hooks/useWorkOrders'
import { useAuth } from '@/hooks/useAuth'
import { useOperations } from '@/hooks/useOperations'
import StatusBadge from '@/components/ui/StatusBadge'
import Modal, { Btn } from '@/components/ui/Modal'
import { workOrderApi, badgeApi, type WorkOrder, type Operation, type OpStatus } from '@/lib/api-client'
import { type ReportResultDto } from '@/lib/api-client'
import { Search, RefreshCw, ClipboardCheck, AlertCircle, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── 상태 전이 ─────────────────────────────────────────────────
const OP_NEXT: Record<OpStatus, OpStatus[]> = {
  WAITING:     ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED:   [],
  SKIPPED:     [],
  ON_HOLD:     ['IN_PROGRESS'],
}
const OP_LABEL: Record<OpStatus, string> = {
  WAITING:     '대기',
  IN_PROGRESS: '진행중',
  COMPLETED:   '완료',
  SKIPPED:     '스킵',
  ON_HOLD:     '보류',
}

// ── 실적 보고 폼 ─────────────────────────────────────────────
type PendingReport = { submissionKey: string; badgeProof: string; payload: { goodQty: number; defectQty: number; defectCode?: string } }
const pendingReportStorageKey = (operationId: string) => `ax-mes:pending-production-result:${operationId}`
function readPendingReport(operationId: string): PendingReport | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(pendingReportStorageKey(operationId))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<PendingReport>
    if (typeof value.submissionKey !== 'string' || typeof value.badgeProof !== 'string' || !value.payload || !Number.isInteger(value.payload.goodQty) || !Number.isInteger(value.payload.defectQty)) return null
    return value as PendingReport
  } catch { return null }
}

function ResultForm({
  op, onSubmit, onClose,
}: {
  op: Operation
  onSubmit: (dto: ReportResultDto) => Promise<void>
  onClose: () => void
}) {
  const [pending, setPending] = useState<PendingReport | null>(() => readPendingReport(op.id))
  const [goodQty,    setGoodQty]    = useState(() => String(readPendingReport(op.id)?.payload.goodQty ?? Number(op.plannedQty)))
  const [defectQty,  setDefectQty]  = useState(() => String(readPendingReport(op.id)?.payload.defectQty ?? 0))
  const [reason,     setReason]     = useState(() => readPendingReport(op.id)?.payload.defectCode ?? '')
  const [busy,       setBusy]       = useState(false)
  const [err,        setErr]        = useState('')
  const [employeeNo, setEmployeeNo] = useState('')
  const [pin, setPin] = useState('')
  const [newPin, setNewPin] = useState('')

  async function changePin() {
    if (!employeeNo.trim() || !pin || !newPin) { setErr('사번·임시 PIN·새 PIN을 입력하세요.'); return }
    setBusy(true); setErr('')
    try {
      await badgeApi.change(employeeNo.trim(), pin, newPin)
      setPin(newPin); setNewPin('')
      setErr('개인 PIN으로 변경했습니다. 실적 보고를 다시 누르세요.')
    } catch (e) { setErr(e instanceof Error ? e.message : 'PIN 변경 실패') }
    finally { setBusy(false) }
  }

  async function handleSubmit() {
    const g = Number(goodQty)
    const d = Number(defectQty)
    if (isNaN(g) || g < 0) { setErr('양품 수량을 올바르게 입력하세요.'); return }
    if (isNaN(d) || d < 0) { setErr('불량 수량을 올바르게 입력하세요.'); return }
    setBusy(true); setErr('')
    const payload = { goodQty: g, defectQty: d, defectCode: reason || undefined }
    let intent = pending
    if (intent && (intent.payload.goodQty !== payload.goodQty || intent.payload.defectQty !== payload.defectQty || intent.payload.defectCode !== payload.defectCode)) {
      setErr('응답이 확인되지 않은 이전 제출이 있습니다. 저장된 같은 내용으로 다시 시도하거나 나중에 확인하세요.')
      setBusy(false); return
    }
    try {
      if (!intent) {
        if (!employeeNo.trim() || !pin) throw new Error('개인 배지 사번과 PIN을 입력하세요.')
        const verified = await badgeApi.verify(employeeNo.trim(), pin, op.id)
        intent = { submissionKey: window.crypto.randomUUID(), badgeProof: verified.proof, payload }
        setPin('')
        try { window.sessionStorage.setItem(pendingReportStorageKey(op.id), JSON.stringify(intent)) } catch { /* keep the id in component state for this mounted retry */ }
        setPending(intent)
      }
      await onSubmit({ ...payload, submissionKey: intent.submissionKey, badgeProof: intent.badgeProof })
      try { window.sessionStorage.removeItem(pendingReportStorageKey(op.id)) } catch { /* no persistent entry */ }
      setPending(null)
      onClose()
    } catch (e) {
      if (e instanceof ApiError && [400, 403, 409, 422].includes(e.status)) {
        try { window.sessionStorage.removeItem(pendingReportStorageKey(op.id)) } catch { /* unavailable */ }
        setPending(null)
      }
      setErr(e instanceof Error ? e.message : '보고 실패')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="bg-gray-50 rounded p-3 text-[12px] space-y-1">
        <div><span className="text-gray-400">공정:</span> <span className="font-medium">{op.routingStep?.operationName ?? `공정 ${op.sequence}`}</span> <span className="font-mono text-gray-500">{op.routingStep?.operationCode ?? '코드 없음'} / SEQ {op.sequence}</span></div>
        <div><span className="text-gray-400">계획수량:</span> {Number(op.plannedQty)} EA</div>
      </div>

      {pending && <div role="status" className="rounded border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">이전 제출 응답을 확인하지 못했습니다. 같은 제출 식별키와 내용으로 재시도합니다.</div>}

      <div className="grid grid-cols-2 gap-2">
        <label className="text-[var(--color-text-secondary)]">개인 배지 사번
          <input aria-label="개인 배지 사번" value={employeeNo} onChange={e => setEmployeeNo(e.target.value)} disabled={!!pending}
            autoComplete="off" className="mt-1 w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-[var(--color-text-primary)]" />
        </label>
        <label className="text-[var(--color-text-secondary)]">개인 PIN
          <input aria-label="개인 PIN" type="password" value={pin} onChange={e => setPin(e.target.value)} disabled={!!pending}
            autoComplete="off" inputMode="numeric" className="mt-1 w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-[var(--color-text-primary)]" />
        </label>
      </div>
      {!pending && <div className="flex gap-2">
        <input aria-label="새 개인 PIN" type="password" value={newPin} onChange={e => setNewPin(e.target.value)}
          autoComplete="off" inputMode="numeric" placeholder="임시 PIN 변경 시 새 PIN"
          className="flex-1 rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-[var(--color-text-primary)]" />
        <button type="button" onClick={() => void changePin()} disabled={busy || DESIGN_DEMO_MODE}
          className="rounded border border-[var(--color-border)] px-3 text-[var(--color-action)] disabled:opacity-50">PIN 변경</button>
      </div>}

      <div>
        <label className="block text-[11px] font-semibold text-gray-600 mb-1">양품 수량 *</label>
        <input
          type="number" min="0"
          value={goodQty}
          onChange={e => setGoodQty(e.target.value)} disabled={!!pending}
          className="w-full border border-gray-300 rounded px-3 py-2 text-[13px] focus:outline-none focus:border-blue-400"
        />
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-gray-600 mb-1">불량 수량</label>
        <input
          type="number" min="0"
          value={defectQty}
          onChange={e => setDefectQty(e.target.value)} disabled={!!pending}
          className="w-full border border-gray-300 rounded px-3 py-2 text-[13px] focus:outline-none focus:border-blue-400"
        />
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-gray-600 mb-1">불량 원인 (선택)</label>
        <select
          value={reason}
          onChange={e => setReason(e.target.value)} disabled={!!pending}
          className="w-full border border-gray-300 rounded px-3 py-2 text-[12px] focus:outline-none focus:border-blue-400 bg-white"
        >
          <option value="">선택안함</option>
          <option value="SOLDER">솔더 불량</option>
          <option value="COMPONENT">부품 불량</option>
          <option value="PROCESS">공정 불량</option>
          <option value="VISUAL">외관 불량</option>
          <option value="FUNC_TEST">기능 불량</option>
          <option value="OTHER">기타</option>
        </select>
      </div>

      {err && (
        <div className="flex items-center gap-1.5 text-[12px] text-red-600">
          <AlertCircle className="w-3.5 h-3.5" /> {err}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="secondary" onClick={onClose}>취소</Btn>
        <Btn onClick={handleSubmit} disabled={busy || DESIGN_DEMO_MODE}>
          {busy ? '보고 중…' : <><ClipboardCheck className="w-3.5 h-3.5" /> 실적 보고</>}
        </Btn>
      </div>
    </div>
  )
}

// ── 공정 카드 ─────────────────────────────────────────────────
function OpCard({
  op, onStatusChange, onReport, canStatus, canReport,
}: {
  op: Operation
  canStatus: boolean
  canReport: boolean
  onStatusChange: (id: string, status: OpStatus) => Promise<void>
  onReport:       (op: Operation) => void
}) {
  const [busy, setBusy] = useState(false)
  const nexts = OP_NEXT[op.status] ?? []

  async function handleStatus(s: OpStatus) {
    if (!canStatus) return
    setBusy(true)
    try { await onStatusChange(op.id, s) }
    finally { setBusy(false) }
  }

  // List API exposes only the latest three result rows. Use DB cumulative quantities.
  const totalGood   = Number(op.actualQty)
  const totalDefect = Number(op.defectQty)
  const machineEvidence = op.machine && (
    !op.machine.isActive ? '비활성 설비' :
    op.machine.statusHistory?.length > 1 ? '상태 기록 충돌 — 확인 필요' :
    op.machine.statusHistory?.length === 1
      ? ({ RUNNING: '가동 기록', IDLE: '대기 기록', DOWN: '고장 기록', PM: '보전 기록', SETUP: '셋업 기록' } as Record<string, string>)[op.machine.statusHistory[0].status] ?? '상태 확인 필요'
      : '현재 상태 기록 없음 — 확인 필요'
  )

  return (
    <div className={cn(
      'border rounded-lg p-3 bg-white transition-all',
      op.status === 'IN_PROGRESS' ? 'border-blue-300 shadow-sm' :
      op.status === 'COMPLETED'   ? 'border-green-200 bg-green-50/30' :
      op.status === 'SKIPPED'     ? 'border-gray-100 opacity-50' :
      'border-gray-200'
    )}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <div className={cn(
            'w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0',
            op.status === 'COMPLETED'   ? 'bg-green-500 text-white' :
            op.status === 'IN_PROGRESS' ? 'bg-blue-500 text-white' :
            'bg-gray-200 text-gray-600'
          )}>
            {op.sequence}
          </div>
          <div>
            <div className="text-[12px] font-semibold text-gray-800">
              {op.routingStep?.operationName ?? `공정 ${op.sequence}`}
            </div>
            <div className="text-[10px] font-mono text-gray-500">{op.routingStep?.operationCode ?? '코드 없음'} / SEQ {op.sequence}</div>
            {op.workCenter && (
              <div className="text-[10px] text-gray-400">{op.workCenter.name}</div>
            )}
          </div>
        </div>
        <StatusBadge status={op.status} size="xs" dot />
      </div>

      {/* 실적 수치 */}
      <div className="grid grid-cols-3 gap-2 mb-2 text-center">
        {[
          { label: '계획', value: Number(op.plannedQty), cls: 'text-gray-700' },
          { label: '양품', value: totalGood,             cls: 'text-green-700' },
          { label: '불량', value: totalDefect,           cls: totalDefect > 0 ? 'text-red-600' : 'text-gray-400' },
        ].map(it => (
          <div key={it.label} className="bg-gray-50 rounded p-1.5">
            <div className="text-[9px] text-gray-400">{it.label}</div>
            <div className={cn('text-[13px] font-bold', it.cls)}>{it.value}</div>
          </div>
        ))}
      </div>

      {op.machine && (
        <div className="text-[10px] text-gray-600 mb-2" role="status">
          설비: {op.machine.name} ({op.machine.machineCode}) · {machineEvidence}
          <span className="block text-gray-400">MES 상태 기록 기준 · 실물 설비 인터락 아님</span>
        </div>
      )}

      {/* 액션 */}
      {(nexts.length > 0 || op.status === 'IN_PROGRESS') && (
        <div className="flex gap-1.5 flex-wrap">
          {nexts.map(s => (
            <Btn key={s} size="xs" onClick={() => handleStatus(s)} disabled={busy || !canStatus}>
              {OP_LABEL[s]}
            </Btn>
          ))}
          {op.status === 'IN_PROGRESS' && (
            <Btn size="xs" variant="secondary" disabled={!canReport} onClick={() => { if (canReport) onReport(op) }}>
              <ClipboardCheck className="w-3 h-3" /> 실적입력
            </Btn>
          )}
        </div>
      )}
    </div>
  )
}

// ── WO 선택 드롭다운 ──────────────────────────────────────────
function WoSelector({
  selected, onSelect,
}: {
  selected: WorkOrder | null
  onSelect: (wo: WorkOrder) => void
}) {
  const [open,   setOpen]   = useState(false)
  const [search, setSearch] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const active = useWorkOrders({ status: 'IN_PROGRESS', limit: 30 })
  const released = useWorkOrders({ status: 'RELEASED', limit: 30 })
  const data = [...active.data, ...released.data]
  const loading = active.loading || released.loading
  const loadError = active.error || released.error

  useEffect(() => {
    const timer = window.setTimeout(() => {
      active.setFilter({ search: search.trim() })
      released.setFilter({ search: search.trim() })
    }, 200)
    return () => window.clearTimeout(timer)
  }, [search, active.setFilter, released.setFilter])

  function handleSearch(v: string) {
    setSearch(v)
  }

  const filtered = data.filter(wo =>
    !search ||
    wo.woNumber.toLowerCase().includes(search.toLowerCase()) ||
    wo.item.name.toLowerCase().includes(search.toLowerCase()) ||
    wo.item.itemCode.toLowerCase().includes(search.toLowerCase()) ||
    wo.lotNo?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="relative">
      <button
        onClick={() => { setOpen(o => !o); setTimeout(() => inputRef.current?.focus(), 50) }}
        className="flex items-center gap-2 border border-gray-300 rounded px-3 py-1.5 text-[12px] bg-white hover:border-blue-400 min-w-[200px]"
      >
        {selected ? (
          <span className="font-medium text-gray-800">{selected.woNumber}</span>
        ) : (
          <span className="text-gray-400">작업지시 선택…</span>
        )}
        <ChevronDown className="w-3.5 h-3.5 ml-auto text-gray-400" />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-80 bg-white border border-gray-200 rounded shadow-lg z-20">
          <div className="p-2 border-b border-gray-100">
            <div className="flex items-center gap-1.5 border border-gray-200 rounded px-2 py-1">
              <Search className="w-3 h-3 text-gray-400" />
              <input
                ref={inputRef}
                value={search}
                onChange={e => handleSearch(e.target.value)}
                placeholder="WO번호 또는 품목명…"
                className="flex-1 text-[12px] outline-none"
              />
            </div>
          </div>
          <div className="max-h-60 overflow-y-auto py-1">
            {!loading && !loadError && active.total + released.total > data.length && (
              <p className="px-3 py-2 text-[11px] text-amber-800 bg-amber-50" role="status">
                검색 결과 {active.total + released.total}건 중 {data.length}건 표시. 번호를 더 입력하면 서버에서 다시 찾습니다.
              </p>
            )}
            {loading ? (
              <div className="px-3 py-4 text-[12px] text-gray-400 text-center">불러오는 중…</div>
            ) : loadError ? (
              <div className="px-3 py-4 text-[12px] text-red-600 text-center">{loadError}</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-4 text-[12px] text-gray-400 text-center">지시 또는 진행 중인 작업지시 없음</div>
            ) : (
              filtered.map(wo => (
                <button
                  key={wo.id}
                  onClick={() => { onSelect(wo); setOpen(false); setSearch('') }}
                  className="w-full text-left px-3 py-2 hover:bg-blue-50 text-[12px]"
                >
                  <div className="font-medium text-gray-800">{wo.woNumber}</div>
                  <div className="text-[10px] text-gray-400">{wo.item.name} · {Number(wo.completedQty)}/{Number(wo.plannedQty)} {wo.item.unit}</div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────
export default function OperationScreen() {
  const { can } = useAuth()
  const canStatus = !DESIGN_DEMO_MODE && can('op:*')
  const canReport = !DESIGN_DEMO_MODE && can('op:result')
  const [selectedWo,    setSelectedWo]    = useState<WorkOrder | null>(null)
  const [reportTarget,  setReportTarget]  = useState<Operation | null>(null)
  const [scanText, setScanText] = useState('')
  const [scanBusy, setScanBusy] = useState(false)
  const [scanMessage, setScanMessage] = useState('')
  const [scanIsError, setScanIsError] = useState(false)
  const scanRef = useRef<HTMLInputElement>(null)
  const scanEpoch = useRef(0)
  const [stepScanText, setStepScanText] = useState('')
  const [stepMessage, setStepMessage] = useState('')
  const [stepError, setStepError] = useState(false)
  const [selectedOperationId, setSelectedOperationId] = useState<string | null>(null)
  const stepScanRef = useRef<HTMLInputElement>(null)

  const { data: ops, loading, error, refresh, changeStatus, reportResult } =
    useOperations(selectedWo?.id ?? null)

  async function handleReport(dto: ReportResultDto) {
    if (!reportTarget || !canReport) return
    await reportResult(reportTarget.id, dto)
  }

  async function handleScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const number = scanText.trim()
    if (!number) { setScanIsError(true); setScanMessage('작업지시 번호를 스캔하거나 입력하세요.'); scanRef.current?.focus(); return }
    const epoch = ++scanEpoch.current
    setScanBusy(true); setScanIsError(false); setScanMessage('조회 중…')
    try {
      const wo = await workOrderApi.findByNumber(number)
      if (epoch !== scanEpoch.current) return
      if (wo.status !== 'RELEASED' && wo.status !== 'IN_PROGRESS') {
        setScanIsError(true)
        setScanMessage(`${wo.woNumber}: 실적 입력 대상 상태가 아닙니다 (${wo.status}).`)
        return
      }
      setSelectedWo(wo)
      setSelectedOperationId(null); setStepMessage(''); setStepScanText('')
      setScanText('')
      setScanMessage(`${wo.woNumber} 선택됨`)
    } catch (error) {
      if (epoch !== scanEpoch.current) return
      setScanIsError(true)
      setScanMessage(error instanceof Error ? error.message : '작업지시 조회에 실패했습니다.')
    } finally {
      if (epoch === scanEpoch.current) { setScanBusy(false); scanRef.current?.focus() }
    }
  }

  function handleStepScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = stepScanText.trim()
    if (!selectedWo || loading || error || !code) {
      setStepError(true); setStepMessage(!code ? '공정 코드를 스캔하거나 입력하세요.' : '작업지시의 공정 목록을 확인하세요.')
      stepScanRef.current?.focus(); return
    }
    const matches = ops.filter(op => op.routingStep?.operationCode === code)
    if (matches.length !== 1) {
      setStepError(true)
      setStepMessage(matches.length ? `${code}: 동일 코드 공정이 ${matches.length}건입니다. 순서를 확인하고 목록에서 직접 선택하세요.` : `${code}: 선택한 작업지시에 없는 공정 코드입니다.`)
      stepScanRef.current?.focus(); return
    }
    const step = matches[0]
    setSelectedOperationId(step.id); setStepError(false)
    setStepMessage(`${code} / SEQ ${step.sequence} 공정 확인됨`)
    setStepScanText(''); stepScanRef.current?.focus()
  }

  const visibleOps = selectedOperationId ? ops.filter(op => op.id === selectedOperationId) : ops

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* 툴바 */}
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
        <h2 className="text-[13px] font-bold text-gray-800">공정실적 입력</h2>
        <form onSubmit={handleScan} className="flex items-center gap-2" role="search" aria-label="작업지시 스캔">
          <input
            ref={scanRef}
            aria-label="작업지시 바코드"
            value={scanText}
            onChange={event => { scanEpoch.current++; setScanBusy(false); setScanIsError(false); setScanText(event.target.value); setScanMessage('') }}
            placeholder="WO 번호 스캔 후 Enter"
            autoComplete="off"
            className="min-h-14 w-56 rounded-lg border-2 border-blue-400 bg-white px-3 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button type="submit" className="min-h-14 rounded-lg bg-blue-700 px-5 text-base font-semibold text-white disabled:opacity-60" disabled={scanBusy}>조회</button>
        </form>
        <WoSelector selected={selectedWo} onSelect={wo => { scanEpoch.current++; setScanBusy(false); setScanIsError(false); setSelectedWo(wo); setScanMessage(''); setSelectedOperationId(null); setStepMessage(''); setStepScanText('') }} />
        {selectedWo && (
          <>
            <StatusBadge status={selectedWo.status} size="xs" dot />
            <span className="text-[12px] text-gray-500">{selectedWo.item.name}</span>
          </>
        )}
        <div className="flex-1" />
        {selectedWo && (
          <button onClick={refresh} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
        )}
      </div>

      {scanMessage && <p role="status" aria-live="polite" className={cn('border-b px-4 py-2 text-sm font-medium', scanIsError ? 'border-red-200 bg-red-50 text-red-900' : 'border-blue-200 bg-blue-50 text-blue-900')}>{scanMessage}</p>}
      {selectedWo && <div className="flex flex-wrap items-center gap-2 border-b bg-white px-4 py-2">
        <form onSubmit={handleStepScan} role="search" aria-label="공정 코드 대조" className="flex items-center gap-2">
          <input ref={stepScanRef} aria-label="공정 코드 바코드" value={stepScanText}
            onChange={e => { setStepScanText(e.target.value); setStepError(false); setStepMessage('') }}
            placeholder="공정 코드 스캔 후 Enter" autoComplete="off"
            className="min-h-14 w-56 rounded-lg border-2 border-blue-400 px-3 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600" />
          <button type="submit" disabled={loading || !!error} className="min-h-14 rounded-lg bg-blue-700 px-5 text-base font-semibold text-white disabled:opacity-60">공정 확인</button>
        </form>
        {selectedOperationId && <button type="button" onClick={() => { setSelectedOperationId(null); setStepMessage('') }} className="min-h-11 rounded border px-3 text-sm">전체 공정</button>}
        <span className="text-xs text-gray-500">선택한 작업지시의 공정만 대조합니다. 상태·실적은 자동 변경되지 않습니다.</span>
      </div>}
      {stepMessage && <p role="status" aria-live="polite" className={cn('border-b px-4 py-2 text-sm font-medium', stepError ? 'border-red-200 bg-red-50 text-red-900' : 'border-blue-200 bg-blue-50 text-blue-900')}>{stepMessage}</p>}

      {/* 콘텐츠 */}
      <div className="flex-1 overflow-y-auto p-4">
        {!selectedWo ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-400">
            <ClipboardCheck className="w-12 h-12 mb-3 opacity-30" />
            <p className="text-[13px]">작업지시를 선택하면 공정 목록이 표시됩니다.</p>
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 text-[12px] text-red-600 bg-red-50 border border-red-200 rounded p-3">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center h-32 text-gray-400 text-[12px] gap-2">
            <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            공정 목록 불러오는 중…
          </div>
        ) : ops.length === 0 ? (
          <div className="text-center text-gray-400 text-[12px] mt-16">
            공정이 없습니다. (RELEASED 상태에서 자동 생성됩니다)
          </div>
        ) : visibleOps.length === 0 ? (
          <div role="alert" className="text-center text-red-700 text-sm mt-16">확인한 공정이 현재 작업지시에 없습니다. 전체 공정을 다시 조회하세요.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {visibleOps.map(op => (
              <OpCard
                key={op.id}
                op={op}
                canStatus={canStatus}
                canReport={canReport}
                onStatusChange={changeStatus}
                onReport={setReportTarget}
              />
            ))}
          </div>
        )}
      </div>

      {/* 실적 보고 모달 */}
      <Modal
        open={canReport && !!reportTarget}
        onClose={() => setReportTarget(null)}
        title="생산 실적 보고"
        size="sm"
      >
        {reportTarget && (
          <ResultForm
            op={reportTarget}
            onSubmit={handleReport}
            onClose={() => setReportTarget(null)}
          />
        )}
      </Modal>
    </div>
  )
}
