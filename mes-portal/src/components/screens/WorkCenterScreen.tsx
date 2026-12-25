// ─────────────────────────────────────────────────────────────
// WorkCenterScreen – 작업장(WorkCenter) 기준정보 관리
// ─────────────────────────────────────────────────────────────
'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

import { useState, useCallback } from 'react'
import { useWorkCenters } from '@/hooks/useWorkCenters'
import { type WorkCenter, type CreateWorkCenterDto } from '@/lib/api-client'
import DataTable, { type ColumnDef } from '@/components/ui/DataTable'
import Modal, { Btn } from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import {
  Building2, Plus, Search, RefreshCw,
  Pencil, Trash2, CheckCircle, XCircle, Layers,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ─────────────────────────────────────────────────────────────
// WorkCenter 폼 모달
// ─────────────────────────────────────────────────────────────
interface WcFormProps {
  initial?: WorkCenter | null
  onSubmit: (dto: CreateWorkCenterDto) => Promise<void>
  onClose:  () => void
}

function WcFormModal({ initial, onSubmit, onClose }: WcFormProps) {
  const isEdit = Boolean(initial)
  const [form, setForm] = useState<CreateWorkCenterDto>({
    code:        initial?.code        ?? '',
    name:        initial?.name        ?? '',
    description: initial?.description ?? '',
    capacity:    initial?.capacity    ?? 1,
  })
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!form.code.trim()) { setErr('작업장 코드를 입력하세요.'); return }
    if (!form.name.trim()) { setErr('작업장명을 입력하세요.'); return }
    try {
      setSaving(true); setErr(null)
      await onSubmit(form)
      onClose()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : '저장 실패')
    } finally {
      setSaving(false)
    }
  }

  const f = (k: keyof CreateWorkCenterDto, v: string | number) =>
    setForm(prev => ({ ...prev, [k]: v }))

  return (
    <Modal
      open
      title={isEdit ? '작업장 수정' : '작업장 등록'}
      onClose={onClose}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={saving}>취소</Btn>
          <Btn variant="primary"   onClick={handleSubmit} disabled={saving}>
            {saving ? '저장 중…' : isEdit ? '수정' : '등록'}
          </Btn>
        </>
      }
    >
      <div className="space-y-4 min-w-[420px]">

        {err && (
          <div className="text-[12px] text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
            {err}
          </div>
        )}

        {/* 코드 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            작업장 코드 <span className="text-red-500">*</span>
          </label>
          <input
            value={form.code}
            onChange={e => f('code', e.target.value.toUpperCase())}
            disabled={isEdit}
            maxLength={20}
            placeholder="예: WC-SMT-01"
            className={cn(
              'w-full border rounded px-3 py-1.5 text-[12px] font-mono outline-none focus:border-blue-400',
              isEdit ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : 'border-gray-300'
            )}
          />
          {isEdit && <p className="text-[10px] text-gray-400 mt-0.5">코드는 수정할 수 없습니다.</p>}
        </div>

        {/* 작업장명 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            작업장명 <span className="text-red-500">*</span>
          </label>
          <input
            value={form.name}
            onChange={e => f('name', e.target.value)}
            maxLength={50}
            placeholder="예: SMT 1라인"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
          />
        </div>

        {/* 설명 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">설명</label>
          <textarea
            value={form.description ?? ''}
            onChange={e => f('description', e.target.value)}
            rows={3}
            maxLength={200}
            placeholder="작업장 용도, 특이사항 등"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400 resize-none"
          />
        </div>

        {/* 용량 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            처리 용량 (동시 작업 수)
          </label>
          <input
            type="number"
            min={1}
            max={99}
            value={form.capacity}
            onChange={e => f('capacity', Math.max(1, Number(e.target.value)))}
            className="w-24 border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
          />
        </div>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────────────────────────
// 설비 서브 패널
// ─────────────────────────────────────────────────────────────
function MachineSubPanel({ wc }: { wc: WorkCenter }) {
  const machines = wc.machines ?? []
  return (
    <div className="mt-3 space-y-1">
      <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
        연결 설비 ({machines.length})
      </div>
      {machines.length === 0 ? (
        <div className="text-[11px] text-gray-400 text-center py-3 border border-dashed border-gray-200 rounded">
          등록된 설비 없음
        </div>
      ) : (
        machines.map(m => (
          <div key={m.id}
            className={cn(
              'flex items-center gap-2 px-2.5 py-1.5 rounded border text-[11px]',
              m.isActive
                ? 'border-green-100 bg-green-50 text-green-700'
                : 'border-gray-100 bg-gray-50 text-gray-400'
            )}
          >
            {m.isActive
              ? <CheckCircle className="w-3 h-3 text-green-500 shrink-0" />
              : <XCircle    className="w-3 h-3 text-gray-300 shrink-0" />
            }
            <span className="font-mono">{m.machineCode}</span>
            <span className="text-gray-500">{m.name}</span>
          </div>
        ))
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// 메인 컴포넌트
// ─────────────────────────────────────────────────────────────
export default function WorkCenterScreen() {
  const { can } = useAuth()
  const canChange = !DESIGN_DEMO_MODE && can('*')
  const { data, total, page, loading, error, setPage, search, refresh, create, update, remove }
    = useWorkCenters(15)

  const [searchVal,  setSearchVal]  = useState('')
  const [formOpen,   setFormOpen]   = useState(false)
  const [editTarget, setEditTarget] = useState<WorkCenter | null>(null)
  const [selected,   setSelected]   = useState<WorkCenter | null>(null)
  const [delTarget,  setDelTarget]  = useState<WorkCenter | null>(null)
  const [delLoading, setDelLoading] = useState(false)

  const handleSearch = useCallback((val: string) => {
    setSearchVal(val); search(val)
  }, [search])

  const openCreate = () => { setEditTarget(null); setFormOpen(true) }
  const openEdit   = (wc: WorkCenter) => { setEditTarget(wc); setFormOpen(true) }

  const handleSubmit = async (dto: CreateWorkCenterDto) => {
    if (!canChange) throw new Error('기준정보 변경 권한이 없습니다.')
    if (editTarget) {
      await update(editTarget.id, dto)
    } else {
      await create(dto)
    }
  }

  const handleDelete = async () => {
    if (!canChange || !delTarget) return
    try {
      setDelLoading(true)
      await remove(delTarget.id)
      if (selected?.id === delTarget.id) setSelected(null)
      setDelTarget(null)
    } finally {
      setDelLoading(false)
    }
  }

  // ── 테이블 컬럼 정의 ──────────────────────────────────────
  const columns: ColumnDef<WorkCenter>[] = [
    {
      key:      'code',
      header:   '코드',
      width:    '130px',
      sortable: true,
      render: (wc) => (
        <span className="font-mono text-[11px] text-blue-600">{wc.code}</span>
      ),
    },
    {
      key:      'name',
      header:   '작업장명',
      sortable: true,
      render: (wc) => (
        <div>
          <div className="text-[12px] font-medium text-gray-800">{wc.name}</div>
          {wc.description && (
            <div className="text-[10px] text-gray-400 truncate max-w-xs">{wc.description}</div>
          )}
        </div>
      ),
    },
    {
      key:    'capacity',
      header: '처리용량',
      width:  '80px',
      render: (wc) => (
        <span className="text-[12px] text-gray-700 font-mono">{wc.capacity}</span>
      ),
    },
    {
      key:    '_count',
      header: '설비 수',
      width:  '70px',
      render: (wc) => (
        <div className="flex items-center gap-1 text-[11px] text-gray-600">
          <Layers className="w-3 h-3" />
          {wc.machines?.length ?? wc._count?.operations ?? 0}
        </div>
      ),
    },
    {
      key:    'isActive',
      header: '상태',
      width:  '70px',
      render: (wc) => (
        <span className={cn(
          'text-[10px] px-1.5 py-0.5 rounded-full font-medium',
          wc.isActive
            ? 'bg-green-100 text-green-700'
            : 'bg-gray-100 text-gray-400'
        )}>
          {wc.isActive ? '활성' : '비활성'}
        </span>
      ),
    },
    {
      key:    'actions',
      header: '',
      width:  '70px',
      render: (wc) => (
        <div className="flex items-center gap-1 justify-end">
          <button
            disabled={!canChange} onClick={e => { e.stopPropagation(); openEdit(wc) }}
            className="p-1 rounded hover:bg-blue-50 text-blue-400 hover:text-blue-600 transition-colors"
            title="수정"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            disabled={!canChange} onClick={e => { e.stopPropagation(); setDelTarget(wc) }}
            className="p-1 rounded hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors"
            title="삭제"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ]

  const totalPages = Math.max(1, Math.ceil(total / 15))

  return (
    <div className="flex h-full overflow-hidden">

      {/* ── 좌측: 목록 ── */}
      <div className={cn(
        'flex flex-col border-r border-gray-200 bg-white transition-all',
        selected ? 'w-[calc(100%-300px)]' : 'w-full'
      )}>

        {/* 헤더 */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 shrink-0">
          <Building2 className="w-4 h-4 text-blue-600" />
          <h2 className="text-[13px] font-bold text-gray-800">작업장 관리</h2>
          <span className="text-[10px] text-gray-400">총 {total}개</span>
          <div className="flex-1" />

          {/* 검색 */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              value={searchVal}
              onChange={e => handleSearch(e.target.value)}
              placeholder="코드 / 작업장명 검색"
              className="pl-8 pr-3 py-1.5 border border-gray-200 rounded text-[12px] w-52 outline-none focus:border-blue-300"
            />
          </div>

          <button
            onClick={refresh}
            className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
            title="새로고침"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <Btn variant="primary" disabled={!canChange} onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            등록
          </Btn>
        </div>

        {/* 에러 */}
        {error && (
          <div className="mx-4 mt-3 text-[12px] text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
            {error}
          </div>
        )}

        {/* 테이블 */}
        <div className="flex-1 overflow-hidden">
          <DataTable
            columns={columns}
            data={data}
            loading={loading}
            rowKey="id"
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            onRowClick={wc => setSelected(prev => prev?.id === wc.id ? null : wc)}
            selectedRowKey={selected?.id}
            emptyText="등록된 작업장이 없습니다."
          />
        </div>
      </div>

      {/* ── 우측: 상세 패널 ── */}
      {selected && (
        <div className="w-[300px] shrink-0 bg-gray-50 flex flex-col border-l border-gray-200 overflow-y-auto">

          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
            <span className="text-[12px] font-bold text-gray-700">작업장 상세</span>
            <button
              onClick={() => setSelected(null)}
              className="p-1 rounded hover:bg-gray-100 text-gray-400"
            >
              ✕
            </button>
          </div>

          <div className="p-4 space-y-4">

            {/* 기본 정보 */}
            <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                  {selected.code}
                </span>
                <span className={cn(
                  'text-[10px] px-1.5 py-0.5 rounded-full font-medium',
                  selected.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
                )}>
                  {selected.isActive ? '활성' : '비활성'}
                </span>
              </div>

              <div>
                <div className="text-[14px] font-bold text-gray-800">{selected.name}</div>
                {selected.description && (
                  <div className="text-[11px] text-gray-500 mt-0.5">{selected.description}</div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100">
                <div>
                  <div className="text-[9px] text-gray-400 uppercase tracking-wide">처리용량</div>
                  <div className="text-[13px] font-bold text-gray-700">{selected.capacity}</div>
                </div>
                <div>
                  <div className="text-[9px] text-gray-400 uppercase tracking-wide">연결 설비</div>
                  <div className="text-[13px] font-bold text-gray-700">
                    {selected.machines?.length ?? 0}대
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-gray-400 pt-1 border-t border-gray-100">
                등록: {new Date(selected.createdAt).toLocaleDateString('ko-KR')}
              </div>
            </div>

            {/* 설비 목록 */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="text-[11px] font-bold text-gray-700 mb-2 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-gray-500" />
                연결 설비
              </div>
              <MachineSubPanel wc={selected} />
            </div>

            {/* 액션 버튼 */}
            <div className="flex gap-2">
              <Btn variant="secondary" disabled={!canChange} onClick={() => openEdit(selected)} className="flex-1">
                <Pencil className="w-3 h-3" /> 수정
              </Btn>
              <Btn variant="danger" disabled={!canChange} onClick={() => setDelTarget(selected)} className="flex-1">
                <Trash2 className="w-3 h-3" /> 삭제
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* ── 폼 모달 ── */}
      {canChange && formOpen && (
        <WcFormModal
          initial={editTarget}
          onSubmit={handleSubmit}
          onClose={() => { setFormOpen(false); setEditTarget(null) }}
        />
      )}

      {/* ── 삭제 확인 ── */}
      {canChange && delTarget && (
        <ConfirmDialog
          open
          variant="danger"
          title="작업장 삭제"
          message={`[${delTarget.code}] ${delTarget.name} 을(를) 삭제하시겠습니까?\n연결된 설비가 있으면 삭제되지 않을 수 있습니다.`}
          confirmLabel="삭제"
          loading={delLoading}
          onConfirm={handleDelete}
          onClose={() => setDelTarget(null)}
        />
      )}
    </div>
  )
}
