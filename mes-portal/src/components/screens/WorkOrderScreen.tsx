// ─────────────────────────────────────────────────────────────
// WorkOrderScreen – 작업지시 조회 & 상태 관리
// ─────────────────────────────────────────────────────────────
'use client'

import { useEffect, useState } from 'react'
import { useWorkOrders } from '@/hooks/useWorkOrders'
import { useAuth } from '@/hooks/useAuth'
import { useItems } from '@/hooks/useItems'
import DataTable, { type ColumnDef } from '@/components/ui/DataTable'
import StatusBadge from '@/components/ui/StatusBadge'
import Modal, { Btn } from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { operationApi, workOrderApi, DESIGN_DEMO_MODE, type WorkOrder, type WoStatus, type Operation, type CreateWorkOrderDto } from '@/lib/api-client'
import { RefreshCw, Plus, ChevronRight, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── 상태 전이 규칙 ─────────────────────────────────────────────
const NEXT_STATUSES: Record<WoStatus, WoStatus[]> = {
  PLANNED:     ['RELEASED', 'CANCELLED'],
  RELEASED:    ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['ON_HOLD', 'COMPLETED'],
  ON_HOLD:     ['IN_PROGRESS', 'CANCELLED'],
  COMPLETED:   ['CLOSED'],
  CLOSED:      [],
  CANCELLED:   [],
}

const STATUS_LABEL: Record<WoStatus, string> = {
  PLANNED:     '계획',
  RELEASED:    '지시',
  IN_PROGRESS: '진행중',
  ON_HOLD:     '보류',
  COMPLETED:   '완료',
  CLOSED:      '마감',
  CANCELLED:   '취소',
}

// ── 우선순위 표시 ─────────────────────────────────────────────
function PriorityBadge({ p }: { p: number }) {
  const cls =
    p <= 2 ? 'bg-red-50 text-red-600 border-red-200' :
    p <= 4 ? 'bg-amber-50 text-amber-600 border-amber-200' :
             'bg-gray-50 text-gray-400 border-gray-200'
  const label = p <= 2 ? `P${p} !!!` : p <= 4 ? `P${p} !` : `P${p}`
  return (
    <span className={cn('text-[10px] border rounded px-1.5 py-0.5 font-mono font-bold', cls)}>
      {label}
    </span>
  )
}

// ── 진척률 바 ─────────────────────────────────────────────────
function ProgressBar({ completed, planned }: { completed: number; planned: number }) {
  const pct = planned > 0 ? Math.min(Math.round((completed / planned) * 100), 100) : 0
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1 bg-gray-100 rounded-full h-1.5 w-16">
        <div
          className={cn('h-full rounded-full transition-all', pct >= 100 ? 'bg-green-500' : 'bg-blue-500')}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[11px] text-gray-500 w-8 text-right">{pct}%</span>
    </div>
  )
}

// ── 칼럼 정의 ─────────────────────────────────────────────────
function buildColumns(
  onSelect: (wo: WorkOrder) => void,
  onQuickStatus: (wo: WorkOrder, s: WoStatus) => void,
  canChange: boolean,
): ColumnDef<WorkOrder>[] {
  return [
    {
      key: 'woNumber', header: 'WO 번호', sortable: true, width: 'w-36',
      render: wo => (
        <button
          className="text-blue-600 hover:text-blue-700 font-mono text-[11px] hover:underline"
          onClick={e => { e.stopPropagation(); onSelect(wo) }}
        >
          {wo.woNumber}
        </button>
      ),
    },
    {
      key: 'status', header: '상태', width: 'w-24',
      render: wo => <StatusBadge status={wo.status} dot />,
    },
    {
      key: 'item', header: '품목', sortable: true,
      render: wo => (
        <div>
          <div className="font-medium text-gray-800">{wo.item.name}</div>
          <div className="text-[10px] text-gray-400 font-mono">{wo.item.itemCode}</div>
        </div>
      ),
    },
    {
      key: 'progress', header: '진척', width: 'w-36',
      render: wo => (
        <div>
          <div className="text-[11px] text-gray-500 mb-0.5">
            {Number(wo.completedQty)}/{Number(wo.plannedQty)} {wo.item.unit}
          </div>
          <ProgressBar completed={Number(wo.completedQty)} planned={Number(wo.plannedQty)} />
        </div>
      ),
    },
    {
      key: 'plannedStart', header: '계획일', sortable: true, width: 'w-36',
      render: wo => (
        <div className="text-[11px]">
          <div>{wo.plannedStart.slice(0, 10)}</div>
          <div className="text-gray-400">~ {wo.plannedEnd.slice(0, 10)}</div>
        </div>
      ),
    },
    {
      key: 'priority', header: '우선', width: 'w-16', sortable: true,
      render: wo => <PriorityBadge p={wo.priority} />,
    },
    {
      key: 'lotNo', header: 'LOT No.', width: 'w-28',
      render: wo => (
        <span className="font-mono text-[11px] text-gray-500">{wo.lotNo ?? '-'}</span>
      ),
    },
    {
      key: 'actions', header: '',  width: 'w-28',
      render: wo => {
        const nexts = canChange ? NEXT_STATUSES[wo.status] ?? [] : []
        if (nexts.length === 0) return null
        return (
          <div className="flex gap-1" onClick={e => e.stopPropagation()}>
            {nexts.slice(0, 2).map(s => (
              <button
                key={s}
                onClick={() => onQuickStatus(wo, s)}
                className={cn(
                  'text-[10px] px-1.5 py-0.5 rounded border font-medium transition-colors',
                  s === 'CANCELLED'
                    ? 'border-red-200 text-red-600 hover:bg-red-50'
                    : 'border-blue-200 text-blue-600 hover:bg-blue-50'
                )}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
            <button
              onClick={() => onSelect(wo)}
              className="text-gray-400 hover:text-gray-600 ml-0.5"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      },
    },
  ]
}

// ── 작업지시 생성 폼 ──────────────────────────────────────────
function CreateWoModal({ onClose, onCreate }: { onClose: () => void; onCreate: (dto: CreateWorkOrderDto) => Promise<void> }) {
  const { data: items, total: itemTotal, page: itemPage, setPage: setItemPage, setFilter: setItemFilter, loading: itemsLoading, error: itemsError } = useItems({ limit: 100 })
  const [itemSearch, setItemSearch] = useState('')
  const [selectedItem, setSelectedItem] = useState<(typeof items)[number] | null>(null)
  const itemPages = Math.max(1, Math.ceil(itemTotal / 100))

  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    itemId:       '',
    plannedQty:   '100',
    plannedStart: today,
    plannedEnd:   new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
    priority:     '5',
    lotNo:        '',
    note:         '',
  })
  const [busy, setBusy] = useState(false)
  const [err,  setErr]  = useState('')

  const set = (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(p => ({ ...p, [k]: e.target.value }))

  async function handleSubmit() {
    if (!form.itemId)       { setErr('품목을 선택하세요.'); return }
    if (!form.plannedQty || Number(form.plannedQty) <= 0) { setErr('계획수량을 입력하세요.'); return }
    if (!form.plannedStart) { setErr('계획 시작일을 입력하세요.'); return }
    if (!form.plannedEnd)   { setErr('계획 종료일을 입력하세요.'); return }

    setBusy(true); setErr('')
    try {
      await onCreate({
        itemId:       form.itemId,
        plannedQty:   Number(form.plannedQty),
        plannedStart: new Date(form.plannedStart).toISOString(),
        plannedEnd:   new Date(form.plannedEnd).toISOString(),
        priority:     Number(form.priority),
        lotNo:        form.lotNo || undefined,
        note:         form.note  || undefined,
      })
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : '생성 실패')
    } finally {
      setBusy(false)
    }
  }

  const Label = ({ text, req }: { text: string; req?: boolean }) => (
    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
      {text} {req && <span className="text-red-500">*</span>}
    </label>
  )

  return (
    <div className="space-y-3">
      {/* 품목 선택 */}
      <div>
        <Label text="품목" req />
        <input aria-label="작업지시 품목 검색" value={itemSearch} onChange={e => { setItemSearch(e.target.value); setItemFilter({ search: e.target.value.trim() || undefined }) }} placeholder="품목 코드 또는 명칭 검색" className="w-full mb-1 border border-gray-300 rounded px-3 py-1.5 text-[12px]" />
        {itemsError && <p role="alert" className="text-[11px] text-red-600">{itemsError}</p>}
        {itemsLoading ? (
          <div className="text-[12px] text-gray-400 py-1">품목 불러오는 중…</div>
        ) : (
          <select
            aria-label="작업지시 품목 선택"
            value={form.itemId}
            onChange={e => { setForm(p => ({ ...p, itemId: e.target.value })); setSelectedItem(items.find(i => i.id === e.target.value) ?? selectedItem) }}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400 bg-white"
          >
            <option value="">품목 선택…</option>
            {[...(selectedItem && !items.some(i => i.id === selectedItem.id) ? [selectedItem] : []), ...items]
              .filter(i => i.isActive && (['PRODUCT','SEMI_PRODUCT','COMPONENT'].includes(i.itemType)))
              .map(i => (
                <option key={i.id} value={i.id}>
                  [{i.itemCode}] {i.name} ({i.unit})
                </option>
              ))
            }
          </select>
        )}
        <div className="flex items-center justify-between mt-1 text-[11px]">
          <span>품목 {itemPage}/{itemPages} · 총 {itemTotal}건</span>
          <span className="flex gap-1"><button type="button" disabled={itemsLoading || itemPage <= 1} onClick={() => setItemPage(Math.max(1, itemPage - 1))}>이전 품목</button><button type="button" disabled={itemsLoading || itemPage >= itemPages} onClick={() => setItemPage(itemPage + 1)}>다음 품목</button></span>
        </div>
      </div>

      {/* 계획수량 + 우선순위 */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label text="계획수량" req />
          <input
            type="number" min="1" value={form.plannedQty} onChange={set('plannedQty')}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400"
          />
        </div>
        <div>
          <Label text="우선순위 (1=최고, 9=최저)" />
          <select value={form.priority} onChange={set('priority')}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400 bg-white">
            {[1,2,3,4,5,6,7,8,9].map(p => (
              <option key={p} value={p}>P{p}{p<=2?' !!!' : p<=4?' !' : ''}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 계획 기간 */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label text="계획 시작일" req />
          <input type="date" value={form.plannedStart} onChange={set('plannedStart')}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400"
          />
        </div>
        <div>
          <Label text="계획 종료일" req />
          <input type="date" value={form.plannedEnd} onChange={set('plannedEnd')}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400"
          />
        </div>
      </div>

      {/* LOT 번호 */}
      <div>
        <Label text="LOT 번호 (선택 — 미입력 시 자동생성)" />
        <input
          type="text" value={form.lotNo} onChange={set('lotNo')}
          placeholder="예: LOT-20240621-001"
          className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400"
        />
      </div>

      {/* 비고 */}
      <div>
        <Label text="비고" />
        <textarea value={form.note} onChange={set('note')} rows={2}
          placeholder="작업 지시 관련 메모…"
          className="w-full border border-gray-300 rounded px-3 py-2 text-[12px] resize-none focus:outline-none focus:border-blue-400"
        />
      </div>

      {err && (
        <div className="flex items-center gap-1.5 text-[12px] text-red-600">
          <AlertCircle className="w-3.5 h-3.5" /> {err}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="secondary" onClick={onClose}>취소</Btn>
        <Btn onClick={handleSubmit} disabled={busy}>
          {busy ? '생성 중…' : <><Plus className="w-3.5 h-3.5" /> 작업지시 생성</>}
        </Btn>
      </div>
    </div>
  )
}

// ── 상세 패널 (WorkOrder 공정 목록) ───────────────────────────
function WoDetailPanel({
  wo, onClose, onStatusChanged, canChange,
}: {
  wo: WorkOrder
  canChange: boolean
  onClose: () => void
  onStatusChanged: () => void
}) {
  const [ops,     setOps]     = useState<Operation[]>([])
  const [loading, setLoading] = useState(true)
  const [confirm, setConfirm] = useState<{ status: WoStatus; label: string } | null>(null)
  const [busy,    setBusy]    = useState(false)
  const [err,     setErr]     = useState<string | null>(null)

  // 선택한 작업지시의 공정만 표시
  useEffect(() => {
    let cancelled = false
    operationApi.listByWorkOrder(wo.id)
      .then(data => { if (!cancelled) setOps(data) })
      .catch(() => { if (!cancelled) setOps([]) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [wo.id])

  const nexts = canChange ? NEXT_STATUSES[wo.status] ?? [] : []

  async function doChangeStatus() {
    if (!confirm || !canChange) return
    setBusy(true); setErr(null)
    try {
      await workOrderApi.changeStatus(wo.id, confirm.status)
      onStatusChanged()
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : '상태 변경 실패')
    } finally {
      setBusy(false); setConfirm(null)
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* 헤더 */}
      <div className="flex items-start justify-between p-4 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[13px] font-bold text-gray-800">{wo.woNumber}</span>
            <StatusBadge status={wo.status} dot />
          </div>
          <div className="text-[12px] text-gray-500 mt-0.5">
            {wo.item.name} ({wo.item.itemCode}) · LOT: {wo.lotNo ?? '-'}
          </div>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-[18px] leading-none">✕</button>
      </div>

      {/* KPI 요약 */}
      <div className="grid grid-cols-3 gap-2 p-4 border-b border-gray-100">
        {[
          { label: '계획수량', value: `${Number(wo.plannedQty)} ${wo.item.unit}` },
          { label: '완료수량', value: `${Number(wo.completedQty)} ${wo.item.unit}`, cls: 'text-green-700' },
          { label: '불량수량', value: `${Number(wo.defectQty)} ${wo.item.unit}`, cls: 'text-red-600' },
        ].map(it => (
          <div key={it.label} className="bg-gray-50 rounded p-2 text-center">
            <div className="text-[10px] text-gray-400">{it.label}</div>
            <div className={cn('text-[14px] font-bold text-gray-800', it.cls)}>{it.value}</div>
          </div>
        ))}
      </div>

      {/* 공정 목록 */}
      <div className="flex-1 overflow-y-auto p-4">
        <h4 className="text-[11px] font-semibold text-gray-500 uppercase mb-2">공정 목록</h4>
        {loading ? (
          <div className="text-[12px] text-gray-400 text-center py-4">불러오는 중…</div>
        ) : ops.length === 0 ? (
          <div className="text-[12px] text-gray-400 text-center py-4">{DESIGN_DEMO_MODE ? '등록된 샘플 공정이 없습니다.' : '공정 없음 (RELEASED 후 생성)'}</div>
        ) : (
          <div className="space-y-1.5">
            {ops.map(op => (
              <div key={op.id} className="flex items-center gap-2 py-1.5 px-2 rounded border border-gray-100 bg-white hover:border-gray-200">
                <div className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500 shrink-0">
                  {op.sequence}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-medium text-gray-700 truncate">
                    {op.routingStep?.operationName ?? `공정 ${op.sequence}`}
                  </div>
                  {op.workCenter && (
                    <div className="text-[10px] text-gray-400">{op.workCenter.name}</div>
                  )}
                </div>
                <StatusBadge status={op.status} size="xs" />
                {op.machine && (
                  <span className="text-[10px] text-gray-400 font-mono">{op.machine.machineCode}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 상태 변경 버튼 */}
      {nexts.length > 0 && (
        <div className="px-4 py-3 border-t border-gray-200 flex gap-2 flex-wrap">
          {err && (
            <div className="w-full text-[11px] text-red-600 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {err}
            </div>
          )}
          {nexts.map(s => (
            <Btn
              key={s}
              variant={s === 'CANCELLED' ? 'danger' : 'primary'}
              size="sm"
              onClick={() => setConfirm({ status: s, label: STATUS_LABEL[s] })}
            >
              → {STATUS_LABEL[s]}
            </Btn>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={doChangeStatus}
        title="상태 변경"
        message={`"${wo.woNumber}" 을 "${confirm?.label ?? ''}" 상태로 변경하시겠습니까?`}
        variant={confirm?.status === 'CANCELLED' ? 'danger' : 'info'}
        loading={busy}
        confirmLabel={confirm?.label ?? '확인'}
      />
    </div>
  )
}

// ── 필터 바 ───────────────────────────────────────────────────
const STATUS_FILTERS: { label: string; value: WoStatus | '' }[] = [
  { label: '전체',   value: '' },
  { label: '계획',   value: 'PLANNED' },
  { label: '지시',   value: 'RELEASED' },
  { label: '진행중', value: 'IN_PROGRESS' },
  { label: '보류',   value: 'ON_HOLD' },
  { label: '완료',   value: 'COMPLETED' },
  { label: '취소',   value: 'CANCELLED' },
]

// ── 메인 컴포넌트 ─────────────────────────────────────────────
export default function WorkOrderScreen() {
  const { can } = useAuth()
  const canChange = !DESIGN_DEMO_MODE && can('wo:*')
  const [statusFilter, setStatusFilter] = useState<WoStatus | ''>('')
  const [selectedWo,   setSelectedWo]   = useState<WorkOrder | null>(null)
  const [createOpen,   setCreateOpen]   = useState(false)
  const [confirmState, setConfirmState] = useState<{
    wo: WorkOrder; status: WoStatus
  } | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, total, page, loading, error, setPage, setFilter, refresh, changeStatus, create } =
    useWorkOrders({ limit: 20 })

  function handleFilterChange(s: WoStatus | '') {
    setStatusFilter(s)
    setFilter({ status: s || undefined })
  }

  const columns = buildColumns(
    setSelectedWo,
    (wo, status) => { if (canChange) setConfirmState({ wo, status }) },
    canChange,
  )

  const [statusError, setStatusError] = useState<string | null>(null)

  async function doQuickStatus() {
    if (!confirmState || !canChange) return
    setBusy(true); setStatusError(null)
    try {
      await changeStatus(confirmState.wo.id, confirmState.status)
    } catch (e) {
      setStatusError(`${confirmState.wo.woNumber}: ${e instanceof Error ? e.message : '상태 변경 실패'}`)
    } finally {
      setBusy(false)
      setConfirmState(null)
    }
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden">

      {/* ── 목록 패널 ── */}
      <div className={cn(
        'flex flex-col flex-1 min-w-0 transition-all',
        selectedWo ? 'max-w-[calc(100%-360px)]' : 'w-full'
      )}>
        {/* 툴바 */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
          <h2 className="text-[13px] font-bold text-gray-800">작업지시 조회</h2>
          {DESIGN_DEMO_MODE && <span className="text-[11px] text-blue-700">데모 데이터 · 조회 전용</span>}
          <div className="flex-1" />

          {/* 상태 필터 탭 */}
          <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
            {STATUS_FILTERS.map(f => (
              <button
                key={f.value}
                onClick={() => handleFilterChange(f.value)}
                className={cn(
                  'text-[11px] px-2.5 py-1 rounded font-medium transition-colors',
                  statusFilter === f.value
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            onClick={refresh}
            className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
            title="새로고침"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
          <Btn size="xs" onClick={() => setCreateOpen(true)} disabled={!canChange}>
            <Plus className="w-3 h-3" /> 작업지시 생성
          </Btn>
        </div>

        {/* 에러 */}
        {(statusError || error) && (
          <div role="alert" className="m-4 p-3 bg-red-50 border border-red-200 rounded text-[12px] text-red-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {statusError || error}
          </div>
        )}

        {/* 테이블 */}
        <div className="flex-1 overflow-hidden p-4">
          <DataTable
            columns={columns}
            data={data}
            rowKey={wo => wo.id}
            loading={loading}
            total={total}
            page={page}
            limit={20}
            onPageChange={setPage}
            onRowClick={setSelectedWo}
            emptyText="조건에 맞는 작업지시가 없습니다."
            className="h-full"
          />
        </div>
      </div>

      {/* ── 상세 패널 (슬라이드 in) ── */}
      {selectedWo && (
        <div className="w-[360px] shrink-0 border-l border-gray-200 bg-white overflow-hidden flex flex-col">
          <WoDetailPanel
            key={selectedWo.id}
              wo={selectedWo}
            canChange={canChange}
            onClose={() => setSelectedWo(null)}
            onStatusChanged={refresh}
          />
        </div>
      )}

      {/* 퀵 상태 변경 확인 */}
      <ConfirmDialog
        open={canChange && !!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={doQuickStatus}
        title="상태 변경"
        message={confirmState
          ? `"${confirmState.wo.woNumber}"을 "${STATUS_LABEL[confirmState.status]}"로 변경할까요?`
          : ''
        }
        variant={confirmState?.status === 'CANCELLED' ? 'danger' : 'info'}
        loading={busy}
        confirmLabel={confirmState ? STATUS_LABEL[confirmState.status] : '확인'}
      />

      {/* 작업지시 생성 모달 */}
      <Modal open={canChange && createOpen} onClose={() => setCreateOpen(false)} title="작업지시 생성" size="md">
        <CreateWoModal onClose={() => setCreateOpen(false)} onCreate={async (dto) => { if (!canChange) throw new Error('작업지시 변경 권한이 없습니다.'); await create(dto) }} />
      </Modal>
    </div>
  )
}
