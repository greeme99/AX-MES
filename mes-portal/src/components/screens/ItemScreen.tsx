// ─────────────────────────────────────────────────────────────
// ItemScreen – 품목 마스터 관리 (CRUD)
// ─────────────────────────────────────────────────────────────
'use client'

import { useState } from 'react'
import { useItems } from '@/hooks/useItems'
import { useAuth } from '@/hooks/useAuth'
import DataTable, { type ColumnDef } from '@/components/ui/DataTable'
import Modal, { Btn } from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { DESIGN_DEMO_MODE, type Item, type ItemType, type CreateItemDto } from '@/lib/api-client'
import { RefreshCw, Plus, Pencil, Trash2, Search, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── 품목 유형 설정 ─────────────────────────────────────────────
const ITEM_TYPES: { value: ItemType | ''; label: string; color: string }[] = [
  { value: '',           label: '전체',      color: '' },
  { value: 'PRODUCT',    label: '완제품',    color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'SEMI_PRODUCT',       label: '반제품',    color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { value: 'RAW_MATERIAL',   label: '원자재',    color: 'bg-green-50 text-green-700 border-green-200' },
  { value: 'CONSUMABLE', label: '소모품',    color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'COMPONENT',  label: '부품', color: 'bg-gray-50 text-gray-600 border-gray-200' },
]

const Field = ({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) => (
    <div>
      <label className="block text-[11px] font-semibold text-gray-600 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  )

function ItemTypeBadge({ type }: { type: ItemType }) {
  const cfg = ITEM_TYPES.find(t => t.value === type)
  return (
    <span className={cn('text-[10px] px-1.5 py-0.5 rounded border font-medium', cfg?.color ?? '')}>
      {cfg?.label ?? type}
    </span>
  )
}

// ── 폼 (생성 / 수정 공용) ─────────────────────────────────────
interface ItemFormData {
  itemCode:    string
  name:        string
  nameEn:      string
  itemType:    ItemType
  unit:        string
  revision:    string
  drawingNo:   string
  description: string
}

function ItemForm({
  initial, onSubmit, onClose, isEdit,
}: {
  initial?: Partial<ItemFormData>
  onSubmit: (data: ItemFormData) => Promise<void>
  onClose:  () => void
  isEdit:   boolean
}) {
  const [form, setForm] = useState<ItemFormData>({
    itemCode:    initial?.itemCode    ?? '',
    name:        initial?.name        ?? '',
    nameEn:      initial?.nameEn      ?? '',
    itemType:    initial?.itemType    ?? 'PRODUCT',
    unit:        initial?.unit        ?? 'EA',
    revision:    initial?.revision    ?? 'A',
    drawingNo:   initial?.drawingNo   ?? '',
    description: initial?.description ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [err,  setErr]  = useState('')

  const set = (k: keyof ItemFormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }))

  async function handleSubmit() {
    if (!form.itemCode) { setErr('품목코드를 입력하세요.'); return }
    if (!form.name)     { setErr('품목명을 입력하세요.');   return }
    setBusy(true); setErr('')
    try {
      await onSubmit(form)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '저장 실패')
    } finally {
      setBusy(false)
    }
  }

  const input = (k: keyof ItemFormData, placeholder?: string) => (
    <input
      value={form[k]}
      onChange={set(k)}
      placeholder={placeholder}
      className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400"
    />
  )

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="품목코드" required>
          {input('itemCode', '예: FG-A001')}
        </Field>
        <Field label="단위">
          <select value={form.unit} onChange={set('unit')}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400 bg-white">
            {['EA', 'SET', 'KG', 'G', 'M', 'M2', 'L', 'BOX', 'PCS'].map(u => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="품목명 (국문)" required>
        {input('name', '예: 전자 컨트롤 보드 A')}
      </Field>
      <Field label="품목명 (영문)">
        {input('nameEn', '예: Electronic Control Board A')}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="품목 유형" required>
          <select value={form.itemType} onChange={set('itemType')}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-[12px] focus:outline-none focus:border-blue-400 bg-white">
            {ITEM_TYPES.filter(t => t.value).map(t => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </Field>
        <Field label="리비전">
          {input('revision', 'A')}
        </Field>
      </div>

      <Field label="도면번호">
        {input('drawingNo', '예: DWG-2024-001')}
      </Field>

      <Field label="비고">
        <textarea
          value={form.description}
          onChange={set('description')}
          rows={2}
          placeholder="품목 설명…"
          className="w-full border border-gray-300 rounded px-3 py-2 text-[12px] resize-none focus:outline-none focus:border-blue-400"
        />
      </Field>

      {err && (
        <div className="flex items-center gap-1.5 text-[12px] text-red-600">
          <AlertCircle className="w-3.5 h-3.5" /> {err}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="secondary" onClick={onClose}>취소</Btn>
        <Btn onClick={handleSubmit} disabled={busy}>
          {busy ? '저장 중…' : isEdit ? '수정 저장' : '품목 등록'}
        </Btn>
      </div>
    </div>
  )
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────
export default function ItemScreen() {
  const { can } = useAuth()
  const canChange = !DESIGN_DEMO_MODE && can('*')
  const [typeFilter,   setTypeFilter]   = useState<ItemType | ''>('')
  const [search,       setSearch]       = useState('')
  const [searchInput,  setSearchInput]  = useState('')
  const [createOpen,   setCreateOpen]   = useState(false)
  const [editTarget,   setEditTarget]   = useState<Item | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null)
  const [busy,         setBusy]         = useState(false)
  const [err,          setErr]          = useState<string | null>(null)

  const { data, total, page, loading, error, setPage, setFilter, refresh, create, update, remove } =
    useItems({ limit: 20 })

  function handleTypeFilter(t: ItemType | '') {
    setTypeFilter(t)
    setFilter({ itemType: t || undefined })
  }

  function handleSearch() {
    setSearch(searchInput)
    setFilter({ search: searchInput || undefined })
  }

  async function handleCreate(form: { itemCode: string; name: string; nameEn: string; itemType: ItemType; unit: string; revision: string; drawingNo: string; description: string }) {
    if (!canChange) throw new Error('기준정보 변경 권한이 없습니다.')
    await create({
      itemCode:    form.itemCode,
      name:        form.name,
      nameEn:      form.nameEn || undefined,
      itemType:    form.itemType,
      unit:        form.unit,
      revision:    form.revision,
      drawingNo:   form.drawingNo   || undefined,
      description: form.description || undefined,
    })
    setCreateOpen(false)
  }

  async function handleUpdate(form: { itemCode: string; name: string; nameEn: string; itemType: ItemType; unit: string; revision: string; drawingNo: string; description: string }) {
    if (!canChange || !editTarget) return
    await update(editTarget.id, {
      name:        form.name,
      nameEn:      form.nameEn     || undefined,
      unit:        form.unit,
      revision:    form.revision,
      drawingNo:   form.drawingNo  || undefined,
      description: form.description || undefined,
    })
    setEditTarget(null)
  }

  async function handleDelete() {
    if (!canChange || !deleteTarget) return
    setBusy(true); setErr(null)
    try {
      await remove(deleteTarget.id)
      setDeleteTarget(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '삭제 실패')
    } finally {
      setBusy(false)
    }
  }

  const columns: ColumnDef<Item>[] = [
    {
      key: 'itemCode', header: '품목코드', sortable: true, width: 'w-28',
      render: item => <span className="font-mono text-[11px] font-semibold text-gray-700">{item.itemCode}</span>,
    },
    {
      key: 'itemType', header: '유형', width: 'w-20',
      render: item => <ItemTypeBadge type={item.itemType} />,
    },
    {
      key: 'name', header: '품목명', sortable: true,
      render: item => (
        <div>
          <div className="font-medium text-gray-800">{item.name}</div>
          {item.nameEn && <div className="text-[10px] text-gray-400">{item.nameEn}</div>}
        </div>
      ),
    },
    {
      key: 'unit', header: '단위', width: 'w-14',
      render: item => <span className="text-[11px] text-gray-500">{item.unit}</span>,
    },
    {
      key: 'revision', header: 'Rev', width: 'w-12',
      render: item => <span className="font-mono text-[11px]">{item.revision}</span>,
    },
    {
      key: 'drawingNo', header: '도면No', width: 'w-28',
      render: item => <span className="text-[11px] text-gray-400 font-mono">{item.drawingNo ?? '-'}</span>,
    },
    {
      key: 'isActive', header: '활성', width: 'w-12',
      render: item => (
        <span className={cn(
          'w-2 h-2 rounded-full inline-block',
          item.isActive ? 'bg-green-500' : 'bg-gray-300'
        )} />
      ),
    },
    {
      key: 'actions', header: '', width: 'w-16',
      render: item => !canChange ? null : (
        <div className="flex gap-1" onClick={e => e.stopPropagation()}>
          <button
            onClick={() => setEditTarget(item)}
            className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-blue-600"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setDeleteTarget(item)}
            className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-red-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* 툴바 */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-gray-200 bg-white shrink-0 flex-wrap">
        <h2 className="text-[13px] font-bold text-gray-800">품목 마스터</h2>

        {DESIGN_DEMO_MODE && <span className="text-[11px] text-blue-700">데모 데이터 · 조회 전용</span>}

        {/* 유형 필터 탭 */}
        <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
          {ITEM_TYPES.map(t => (
            <button
              key={t.value}
              onClick={() => handleTypeFilter(t.value as ItemType | '')}
              className={cn(
                'text-[11px] px-2.5 py-1 rounded font-medium transition-colors',
                typeFilter === t.value
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 검색 */}
        <div className="flex items-center border border-gray-200 rounded px-2 py-1 bg-white gap-1">
          <Search className="w-3.5 h-3.5 text-gray-400" />
          <input
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="품목코드 · 품목명 검색…"
            className="text-[12px] outline-none w-44 placeholder:text-gray-300"
          />
          {searchInput && (
            <button
              onClick={() => { setSearchInput(''); setSearch(''); setFilter({ search: undefined }) }}
              className="text-gray-300 hover:text-gray-500 text-[14px] leading-none"
            >✕</button>
          )}
        </div>

        <div className="flex-1" />

        <button onClick={refresh} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
        </button>
        <Btn size="xs" onClick={() => setCreateOpen(true)} disabled={!canChange}>
          <Plus className="w-3 h-3" /> 품목 등록
        </Btn>
      </div>

      {/* 에러 */}
      {(error || err) && (
        <div className="m-4 p-3 bg-red-50 border border-red-200 rounded text-[12px] text-red-600 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error ?? err}
        </div>
      )}

      {/* 테이블 */}
      <div className="flex-1 overflow-hidden p-4">
        <DataTable
          columns={columns}
          data={data}
          rowKey={item => item.id}
          loading={loading}
          total={total}
          page={page}
          limit={20}
          onPageChange={setPage}
          emptyText="등록된 품목이 없습니다."
          className="h-full"
        />
      </div>

      {/* 생성 모달 */}
      <Modal open={canChange && createOpen} onClose={() => setCreateOpen(false)} title="품목 등록" size="md">
        <ItemForm isEdit={false} onSubmit={handleCreate} onClose={() => setCreateOpen(false)} />
      </Modal>

      {/* 수정 모달 */}
      <Modal open={canChange && !!editTarget} onClose={() => setEditTarget(null)} title="품목 수정" size="md">
        {editTarget && (
          <ItemForm
            isEdit
            initial={editTarget}
            onSubmit={handleUpdate}
            onClose={() => setEditTarget(null)}
          />
        )}
      </Modal>

      {/* 삭제 확인 */}
      <ConfirmDialog
        open={canChange && !!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="품목 비활성화"
        message={`"${deleteTarget?.name}" 품목을 비활성화합니다. 진행 중인 작업지시가 있으면 불가합니다.`}
        variant="danger"
        confirmLabel="비활성화"
        loading={busy}
      />
    </div>
  )
}
