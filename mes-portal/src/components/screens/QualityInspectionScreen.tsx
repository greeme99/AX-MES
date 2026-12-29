// ─────────────────────────────────────────────────────────────
// QualityInspectionScreen – 공정품질 검사 (합/불 판정)
// Step 2-A: Operation 단위 검사 결과 등록 + 현황 조회
// ─────────────────────────────────────────────────────────────
'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { useInspections } from '@/hooks/useInspections'
import { useAuth } from '@/hooks/useAuth'
import { useWorkOrders }  from '@/hooks/useWorkOrders'
import {
  inspectionApi,
  type Inspection, type CreateInspectionDto,
  type QualityResult, type InspectionType,
  workOrderApi, type WorkOrder,
} from '@/lib/api-client'
import { operationApi, type Operation } from '@/lib/api-client'
import Modal, { Btn } from '@/components/ui/Modal'
import {
  ClipboardCheck, Plus, RefreshCw, Search,
  CheckCircle, XCircle, AlertCircle, TrendingUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ── 결과 뱃지 ────────────────────────────────────────────────
const RESULT_MAP: Record<QualityResult, { label: string; cls: string }> = {
  PASS:        { label: '합격',      cls: 'bg-green-100 text-green-700 border-green-200' },
  FAIL:        { label: '불합격',    cls: 'bg-red-100   text-red-700   border-red-200'   },
  CONDITIONAL: { label: '조건부합격', cls: 'bg-amber-100 text-amber-700 border-amber-200' },
}

const TYPE_LABEL: Record<InspectionType, string> = {
  INCOMING:   '수입검사',
  IN_PROCESS: '공정검사',
  FINAL:      '최종검사',
  OUTGOING:   '출하검사',
}

function ResultBadge({ result }: { result: QualityResult }) {
  const { label, cls } = RESULT_MAP[result]
  return (
    <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded border', cls)}>
      {label}
    </span>
  )
}

// ── KPI 요약 카드 ────────────────────────────────────────────
function KpiCard({ label, value, sub, color, icon: Icon }: {
  label: string; value: number | string; sub?: string
  color: string; icon: React.ElementType
}) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 flex items-center gap-3">
      <div className={cn('w-9 h-9 rounded-full flex items-center justify-center shrink-0', color)}>
        <Icon className="w-4 h-4 text-white" />
      </div>
      <div>
        <div className="text-[10px] text-gray-400">{label}</div>
        <div className="text-[18px] font-bold text-gray-800 leading-tight">{value}</div>
        {sub && <div className="text-[10px] text-gray-400">{sub}</div>}
      </div>
    </div>
  )
}

// ── 검사 등록 모달 ────────────────────────────────────────────
function InspectionFormModal({
  workOrderId,
  defaultInspectionType,
  onSubmit,
  onClose,
}: {
  workOrderId: string
  defaultInspectionType?: InspectionType
  onSubmit:    (dto: CreateInspectionDto) => Promise<void>
  onClose:     () => void
}) {
  const [operations, setOperations] = useState<Operation[]>([])
  const [form, setForm] = useState<CreateInspectionDto>({
    operationId:    '',
    inspectionType: defaultInspectionType ?? 'IN_PROCESS',
    inspectedQty:   0,
    passQty:        0,
    failQty:        0,
    result:         'PASS',
    note:           '',
  })
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState<string | null>(null)
  const [operationCode, setOperationCode] = useState('')
  const [operationMessage, setOperationMessage] = useState('')

  useEffect(() => {
    if (!workOrderId) return
    let cancelled = false
    operationApi.listByWorkOrder(workOrderId)
      .then(rows => { if (!cancelled) setOperations(rows) })
      .catch(() => { if (!cancelled) setErr('검사 공정을 불러오지 못했습니다.') })
    return () => { cancelled = true }
  }, [workOrderId])

  const scanOperation = () => {
    const code = operationCode.trim()
    if (!code) { setOperationMessage('공정 코드를 입력하세요.'); return }
    const matches = operations.filter(op => op.routingStep?.operationCode === code)
    if (matches.length !== 1) {
      setOperationMessage(matches.length
        ? `${code}: 동일 코드 공정이 ${matches.length}건입니다. 목록에서 순서를 확인해 선택하세요.`
        : `${code}: 선택한 작업지시에 없는 공정 코드입니다.`)
      return
    }
    setForm(prev => ({ ...prev, operationId: matches[0].id }))
    setErr(null)
    setOperationMessage(`${code} / SEQ ${matches[0].sequence} 검사 공정 선택됨`)
  }

  // passQty 변경 시 result 자동 판정
  const handleQtyChange = (key: 'inspectedQty' | 'passQty', val: number) => {
    setForm(prev => {
      const next = { ...prev, [key]: val }
      const inspected = key === 'inspectedQty' ? val : prev.inspectedQty
      const pass      = key === 'passQty'      ? val : prev.passQty
      const fail      = Math.max(0, Math.round(inspected * 1000) - Math.round(pass * 1000)) / 1000
      const result: QualityResult =
        pass >= inspected ? 'PASS' :
        pass === 0        ? 'FAIL' : 'CONDITIONAL'
      return { ...next, failQty: fail, result }
    })
  }

  const handleSubmit = async () => {
    if (!form.operationId) { setErr('공정을 선택하세요.'); return }
    if (form.inspectedQty <= 0) { setErr('검사수량을 입력하세요.'); return }
    const validQuantity = (q: number) => Number.isFinite(q) && q >= 0 &&
      q <= 999999999999.999 && Number(q.toFixed(3)) === q
    if (!validQuantity(form.inspectedQty) || !validQuantity(form.passQty)) {
      setErr('검사수량과 합격수량은 0 이상, 소수점 이하 최대 3자리여야 합니다.'); return
    }
    if (form.passQty > form.inspectedQty) { setErr('합격수량은 검사수량을 초과할 수 없습니다.'); return }
    const failQty = (Math.round(form.inspectedQty * 1000) - Math.round(form.passQty * 1000)) / 1000
    try {
      setSaving(true); setErr(null)
      await onSubmit({ ...form, failQty })
      onClose()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : '저장 실패')
    } finally {
      setSaving(false)
    }
  }

  const passRate = form.inspectedQty > 0
    ? Math.round((form.passQty / form.inspectedQty) * 100) : 0

  return (
    <Modal
      open
      title="검사 결과 등록"
      onClose={onClose}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={saving}>취소</Btn>
          <Btn variant="primary"   onClick={handleSubmit} disabled={saving}>
            {saving ? '저장 중…' : '판정 등록'}
          </Btn>
        </>
      }
    >
      <div className="space-y-4 min-w-[440px]">
        {err && (
          <div className="text-[12px] text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{err}</div>
        )}

        {/* 공정 선택 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            검사 공정 <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-2 mb-2">
            <input aria-label="검사 공정 코드 바코드" value={operationCode}
              onChange={e => setOperationCode(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scanOperation() } }}
              placeholder="공정 코드 스캔"
              className="flex-1 rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-focus-ring)]" />
            <button type="button" onClick={scanOperation}
              className="rounded border border-[var(--color-border)] px-3 py-2 text-[var(--color-action)] hover:bg-[var(--color-bg-hover)]">대조</button>
          </div>
          {operationMessage && <p role="status" className="mb-2 text-[var(--color-text-secondary)]">{operationMessage}</p>}
          <select
            value={form.operationId}
            onChange={e => { setForm(p => ({ ...p, operationId: e.target.value })); setOperationMessage('') }}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
          >
            <option value="">-- 공정 선택 --</option>
            {operations.map(op => (
              <option key={op.id} value={op.id}>
                #{op.sequence} {op.routingStep?.operationCode ?? '코드 없음'} · {op.routingStep?.operationName ?? `공정 ${op.sequence}`}
                {op.status === 'COMPLETED' ? ' ✓' : op.status === 'IN_PROGRESS' ? ' ▶' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* 검사 유형 */}
        {!defaultInspectionType && <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">검사 유형</label>
          <div className="flex gap-2 flex-wrap">
            {(Object.keys(TYPE_LABEL) as InspectionType[]).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setForm(p => ({ ...p, inspectionType: t }))}
                className={cn(
                  'text-[11px] px-2.5 py-1 rounded border transition-colors',
                  form.inspectionType === t
                    ? 'bg-blue-500 text-white border-blue-500'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-blue-300'
                )}
              >
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>}

        {/* 수량 입력 */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              검사수량 <span className="text-red-500">*</span>
            </label>
            <input
              type="number" min={0} step="0.001"
              value={form.inspectedQty || ''}
              onChange={e => handleQtyChange('inspectedQty', Number(e.target.value))}
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              합격수량 <span className="text-red-500">*</span>
            </label>
            <input
              type="number" min={0} step="0.001" max={form.inspectedQty}
              value={form.passQty || ''}
              onChange={e => handleQtyChange('passQty', Number(e.target.value))}
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
            />
          </div>
        </div>

        {/* 자동 계산 결과 */}
        <div className={cn(
          'rounded-lg border p-3 flex items-center justify-between',
          form.result === 'PASS'        ? 'border-green-200 bg-green-50' :
          form.result === 'FAIL'        ? 'border-red-200   bg-red-50'   :
          'border-amber-200 bg-amber-50'
        )}>
          <div className="text-[12px] text-gray-600">
            불합격: <strong>{form.failQty}개</strong> · 합격률: <strong>{passRate}%</strong>
          </div>
          <ResultBadge result={form.result} />
        </div>

        {/* 수동 판정 오버라이드 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            판정 결과 (자동 계산 / 수동 변경 가능)
          </label>
          <div className="flex gap-2">
            {(Object.keys(RESULT_MAP) as QualityResult[]).map(r => (
              <button
                key={r}
                type="button"
                onClick={() => setForm(p => ({ ...p, result: r }))}
                className={cn(
                  'flex-1 py-1.5 rounded border text-[11px] font-semibold transition-colors',
                  form.result === r
                    ? RESULT_MAP[r].cls + ' border-current'
                    : 'bg-white text-gray-400 border-gray-200 hover:border-gray-400'
                )}
              >
                {RESULT_MAP[r].label}
              </button>
            ))}
          </div>
        </div>

        {/* 비고 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">비고 / 불량 사유</label>
          <textarea
            rows={2}
            value={form.note ?? ''}
            onChange={e => setForm(p => ({ ...p, note: e.target.value }))}
            placeholder="불량 내용, 처리 방법 등"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] resize-none outline-none focus:border-blue-400"
          />
        </div>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────────────────────────
// 메인 화면
// ─────────────────────────────────────────────────────────────
export default function QualityInspectionScreen({ inspectionType }: { inspectionType?: InspectionType } = {}) {
  const { can } = useAuth()
  const canWrite = !DESIGN_DEMO_MODE && can('quality:*')
  const { data: workOrders } = useWorkOrders({ limit: 50 })
  const [woFilter,     setWoFilter]     = useState('')
  const [resultFilter, setResultFilter] = useState<QualityResult | ''>('')
  const [formOpen,     setFormOpen]     = useState(false)
  const [scanText,     setScanText]     = useState('')
  const [scanMessage,  setScanMessage]  = useState('')
  const [scanBusy,     setScanBusy]     = useState(false)
  const [scannedWo,    setScannedWo]    = useState<WorkOrder | null>(null)
  const scanEpoch = useRef(0)

  useEffect(() => () => { scanEpoch.current++ }, [])

  const scanWorkOrder = async () => {
    const woNumber = scanText.trim()
    const epoch = ++scanEpoch.current
    if (!woNumber) { setScanMessage('작업지시 번호를 입력하세요.'); return }
    setScanBusy(true); setScanMessage('')
    try {
      const wo = await workOrderApi.findByNumber(woNumber)
      if (epoch !== scanEpoch.current) return
      setScannedWo(wo); setWoFilter(wo.id)
      setScanMessage(`${wo.woNumber} 선택됨`)
    } catch (error) {
      if (epoch !== scanEpoch.current) return
      setScanMessage(error instanceof Error ? `조회 실패: ${error.message}` : '작업지시를 찾을 수 없습니다.')
    } finally {
      if (epoch === scanEpoch.current) setScanBusy(false)
    }
  }

  const { data, total, page, loading, error, setPage, setFilter, refresh, create }
    = useInspections(20)

  // WO / result 필터 변경 시 hook 갱신
  useEffect(() => {
    setFilter({
      workOrderId: woFilter   || undefined,
      result:      (resultFilter as QualityResult) || undefined,
      inspectionType,
    })
  }, [woFilter, resultFilter, setFilter])

  const handleCreate = async (dto: CreateInspectionDto) => {
    if (!canWrite || !woFilter) throw new Error('검사 등록 권한 또는 작업지시 선택이 필요합니다.')
    await create(dto)
  }

  // KPI 집계
  const total_    = total
  const passed    = data.filter(i => i.result === 'PASS').length
  const failed    = data.filter(i => i.result === 'FAIL').length
  const passRate  = data.length > 0 ? Math.round((passed / data.length) * 100) : 0
  const totalPages = Math.max(1, Math.ceil(total / 20))

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">

      {/* ── 헤더 ── */}
      <div className="flex items-center gap-3 px-4 py-2.5 bg-white border-b border-gray-200 shrink-0">
        <ClipboardCheck className="w-4 h-4 text-blue-600" />
        <h2 className="text-[13px] font-bold text-gray-800">{inspectionType === 'OUTGOING' ? '출하검사 실시' : '공정품질 검사'}</h2>
        <span className="text-[10px] text-gray-400">총 {total_}건</span>
        <div className="flex-1" />
        <button onClick={refresh} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
        {canWrite && !woFilter && <span className="text-[10px] text-gray-500">작업지시를 먼저 선택하세요.</span>}
        <Btn variant="primary" disabled={!canWrite || !woFilter} onClick={() => { if (canWrite && woFilter) setFormOpen(true) }}>
          <Plus className="w-3.5 h-3.5" /> 검사 등록
        </Btn>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* ── KPI 카드 ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiCard label="총 검사건수"  value={total_}   color="bg-blue-500"   icon={ClipboardCheck} />
          <KpiCard label="현재 페이지 합격" value={passed}   color="bg-green-500"  icon={CheckCircle}    sub={`합격률 ${passRate}%`} />
          <KpiCard label="현재 페이지 불합격" value={failed}   color="bg-red-500"    icon={XCircle}        />
          <KpiCard label="현재 페이지 합격률" value={`${passRate}%`} color={passRate >= 95 ? 'bg-green-500' : passRate >= 80 ? 'bg-amber-500' : 'bg-red-500'} icon={TrendingUp} />
        </div>

        {/* ── 필터 ── */}
        <div className="flex items-center gap-3 bg-white rounded-lg border border-gray-200 px-4 py-2.5">
          <Search className="w-3.5 h-3.5 text-gray-400" />

          <div className="flex flex-col gap-1">
            <div className="flex gap-1">
              <input aria-label="검사 작업지시 바코드" value={scanText} onChange={e => setScanText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void scanWorkOrder() } }}
                placeholder="WO 번호 스캔" className="border border-gray-200 rounded px-2 py-1 text-[12px] w-40" />
              <button type="button" onClick={() => void scanWorkOrder()} disabled={scanBusy}
                className="border border-gray-200 rounded px-2 text-[11px] disabled:opacity-50">조회</button>
            </div>
            {scanMessage && <span role="status" className="text-[10px] text-gray-600">{scanMessage}</span>}
          </div>

          {/* WO 필터 */}
          <select
            value={woFilter}
            onChange={e => { scanEpoch.current++; setScanBusy(false); setScanMessage(''); setWoFilter(e.target.value) }}
            className="border border-gray-200 rounded px-2 py-1 text-[12px] outline-none focus:border-blue-300 min-w-[180px]"
          >
            <option value="">전체 작업지시</option>
            {scannedWo && !workOrders.some(wo => wo.id === scannedWo.id) &&
              <option value={scannedWo.id}>{scannedWo.woNumber} – {scannedWo.item.name}</option>}
            {workOrders.map(wo => (
              <option key={wo.id} value={wo.id}>
                {wo.woNumber} – {wo.item.name}
              </option>
            ))}
          </select>

          {/* 결과 필터 */}
          <div className="flex gap-1.5">
            {([['', '전체'], ['PASS', '합격'], ['FAIL', '불합격'], ['CONDITIONAL', '조건부']] as const).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setResultFilter(val as QualityResult | '')}
                className={cn(
                  'text-[11px] px-2.5 py-1 rounded border transition-colors',
                  resultFilter === val
                    ? 'bg-blue-500 text-white border-blue-500'
                    : 'bg-white text-gray-500 border-gray-200 hover:border-blue-300'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── 검사 목록 ── */}
        {error && (
          <div className="text-[12px] text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-gray-400 text-[12px] gap-2">
              <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              불러오는 중…
            </div>
          ) : data.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-400">
              <ClipboardCheck className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-[13px]">등록된 검사 결과가 없습니다.</p>
              <p className="text-[11px] mt-1">상단 [검사 등록] 버튼으로 공정검사 결과를 입력하세요.</p>
            </div>
          ) : (
            <>
              <table className="w-full text-[12px]">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {['WO번호', '품목', '공정', '검사유형', '검사수량', '합격', '불합격', '합격률', '판정', '일시', '비고'].map(h => (
                      <th key={h} className="px-3 py-2 text-left text-[11px] font-semibold text-gray-600 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.map(ins => {
                    const inspected = Number(ins.inspectedQty)
                    const pass      = Number(ins.passQty)
                    const rate      = inspected > 0 ? Math.round((pass / inspected) * 100) : 0
                    return (
                      <tr key={ins.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="px-3 py-2 font-mono text-[11px] text-blue-600">
                          {ins.operation?.workOrder?.woNumber ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-gray-700">
                          {ins.operation?.workOrder?.item?.name ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-gray-600">
                          {ins.operation?.routingStep?.operationName
                            ?? `공정 ${ins.operation?.sequence ?? '?'}`}
                        </td>
                        <td className="px-3 py-2">
                          <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
                            {TYPE_LABEL[ins.inspectionType]}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-gray-700">{inspected.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right text-green-600 font-medium">{pass.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right text-red-500">{Number(ins.failQty).toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">
                          <span className={cn('font-semibold', rate >= 95 ? 'text-green-600' : rate >= 80 ? 'text-amber-500' : 'text-red-500')}>
                            {rate}%
                          </span>
                        </td>
                        <td className="px-3 py-2"><ResultBadge result={ins.result} /></td>
                        <td className="px-3 py-2 text-gray-400 text-[10px] whitespace-nowrap">
                          {new Date(ins.inspectedAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="px-3 py-2 text-gray-400 max-w-[120px] truncate text-[10px]">
                          {ins.note ?? ''}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              {/* 페이지네이션 */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-2 border-t border-gray-100">
                  <span className="text-[11px] text-gray-400">
                    총 {total}건 · {page}/{totalPages} 페이지
                  </span>
                  <div className="flex gap-1">
                    <button disabled={page <= 1} onClick={() => setPage(page - 1)}
                      className="px-2 py-1 rounded border text-[11px] disabled:opacity-30 hover:bg-gray-50">
                      이전
                    </button>
                    <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}
                      className="px-2 py-1 rounded border text-[11px] disabled:opacity-30 hover:bg-gray-50">
                      다음
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── 검사 등록 모달 ── */}
      {formOpen && canWrite && woFilter && (
        <InspectionFormModal
          workOrderId={woFilter}
          onSubmit={handleCreate}
          defaultInspectionType={inspectionType}
          onClose={() => setFormOpen(false)}
        />
      )}
    </div>
  )
}
