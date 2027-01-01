// ─────────────────────────────────────────────────────────────
// OperatorScreen – 작업자 기준정보 관리
// ─────────────────────────────────────────────────────────────
'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

import { useState, useCallback, useEffect } from 'react'
import { useOperators } from '@/hooks/useOperators'
import { operatorApi, type Operator, type CreateOperatorDto } from '@/lib/api-client'
import DataTable, { type ColumnDef } from '@/components/ui/DataTable'
import Modal, { Btn } from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import {
  Users, Plus, Search, RefreshCw,
  Pencil, Trash2, CheckCircle, XCircle, Tag,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ── 스킬 뱃지 ─────────────────────────────────────────────────
function SkillBadge({ skill }: { skill: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100">
      {skill}
    </span>
  )
}

// ─────────────────────────────────────────────────────────────
// 작업자 폼 모달
// ─────────────────────────────────────────────────────────────
interface OpFormProps {
  initial?: Operator | null
  onSubmit: (dto: CreateOperatorDto) => Promise<void>
  onClose:  () => void
}

const SKILL_OPTIONS = [
  'SMT', 'AOI', 'REFLOW', 'WAVE', 'INSPECTION',
  'ASSEMBLY', 'REWORK', 'SOLDER', 'LABEL', 'PACK',
]

function OperatorFormModal({ initial, onSubmit, onClose }: OpFormProps) {
  const isEdit = Boolean(initial)
  const [form, setForm] = useState<CreateOperatorDto>({
    employeeNo:  initial?.employeeNo  ?? '',
    name:        initial?.name        ?? '',
    department:  initial?.department  ?? '',
    skills:      initial?.skills      ?? [],
  })
  const [skillInput, setSkillInput] = useState('')
  const [saving,     setSaving]     = useState(false)
  const [err,        setErr]        = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!form.employeeNo.trim()) { setErr('사번을 입력하세요.'); return }
    if (!form.name.trim())       { setErr('이름을 입력하세요.'); return }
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

  const f = (k: keyof CreateOperatorDto, v: string) =>
    setForm(prev => ({ ...prev, [k]: v }))

  const toggleSkill = (s: string) => {
    setForm(prev => ({
      ...prev,
      skills: prev.skills?.includes(s)
        ? prev.skills.filter(x => x !== s)
        : [...(prev.skills ?? []), s],
    }))
  }

  const addCustomSkill = () => {
    const s = skillInput.trim().toUpperCase()
    if (!s) return
    if (!form.skills?.includes(s)) {
      setForm(prev => ({ ...prev, skills: [...(prev.skills ?? []), s] }))
    }
    setSkillInput('')
  }

  return (
    <Modal
      open
      title={isEdit ? '작업자 수정' : '작업자 등록'}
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
      <div className="space-y-4 min-w-[440px]">

        {err && (
          <div className="text-[12px] text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
            {err}
          </div>
        )}

        {/* 사번 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            사번 <span className="text-red-500">*</span>
          </label>
          <input
            value={form.employeeNo}
            onChange={e => f('employeeNo', e.target.value)}
            disabled={isEdit}
            maxLength={20}
            placeholder="예: EMP-001"
            className={cn(
              'w-full border rounded px-3 py-1.5 text-[12px] font-mono outline-none focus:border-blue-400',
              isEdit ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : 'border-gray-300'
            )}
          />
          {isEdit && <p className="text-[10px] text-gray-400 mt-0.5">사번은 수정할 수 없습니다.</p>}
        </div>

        {/* 이름 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">
            이름 <span className="text-red-500">*</span>
          </label>
          <input
            value={form.name}
            onChange={e => f('name', e.target.value)}
            maxLength={50}
            placeholder="예: 홍길동"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
          />
        </div>

        {/* 부서 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-1">소속 부서 / 라인</label>
          <input
            value={form.department ?? ''}
            onChange={e => f('department', e.target.value)}
            maxLength={100}
            placeholder="예: SMT 1라인"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] outline-none focus:border-blue-400"
          />
        </div>

        {/* 스킬 */}
        <div>
          <label className="block text-[11px] font-medium text-gray-600 mb-2">보유 스킬</label>

          {/* 프리셋 스킬 */}
          <div className="flex flex-wrap gap-1.5 mb-2">
            {SKILL_OPTIONS.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSkill(s)}
                className={cn(
                  'text-[10px] px-2 py-0.5 rounded-full border transition-colors',
                  form.skills?.includes(s)
                    ? 'bg-blue-500 text-white border-blue-500'
                    : 'bg-white text-gray-500 border-gray-300 hover:border-blue-300'
                )}
              >
                {s}
              </button>
            ))}
          </div>

          {/* 커스텀 스킬 입력 */}
          <div className="flex gap-2">
            <input
              value={skillInput}
              onChange={e => setSkillInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addCustomSkill()}
              placeholder="직접 입력 후 Enter"
              maxLength={20}
              className="flex-1 border border-gray-200 rounded px-2.5 py-1 text-[11px] outline-none focus:border-blue-300"
            />
            <button
              type="button"
              onClick={addCustomSkill}
              className="px-2.5 py-1 text-[11px] bg-gray-100 hover:bg-gray-200 rounded border border-gray-200 transition-colors"
            >
              추가
            </button>
          </div>

          {/* 선택된 스킬 */}
          {(form.skills?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {form.skills?.map(s => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200"
                >
                  {s}
                  <button
                    type="button"
                    onClick={() => toggleSkill(s)}
                    className="text-blue-400 hover:text-blue-600 leading-none"
                  >✕</button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────────────────────────
// 메인 컴포넌트
// ─────────────────────────────────────────────────────────────
export default function OperatorScreen() {
  const { can } = useAuth()
  const canChange = !DESIGN_DEMO_MODE && can('*')
  const { data, total, page, loading, error, setPage, search, refresh, create, update, remove }
    = useOperators(15)

  const [searchVal,  setSearchVal]  = useState('')
  const [formOpen,   setFormOpen]   = useState(false)
  const [editTarget, setEditTarget] = useState<Operator | null>(null)
  const [selected,   setSelected]   = useState<Operator | null>(null)
  const [delTarget,  setDelTarget]  = useState<Operator | null>(null)
  const [delLoading, setDelLoading] = useState(false)
  const [temporaryPin, setTemporaryPin] = useState('')
  const [badgeMessage, setBadgeMessage] = useState('')
  const [badgeBusy, setBadgeBusy] = useState(false)
  useEffect(() => { setTemporaryPin(''); setBadgeMessage('') }, [selected?.id])

  const issueTemporaryPin = async () => {
    if (!selected || !canChange || !/^\d{6,12}$/.test(temporaryPin)) {
      setBadgeMessage('임시 PIN은 숫자 6~12자리여야 합니다.')
      return
    }
    setBadgeBusy(true); setBadgeMessage('')
    try {
      await operatorApi.resetBadgePin(selected.id, temporaryPin)
      setTemporaryPin('')
      setBadgeMessage('임시 PIN을 발급했습니다. 작업자는 첫 사용 시 개인 PIN으로 변경해야 합니다.')
    } catch (e) {
      setBadgeMessage(e instanceof Error ? e.message : '임시 PIN 발급 실패')
    } finally { setBadgeBusy(false) }
  }

  const handleSearch = useCallback((val: string) => {
    setSearchVal(val); search(val)
  }, [search])

  const openCreate = () => { setEditTarget(null); setFormOpen(true) }
  const openEdit   = (op: Operator) => { setEditTarget(op); setFormOpen(true) }

  const handleSubmit = async (dto: CreateOperatorDto) => {
    if (!canChange) throw new Error('기준정보 변경 권한이 없습니다.')
    if (editTarget) await update(editTarget.id, dto)
    else            await create(dto)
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

  // ── 테이블 컬럼 ──────────────────────────────────────────
  const columns: ColumnDef<Operator>[] = [
    {
      key:      'employeeNo',
      header:   '사번',
      width:    '120px',
      sortable: true,
      render: (op) => (
        <span className="font-mono text-[11px] text-blue-600">{op.employeeNo}</span>
      ),
    },
    {
      key:      'name',
      header:   '이름',
      width:    '110px',
      sortable: true,
      render: (op) => (
        <span className="text-[12px] font-medium text-gray-800">{op.name}</span>
      ),
    },
    {
      key:    'department',
      header: '소속 부서',
      render: (op) => (
        <span className="text-[12px] text-gray-600">{op.department ?? '—'}</span>
      ),
    },
    {
      key:    'skills',
      header: '보유 스킬',
      render: (op) => (
        <div className="flex flex-wrap gap-1">
          {op.skills.length === 0
            ? <span className="text-[11px] text-gray-300">없음</span>
            : op.skills.slice(0, 4).map(s => <SkillBadge key={s} skill={s} />)
          }
          {op.skills.length > 4 && (
            <span className="text-[9px] text-gray-400">+{op.skills.length - 4}</span>
          )}
        </div>
      ),
    },
    {
      key:    'isActive',
      header: '상태',
      width:  '65px',
      render: (op) => (
        <span className={cn(
          'text-[10px] px-1.5 py-0.5 rounded-full font-medium',
          op.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
        )}>
          {op.isActive ? '재직' : '퇴직'}
        </span>
      ),
    },
    {
      key:    'actions',
      header: '',
      width:  '70px',
      render: (op) => (
        <div className="flex items-center gap-1 justify-end">
          <button
            disabled={!canChange} onClick={e => { e.stopPropagation(); openEdit(op) }}
            className="p-1 rounded hover:bg-blue-50 text-blue-400 hover:text-blue-600 transition-colors"
            title="수정"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            disabled={!canChange} onClick={e => { e.stopPropagation(); setDelTarget(op) }}
            className="p-1 rounded hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors"
            title="비활성화"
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
        selected ? 'w-[calc(100%-280px)]' : 'w-full'
      )}>

        {/* 헤더 */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 shrink-0">
          <Users className="w-4 h-4 text-blue-600" />
          <h2 className="text-[13px] font-bold text-gray-800">작업자 관리</h2>
          <span className="text-[10px] text-gray-400">총 {total}명</span>
          <div className="flex-1" />

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              value={searchVal}
              onChange={e => handleSearch(e.target.value)}
              placeholder="사번 / 이름 / 부서 검색"
              className="pl-8 pr-3 py-1.5 border border-gray-200 rounded text-[12px] w-52 outline-none focus:border-blue-300"
            />
          </div>

          <button onClick={refresh} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <Btn variant="primary" disabled={!canChange} onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> 등록
          </Btn>
        </div>

        {error && (
          <div className="mx-4 mt-3 text-[12px] text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-hidden">
          <DataTable
            columns={columns}
            data={data}
            loading={loading}
            rowKey="id"
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            onRowClick={op => setSelected(prev => prev?.id === op.id ? null : op)}
            selectedRowKey={selected?.id}
            emptyText="등록된 작업자가 없습니다."
          />
        </div>
      </div>

      {/* ── 우측: 상세 패널 ── */}
      {selected && (
        <div className="w-[280px] shrink-0 bg-gray-50 flex flex-col border-l border-gray-200 overflow-y-auto">

          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
            <span className="text-[12px] font-bold text-gray-700">작업자 상세</span>
            <button onClick={() => setSelected(null)} className="p-1 rounded hover:bg-gray-100 text-gray-400">
              ✕
            </button>
          </div>

          <div className="p-4 space-y-4">

            {canChange && selected.isActive && <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-3 space-y-2">
              <label htmlFor="temporary-badge-pin" className="block text-[var(--color-text-secondary)]">임시 배지 PIN 발급·재설정</label>
              <input id="temporary-badge-pin" type="password" inputMode="numeric" autoComplete="off" value={temporaryPin}
                onChange={e => setTemporaryPin(e.target.value)} placeholder="숫자 6~12자리"
                className="w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-[var(--color-text-primary)]" />
              <button type="button" onClick={() => void issueTemporaryPin()} disabled={badgeBusy || !temporaryPin}
                className="rounded border border-[var(--color-border)] px-3 py-2 text-[var(--color-action)] disabled:opacity-50">임시 PIN 발급</button>
              {badgeMessage && <p role="status" className="text-[var(--color-text-secondary)]">{badgeMessage}</p>}
            </div>}

            {/* 기본 정보 */}
            <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                  {selected.employeeNo}
                </span>
                <span className={cn(
                  'text-[10px] px-1.5 py-0.5 rounded-full font-medium',
                  selected.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
                )}>
                  {selected.isActive
                    ? <><CheckCircle className="w-3 h-3 inline mr-0.5" />재직</>
                    : <><XCircle    className="w-3 h-3 inline mr-0.5" />퇴직</>
                  }
                </span>
              </div>

              <div>
                <div className="text-[16px] font-bold text-gray-800">{selected.name}</div>
                {selected.department && (
                  <div className="text-[11px] text-gray-500 mt-0.5">{selected.department}</div>
                )}
              </div>

              <div className="text-[10px] text-gray-400 pt-1 border-t border-gray-100">
                등록: {new Date(selected.createdAt).toLocaleDateString('ko-KR')}
              </div>
            </div>

            {/* 스킬 */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="text-[11px] font-bold text-gray-700 mb-2 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-gray-500" />
                보유 스킬 ({selected.skills.length})
              </div>
              {selected.skills.length === 0 ? (
                <div className="text-[11px] text-gray-400 text-center py-3 border border-dashed border-gray-200 rounded">
                  등록된 스킬 없음
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selected.skills.map(s => <SkillBadge key={s} skill={s} />)}
                </div>
              )}
            </div>

            {/* 액션 */}
            <div className="flex gap-2">
              <Btn variant="secondary" disabled={!canChange} onClick={() => openEdit(selected)} className="flex-1">
                <Pencil className="w-3 h-3" /> 수정
              </Btn>
              <Btn variant="danger" disabled={!canChange} onClick={() => setDelTarget(selected)} className="flex-1">
                <Trash2 className="w-3 h-3" /> 비활성화
              </Btn>
            </div>
          </div>
        </div>
      )}

      {/* ── 폼 모달 ── */}
      {canChange && formOpen && (
        <OperatorFormModal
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
          title="작업자 비활성화"
          message={`[${delTarget.employeeNo}] ${delTarget.name} 을(를) 비활성화하시겠습니까?`}
          confirmLabel="비활성화"
          loading={delLoading}
          onConfirm={handleDelete}
          onClose={() => setDelTarget(null)}
        />
      )}
    </div>
  )
}
