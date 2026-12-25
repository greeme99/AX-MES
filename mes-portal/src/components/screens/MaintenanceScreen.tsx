'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
// ─────────────────────────────────────────────────────────────
// Step 3-A: 유지보수 관리 (PM) 화면
// 설비별 PM 요청 목록 + 등록 + 상태전이(REQUESTED→IN_PROGRESS→COMPLETED)
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback, useRef } from 'react'
import {
  maintenanceApi,
  machineApi,
  type MaintenanceRequest,
  type MaintenanceSummary,
  type MaintenanceStatus,
  type MaintenanceType,
  type MaintenancePriority,
  type CreateMaintenanceDto,
  type UpdateMaintenanceDto,
  type Machine,
} from '@/lib/api-client'
import { Wrench, RefreshCw, Plus, X, ChevronDown, ChevronRight } from 'lucide-react'

// ── 상수 ─────────────────────────────────────────────────────

const TYPE_LABEL: Record<MaintenanceType, string> = {
  PREVENTIVE: '예방 PM',
  CORRECTIVE: '사후 수리',
  PREDICTIVE: '예지 보전',
  INSPECTION: '정기 점검',
}

const PRIORITY_COLOR: Record<MaintenancePriority, string> = {
  CRITICAL: 'bg-red-100 text-red-700 border-red-200',
  HIGH:     'bg-orange-100 text-orange-700 border-orange-200',
  MEDIUM:   'bg-yellow-100 text-yellow-700 border-yellow-200',
  LOW:      'bg-gray-100 text-gray-500 border-gray-200',
}

const STATUS_COLOR: Record<MaintenanceStatus, string> = {
  REQUESTED:   'bg-blue-50 text-blue-700 border-blue-200',
  IN_PROGRESS: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  ON_HOLD:     'bg-orange-50 text-orange-700 border-orange-200',
  COMPLETED:   'bg-green-50 text-green-700 border-green-200',
  CANCELLED:   'bg-gray-100 text-gray-400 border-gray-200',
}

const STATUS_LABEL: Record<MaintenanceStatus, string> = {
  REQUESTED:   '요청됨',
  IN_PROGRESS: '작업 중',
  ON_HOLD:     '대기',
  COMPLETED:   '완료',
  CANCELLED:   '취소',
}

// 상태 전이 다음 액션
const NEXT_ACTION: Partial<Record<MaintenanceStatus, { label: string; next: MaintenanceStatus }>> = {
  REQUESTED:   { label: '작업 시작', next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: '완료 처리', next: 'COMPLETED'   },
  ON_HOLD:     { label: '재개',      next: 'IN_PROGRESS' },
}

const PM_PAGE_SIZE = 50
const MACHINE_PAGE_SIZE = 50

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

// ── PM 행 (확장 가능) ─────────────────────────────────────────
function PmRow({
  pm,
  onStatusChange,
}: {
  pm: MaintenanceRequest
  onStatusChange: (id: string, dto: UpdateMaintenanceDto) => Promise<void>
}) {
  const [expanded, setExpanded] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [completeForm, setCompleteForm] = useState({ workContent: '', partsUsed: '', downtime: '' })
  const nextAction = NEXT_ACTION[pm.status]

  async function handleNext() {
    if (!nextAction) return
    if (nextAction.next === 'COMPLETED') {
      setCompleting(true)
      setExpanded(true)
      return
    }
    await onStatusChange(pm.id, { status: nextAction.next })
  }

  async function handleComplete() {
    await onStatusChange(pm.id, {
      status:      'COMPLETED',
      workContent: completeForm.workContent || undefined,
      partsUsed:   completeForm.partsUsed   || undefined,
      downtime:    completeForm.downtime ? parseInt(completeForm.downtime) : undefined,
    })
    setCompleting(false)
  }

  return (
    <>
      <tr
        className={`border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors ${
          pm.priority === 'CRITICAL' ? 'bg-red-50/20' : ''
        }`}
        onClick={() => setExpanded(!expanded)}
      >
        <td className="px-3 py-2.5 text-[11px]">
          <div className="flex items-center gap-1">
            {expanded ? <ChevronDown size={11} className="text-gray-400" /> : <ChevronRight size={11} className="text-gray-400" />}
            <span className="font-mono text-gray-600">{pm.pmNumber}</span>
          </div>
        </td>
        <td className="px-3 py-2.5 text-[11px] text-gray-800 font-medium">{pm.title}</td>
        <td className="px-3 py-2.5 text-[11px] text-gray-500">
          {pm.machine.name}
          <span className="text-gray-300 ml-1 font-mono">[{pm.machine.machineCode}]</span>
        </td>
        <td className="px-3 py-2.5">
          <span className="text-[10px] px-1.5 py-0.5 rounded border font-medium bg-gray-50 text-gray-600 border-gray-200">
            {TYPE_LABEL[pm.maintenanceType]}
          </span>
        </td>
        <td className="px-3 py-2.5">
          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${PRIORITY_COLOR[pm.priority]}`}>
            {pm.priority}
          </span>
        </td>
        <td className="px-3 py-2.5">
          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${STATUS_COLOR[pm.status]}`}>
            {STATUS_LABEL[pm.status]}
          </span>
        </td>
        <td className="px-3 py-2.5 text-[11px] text-gray-400">
          {pm.scheduledAt ? new Date(pm.scheduledAt).toLocaleDateString('ko-KR') : '—'}
        </td>
        <td className="px-3 py-2.5 text-[11px] text-gray-500">{pm.assignedTo ?? '—'}</td>
        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
          {nextAction && !completing && (
            <button
              disabled={DESIGN_DEMO_MODE} onClick={handleNext}
              className="px-2 py-0.5 text-[10px] rounded bg-blue-500 text-white hover:bg-blue-600"
            >
              {nextAction.label}
            </button>
          )}
        </td>
      </tr>

      {/* 확장 패널 */}
      {expanded && (
        <tr className="bg-gray-50/60">
          <td colSpan={9} className="px-6 py-3">
            <div className="grid grid-cols-2 gap-4 text-[11px]">
              <div>
                {pm.symptom    && <p className="mb-1"><span className="text-gray-400 mr-2">이상 증상:</span>{pm.symptom}</p>}
                {pm.description && <p className="mb-1"><span className="text-gray-400 mr-2">작업 내용:</span>{pm.description}</p>}
                {pm.workContent && <p className="mb-1"><span className="text-gray-400 mr-2">실제 처리:</span>{pm.workContent}</p>}
                {pm.partsUsed  && <p className="mb-1"><span className="text-gray-400 mr-2">사용 부품:</span>{pm.partsUsed}</p>}
                {pm.autoGenerated && <p className="text-orange-500 text-[10px]">⚡ 설비 DOWN 알람에 의해 자동 생성됨</p>}
              </div>
              <div>
                {pm.startedAt   && <p className="mb-1"><span className="text-gray-400 mr-2">시작:</span>{new Date(pm.startedAt).toLocaleString('ko-KR')}</p>}
                {pm.completedAt && <p className="mb-1"><span className="text-gray-400 mr-2">완료:</span>{new Date(pm.completedAt).toLocaleString('ko-KR')}</p>}
                {pm.downtime    && <p className="mb-1"><span className="text-gray-400 mr-2">다운타임:</span>{pm.downtime}분</p>}
                {pm.cost != null && <p className="mb-1"><span className="text-gray-400 mr-2">비용:</span>₩{Number(pm.cost).toLocaleString()}</p>}
                <p className="text-gray-300 text-[10px] mt-2">{pm.machine.workCenter.name} / 보고: {pm.reportedBy ?? '—'}</p>
              </div>
            </div>

            {/* 완료 처리 폼 */}
            {completing && (
              <div className="mt-3 p-3 bg-white rounded-lg border border-blue-200 space-y-2">
                <p className="text-[11px] font-semibold text-blue-700 mb-2">완료 처리 — 작업 결과 입력</p>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] text-gray-500 mb-0.5">실제 작업 내용</label>
                    <input
                      value={completeForm.workContent}
                      onChange={(e) => setCompleteForm({ ...completeForm, workContent: e.target.value })}
                      className="w-full border border-gray-200 rounded px-2 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-400"
                      placeholder="수행한 작업 요약"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-500 mb-0.5">다운타임 (분)</label>
                    <input
                      type="number"
                      value={completeForm.downtime}
                      onChange={(e) => setCompleteForm({ ...completeForm, downtime: e.target.value })}
                      className="w-full border border-gray-200 rounded px-2 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-400"
                      placeholder="0"
                      min={0}
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[10px] text-gray-500 mb-0.5">사용 부품</label>
                    <input
                      value={completeForm.partsUsed}
                      onChange={(e) => setCompleteForm({ ...completeForm, partsUsed: e.target.value })}
                      className="w-full border border-gray-200 rounded px-2 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-400"
                      placeholder="사용한 부품명 (선택)"
                    />
                  </div>
                </div>
                <div className="flex gap-2 mt-2">
                  <button disabled={DESIGN_DEMO_MODE} onClick={handleComplete} className="px-3 py-1 text-[11px] bg-green-500 text-white rounded hover:bg-green-600">완료 확정</button>
                  <button onClick={() => setCompleting(false)} className="px-3 py-1 text-[11px] bg-gray-100 text-gray-600 rounded hover:bg-gray-200">취소</button>
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  )
}

// ── 등록 모달 ─────────────────────────────────────────────────
function CreateModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: () => void
}) {
  const [form, setForm] = useState<Partial<CreateMaintenanceDto>>({
    maintenanceType: 'CORRECTIVE',
    priority: 'MEDIUM',
  })
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')
  const [machines, setMachines] = useState<Machine[]>([])
  const [machineSearch, setMachineSearch] = useState('')
  const [machinePage, setMachinePage] = useState(1)
  const [machineTotal, setMachineTotal] = useState(0)
  const [machineLoading, setMachineLoading] = useState(false)
  const [selectedMachine, setSelectedMachine] = useState<Machine | null>(null)
  const machineRequest = useRef(0)
  const machinePages = Math.max(1, Math.ceil(machineTotal / MACHINE_PAGE_SIZE))

  useEffect(() => {
    const requestId = ++machineRequest.current
    setMachineLoading(true)
    void machineApi.list({ activeOnly: true, search: machineSearch.trim() || undefined, page: machinePage, limit: MACHINE_PAGE_SIZE })
      .then(result => {
        if (requestId !== machineRequest.current) return
        const rows = result.data
        setMachines(selectedMachine && !rows.some(machine => machine.id === selectedMachine.id)
          ? [selectedMachine, ...rows]
          : rows)
        setMachineTotal(result.total)
      })
      .catch(e => {
        if (requestId === machineRequest.current) setError(e instanceof Error ? e.message : '설비 목록을 불러오지 못했습니다.')
      })
      .finally(() => {
        if (requestId === machineRequest.current) setMachineLoading(false)
      })
  }, [machineSearch, machinePage, selectedMachine])

  async function handleSubmit() {
    if (!form.machineId || !form.title) {
      setError('설비와 제목은 필수입니다.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await maintenanceApi.create(form as CreateMaintenanceDto)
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
      <div className="bg-white rounded-xl shadow-xl w-[480px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 className="text-[13px] font-semibold text-gray-800 flex items-center gap-2">
            <Wrench size={14} className="text-blue-500" /> PM 요청 등록
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {/* 설비 */}
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">설비 *</label>
            <input
              aria-label="PM 설비 검색"
              value={machineSearch}
              onChange={(e) => { setMachineSearch(e.target.value); setMachinePage(1) }}
              placeholder="설비 코드 또는 명칭 검색"
              className="w-full mb-1 border border-gray-200 rounded-lg px-3 py-2 text-[12px]"
            />
            <select
              aria-label="PM 설비 선택"
              value={form.machineId ?? ''}
              onChange={(e) => {
                setForm({ ...form, machineId: e.target.value })
                setSelectedMachine(machines.find(machine => machine.id === e.target.value) ?? selectedMachine)
              }}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <option value="">— 선택 —</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>[{m.machineCode}] {m.name}</option>
              ))}
            </select>
            <div className="flex items-center justify-between mt-1 text-[11px]">
              <span>설비 {machinePage}/{machinePages} · 총 {machineTotal}건</span>
              <span className="flex gap-1">
                <button type="button" disabled={machineLoading || machinePage <= 1} onClick={() => setMachinePage(page => Math.max(1, page - 1))}>이전 설비</button>
                <button type="button" disabled={machineLoading || machinePage >= machinePages} onClick={() => setMachinePage(page => page + 1)}>다음 설비</button>
              </span>
            </div>
          </div>

          {/* 유형 + 우선순위 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1">유형</label>
              <select
                value={form.maintenanceType}
                onChange={(e) => setForm({ ...form, maintenanceType: e.target.value as MaintenanceType })}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="CORRECTIVE">사후 수리</option>
                <option value="PREVENTIVE">예방 PM</option>
                <option value="INSPECTION">정기 점검</option>
                <option value="PREDICTIVE">예지 보전</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1">우선순위</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as MaintenancePriority })}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="CRITICAL">CRITICAL (즉시)</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
          </div>

          {/* 제목 */}
          <div>
            <label htmlFor="pm-title" className="block text-[11px] font-medium text-gray-600 mb-1">작업 제목 *</label>
            <input
              id="pm-title"
              value={form.title ?? ''}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              placeholder="예: 유압 실린더 누유 수리"
            />
          </div>

          {/* 이상 증상 */}
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">이상 증상</label>
            <textarea
              value={form.symptom ?? ''}
              onChange={(e) => setForm({ ...form, symptom: e.target.value })}
              rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
              placeholder="관찰된 이상 증상 또는 결함 내용"
            />
          </div>

          {/* 예정 일시 + 담당자 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1">예정 일시</label>
              <input
                type="datetime-local"
                value={form.scheduledAt ?? ''}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1">담당 정비원</label>
              <input
                value={form.assignedTo ?? ''}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="이름"
              />
            </div>
          </div>

          {error && <p className="text-[11px] text-red-500 bg-red-50 rounded px-3 py-2">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t">
          <button onClick={onClose} className="px-4 py-1.5 text-[12px] text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg">취소</button>
          <button onClick={handleSubmit} disabled={saving || machineLoading || !form.machineId} className="px-4 py-1.5 text-[12px] text-white bg-blue-500 hover:bg-blue-600 disabled:opacity-50 rounded-lg">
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
export default function MaintenanceScreen() {
  const [machines,    setMachines]    = useState<Machine[]>([])
  const [items,       setItems]       = useState<MaintenanceRequest[]>([])
  const [summary,     setSummary]     = useState<MaintenanceSummary | null>(null)
  const [loading,     setLoading]     = useState(false)
  const [listError,   setListError]   = useState('')
  const [total,       setTotal]       = useState(0)
  const [page,        setPage]        = useState(1)
  const [search,      setSearch]      = useState('')
  const [showCreate,  setShowCreate]  = useState(false)
  const [filterStatus, setFilterStatus] = useState<string>('')
  const [filterType,   setFilterType]   = useState<string>('')
  const [filterMachine, setFilterMachine] = useState<string>('')
  const [machineSearch, setMachineSearch] = useState('')
  const [machinePage, setMachinePage] = useState(1)
  const [machineTotal, setMachineTotal] = useState(0)
  const [machineLoading, setMachineLoading] = useState(false)
  const [selectedMachineOption, setSelectedMachineOption] = useState<Machine | null>(null)
  const listRequest = useRef(0)
  const machineListRequest = useRef(0)
  const pageCount = Math.max(1, Math.ceil(total / PM_PAGE_SIZE))
  const machinePageCount = Math.max(1, Math.ceil(machineTotal / MACHINE_PAGE_SIZE))

  useEffect(() => {
    const requestId = ++machineListRequest.current
    setMachineLoading(true)
    void machineApi.list({ activeOnly: true, search: machineSearch.trim() || undefined, page: machinePage, limit: MACHINE_PAGE_SIZE })
      .then(result => {
        if (requestId !== machineListRequest.current) return
        const rows = result.data
        setMachines(selectedMachineOption && !rows.some(machine => machine.id === selectedMachineOption.id)
          ? [selectedMachineOption, ...rows]
          : rows)
        setMachineTotal(result.total)
      })
      .catch(e => {
        if (requestId === machineListRequest.current) setListError(e instanceof Error ? e.message : '설비 목록을 불러오지 못했습니다.')
      })
      .finally(() => {
        if (requestId === machineListRequest.current) setMachineLoading(false)
      })
  }, [machineSearch, machinePage, selectedMachineOption])

  const load = useCallback(async (targetPage = page) => {
    const requestId = ++listRequest.current
    setLoading(true)
    setListError('')
    try {
      const [list, summ] = await Promise.all([
        maintenanceApi.listPage({
          status:    filterStatus    || undefined,
          type:      filterType      || undefined,
          machineId: filterMachine   || undefined,
          search: search.trim() || undefined,
          page: targetPage,
          limit: PM_PAGE_SIZE,
        }),
        maintenanceApi.summary(),
      ])
      if (requestId !== listRequest.current) return
      setItems(list.data)
      setTotal(list.total)
      setSummary(summ)
    } catch (e) {
      if (requestId === listRequest.current) {
        setItems([])
        setTotal(0)
        setListError(e instanceof Error ? e.message : '유지보수 목록을 불러오지 못했습니다.')
      }
    } finally {
      if (requestId === listRequest.current) setLoading(false)
    }
  }, [filterStatus, filterType, filterMachine, search, page])

  useEffect(() => { void load(page) }, [load, page])

  async function handleStatusChange(id: string, dto: UpdateMaintenanceDto) {
    await maintenanceApi.update(id, dto)
    await load(page)
  }

  const criticalCount = items.filter((i) => i.priority === 'CRITICAL' && i.status !== 'COMPLETED' && i.status !== 'CANCELLED').length
  const resetFilters = () => {
    setSearch(''); setFilterStatus(''); setFilterType(''); setFilterMachine(''); setPage(1)
  }

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">

      {/* ── 헤더 툴바 ──────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-100 shrink-0">
        <Wrench size={16} className="text-blue-500 shrink-0" />
        <span className="text-[13px] font-semibold text-gray-700">유지보수 관리 (PM)</span>

        {/* 필터 */}
        <div className="flex items-center gap-2 ml-4">
          <input
            aria-label="PM 검색"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder="PM 번호 또는 제목"
            className="border border-gray-200 rounded-lg px-2 py-1.5 text-[11px] bg-white min-w-[160px]"
          />
          <select
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
            className="border border-gray-200 rounded-lg px-2 py-1.5 text-[11px] bg-white focus:outline-none"
          >
            <option value="">전체 상태</option>
            <option value="REQUESTED">요청됨</option>
            <option value="IN_PROGRESS">작업 중</option>
            <option value="ON_HOLD">대기</option>
            <option value="COMPLETED">완료</option>
            <option value="CANCELLED">취소</option>
          </select>
          <select
            value={filterType}
            onChange={(e) => { setFilterType(e.target.value); setPage(1) }}
            className="border border-gray-200 rounded-lg px-2 py-1.5 text-[11px] bg-white focus:outline-none"
          >
            <option value="">전체 유형</option>
            <option value="CORRECTIVE">사후 수리</option>
            <option value="PREVENTIVE">예방 PM</option>
            <option value="INSPECTION">정기 점검</option>
          </select>
          <div className="flex items-center gap-1">
            <input
              aria-label="설비 필터 검색"
              value={machineSearch}
              onChange={(e) => { setMachineSearch(e.target.value); setMachinePage(1) }}
              placeholder="설비 검색"
              className="border border-gray-200 rounded-lg px-2 py-1.5 text-[11px] bg-white w-[100px]"
            />
            <select
              aria-label="설비 필터 선택"
              value={filterMachine}
              onChange={(e) => {
                const selected = machines.find(machine => machine.id === e.target.value) ?? null
                setSelectedMachineOption(selected)
                setFilterMachine(e.target.value)
                setPage(1)
              }}
              className="border border-gray-200 rounded-lg px-2 py-1.5 text-[11px] bg-white focus:outline-none min-w-[140px]"
            >
              <option value="">전체 설비</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>[{m.machineCode}] {m.name}</option>
              ))}
            </select>
            <button type="button" aria-label="이전 설비 필터 페이지" disabled={machineLoading || machinePage <= 1} onClick={() => setMachinePage(p => p - 1)}>‹</button>
            <span className="text-[10px] text-gray-500">{machinePage}/{machinePageCount}</span>
            <button type="button" aria-label="다음 설비 필터 페이지" disabled={machineLoading || machinePage >= machinePageCount} onClick={() => setMachinePage(p => p + 1)}>›</button>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {criticalCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold bg-red-500 text-white animate-pulse">
              ⚠ 현재 페이지 CRITICAL {criticalCount}건
            </span>
          )}
          <button onClick={() => void load(page)} disabled={loading} className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> 새로고침
          </button>
          <button disabled={DESIGN_DEMO_MODE} onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] text-white bg-blue-500 hover:bg-blue-600 rounded-lg">
            <Plus size={12} /> PM 등록
          </button>
        </div>
      </div>

      {/* ── KPI 행 ─────────────────────────────────────────────── */}
      {summary && (
        <div className="flex items-center gap-3 px-4 py-3 shrink-0 overflow-x-auto">
          <KpiCard label="전체"       value={summary.total}       color="border-l-blue-400" />
          <KpiCard label="요청 / 진행" value={`${summary.open} / ${summary.inProgress}`} color={summary.open > 0 ? 'border-l-yellow-400' : 'border-l-gray-200'} />
          <KpiCard label="완료"        value={summary.completed}   color="border-l-green-400" />
          <KpiCard label="평균 다운타임" value={`${summary.avgDowntimeMin}분`} sub="완료 건 기준" color="border-l-purple-400" />
        </div>
      )}

      {/* ── 테이블 ──────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto px-4 pb-4">
        {listError && <p role="alert" className="mb-2 text-[12px] text-red-700">{listError}</p>}
        <div className="bg-white rounded-lg border border-gray-100 shadow-sm overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-32">PM 번호</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500">제목</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-36">설비</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-24">유형</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-20">우선순위</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-20">상태</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-24">예정일</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-20">담당자</th>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-500 w-24">액션</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-[12px] text-gray-400">
                    <RefreshCw size={16} className="inline animate-spin mr-2" />로딩 중…
                  </td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-12 text-center text-[12px] text-gray-400">
                    <Wrench size={32} className="mx-auto mb-2 text-gray-300" />
                    <p>{search || filterStatus || filterType || filterMachine ? '조건에 맞는 PM 요청이 없습니다.' : '등록된 PM 요청이 없습니다.'}</p>
                    {(search || filterStatus || filterType || filterMachine) && <button type="button" className="mt-2 underline" onClick={resetFilters}>필터 초기화</button>}
                    {!search && !filterStatus && !filterType && !filterMachine && <p className="text-[11px] mt-1">"PM 등록" 버튼으로 유지보수 요청을 추가하세요.</p>}
                  </td>
                </tr>
              )}
              {!loading && items.map((pm) => (
                <PmRow key={pm.id} pm={pm} onStatusChange={handleStatusChange} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-2 py-2 text-[11px] text-gray-500">
          <span>PM {total === 0 ? '0' : `${(page - 1) * PM_PAGE_SIZE + 1}–${Math.min(page * PM_PAGE_SIZE, total)}`} / 전체 {total}건</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="이전 PM 페이지" disabled={loading || page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>이전</button>
            <span>페이지 {page}/{pageCount}</span>
            <button type="button" aria-label="다음 PM 페이지" disabled={loading || page >= pageCount} onClick={() => setPage(p => p + 1)}>다음</button>
          </div>
        </div>
      </div>

      {showCreate && (
        <CreateModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setPage(1); void load(1) }}
        />
      )}
    </div>
  )
}
