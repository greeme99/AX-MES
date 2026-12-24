'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Pencil, Plus, RefreshCw, Save, X } from 'lucide-react'
import { DESIGN_DEMO_MODE, machineApi, workCenterApi, type Machine, type WorkCenter } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

type FormState = { machineCode: string; name: string; workCenterId: string; model: string; manufacturer: string; installDate: string }
const empty: FormState = { machineCode: '', name: '', workCenterId: '', model: '', manufacturer: '', installDate: '' }

export default function EquipmentMasterScreen({ screenId = 'eqp-050' }: { screenId?: string } = {}) {
  const { can } = useAuth()
  const canWrite = !DESIGN_DEMO_MODE && can('machine:*')
  const [machines, setMachines] = useState<Machine[]>([])
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([])
  const [form, setForm] = useState<FormState>(empty)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function refresh() {
    setBusy(true); setError('')
    if (DESIGN_DEMO_MODE) { setMachines([]); setWorkCenters([]); setBusy(false); return }
    try {
      const [machineRows, centerRows] = await Promise.all([machineApi.list({ page: 1, limit: 100 }), workCenterApi.list({ page: 1, limit: 100 })])
      setMachines(machineRows.data ?? [])
      setWorkCenters(centerRows.data ?? [])
    } catch (e) { setError(e instanceof Error ? e.message : '설비 기준정보를 불러오지 못했습니다.') }
    finally { setBusy(false) }
  }
  useEffect(() => { void refresh() }, [])

  const visible = useMemo(() => machines.filter(m => `${m.machineCode} ${m.name} ${m.model ?? ''} ${m.workCenter?.name ?? ''}`.toLowerCase().includes(query.toLowerCase())), [machines, query])
  function startEdit(machine: Machine) {
    setNotice(''); setError(''); setEditing(machine)
    setForm({ machineCode: machine.machineCode, name: machine.name, workCenterId: machine.workCenter.id, model: machine.model ?? '', manufacturer: machine.manufacturer ?? '', installDate: machine.installDate ? machine.installDate.slice(0, 10) : '' })
  }
  function reset() { setEditing(null); setForm(empty); setError('') }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!canWrite) return
    setSaving(true); setError(''); setNotice('')
    try {
      const values = { name: form.name.trim(), workCenterId: form.workCenterId, model: form.model.trim() || undefined, manufacturer: form.manufacturer.trim() || undefined, installDate: form.installDate || undefined }
      if (!values.name || !values.workCenterId) throw new Error('설비명과 활성 작업장을 선택하세요.')
      if (editing) { await machineApi.update(editing.id, values); setNotice('설비 기준정보를 수정했습니다.') }
      else { await machineApi.create({ ...values, machineCode: form.machineCode.trim() }); setNotice('설비를 등록했습니다.') }
      reset(); await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : '저장에 실패했습니다.') }
    finally { setSaving(false) }
  }
  async function deactivate(machine: Machine) {
    if (!canWrite) return
    setSaving(true); setError(''); setNotice('')
    try { await machineApi.deactivate(machine.id); setNotice(`${machine.machineCode} 설비를 비활성화했습니다.`); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : '비활성화할 수 없습니다.') }
    finally { setSaving(false) }
  }

  return <main className="flex h-full min-h-0 flex-col bg-gray-50" data-screen-id={screenId} data-screen-state="implemented">
    <header className="flex items-center gap-3 border-b bg-white px-4 py-3"><h1 className="text-sm font-bold">설비 기준정보 관리</h1><span className="text-[11px] text-gray-500">Machine · WorkCenter 실제 계약</span><button aria-label="새로고침" className="ml-auto rounded p-2 hover:bg-gray-100" onClick={() => void refresh()}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} /></button></header>
    <section className="min-h-0 flex-1 overflow-auto p-4">
      {(error || notice) && <div role={error ? 'alert' : 'status'} className={`mb-3 rounded border p-3 text-xs ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-700'}`}><AlertCircle className="mr-2 inline h-4 w-4" />{error || notice}</div>}
      <div className="mb-3 flex flex-wrap items-center gap-2"><input aria-label="설비 검색" value={query} onChange={e => setQuery(e.target.value)} placeholder="코드 · 설비명 · 작업장" className="rounded border bg-white px-3 py-2 text-xs"/><span className="text-xs text-gray-500">{visible.length}대 · 비활성 설비 이력 포함</span>{canWrite && <button className="ml-auto inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-2 text-xs text-white" onClick={() => { reset(); setError(''); setNotice('') }}><Plus className="h-3 w-3"/>설비 등록</button>}</div>
      {canWrite && <form onSubmit={submit} className="mb-3 grid gap-2 rounded border bg-white p-3 sm:grid-cols-3">
        <label className="text-[11px] text-gray-600">설비 코드<input aria-label="설비 코드" value={form.machineCode} disabled={!!editing} required maxLength={30} onChange={e => setForm({ ...form, machineCode: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5 text-xs disabled:bg-gray-100"/></label>
        <label className="text-[11px] text-gray-600">설비명<input aria-label="설비명" value={form.name} required maxLength={100} onChange={e => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5 text-xs"/></label>
        <label className="text-[11px] text-gray-600">작업장<select aria-label="설비 작업장" value={form.workCenterId} required onChange={e => setForm({ ...form, workCenterId: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5 text-xs"><option value="">작업장 선택</option>{workCenters.filter(w => w.isActive).map(w => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</select></label>
        <label className="text-[11px] text-gray-600">모델<input aria-label="모델" value={form.model} onChange={e => setForm({ ...form, model: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5 text-xs"/></label>
        <label className="text-[11px] text-gray-600">제조사<input aria-label="제조사" value={form.manufacturer} onChange={e => setForm({ ...form, manufacturer: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5 text-xs"/></label>
        <label className="text-[11px] text-gray-600">설치일<input aria-label="설치일" type="date" value={form.installDate} onChange={e => setForm({ ...form, installDate: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5 text-xs"/></label>
        <div className="flex gap-2 sm:col-span-3"><button disabled={saving} className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-xs text-white disabled:opacity-50"><Save className="h-3 w-3"/>{editing ? '변경 저장' : '등록 저장'}</button><button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded border px-3 py-1.5 text-xs"><X className="h-3 w-3"/>취소</button></div>
      </form>}
      {busy ? <div className="rounded border bg-white p-8 text-center text-xs text-gray-500">설비 기준정보 조회 중…</div> : visible.length === 0 ? <div className="rounded border bg-white p-8 text-center text-xs text-gray-500">{DESIGN_DEMO_MODE ? '데모 모드에서는 실제 설비 기준정보를 조회하지 않습니다.' : '조건에 맞는 설비가 없습니다.'}</div> : <div className="overflow-x-auto rounded border bg-white"><table className="w-full text-xs"><thead className="bg-gray-100 text-gray-600"><tr><th className="px-3 py-2 text-left">코드</th><th className="px-3 py-2 text-left">설비명</th><th className="px-3 py-2 text-left">작업장</th><th className="px-3 py-2 text-left">모델/제조사</th><th className="px-3 py-2 text-left">상태</th><th className="px-3 py-2 text-left">사용</th>{canWrite && <th className="px-3 py-2 text-right">작업</th>}</tr></thead><tbody>{visible.map(m => <tr key={m.id} data-machine-id={m.id} className="border-t"><td className="px-3 py-2 font-mono">{m.machineCode}</td><td className="px-3 py-2">{m.name}</td><td className="px-3 py-2">{m.workCenter?.code} · {m.workCenter?.name}</td><td className="px-3 py-2">{[m.model, m.manufacturer].filter(Boolean).join(' · ') || '—'}</td><td className="px-3 py-2">{m.statusHistory?.[0]?.status ?? m.currentStatus?.status ?? '상태 이력 없음'}</td><td className="px-3 py-2">{m.isActive ? '활성' : '비활성'}</td>{canWrite && <td className="px-3 py-2 text-right"><button aria-label={`${m.machineCode} 수정`} onClick={() => startEdit(m)} className="mr-2 rounded border px-2 py-1"><Pencil className="h-3 w-3"/></button>{m.isActive && <button aria-label={`${m.machineCode} 비활성화`} disabled={saving} onClick={() => void deactivate(m)} className="rounded border px-2 py-1 text-red-600 disabled:opacity-50">비활성화</button>}</td>}</tr>)}</tbody></table></div>}
      <p className="mt-3 text-[11px] text-gray-500">설비 코드와 작업장 연결, 최근 설비 상태 이력을 표시합니다. 삭제 대신 비활성화하며, 운전/PLC 데이터는 이 화면에서 생성하지 않습니다.</p>
    </section>
  </main>
}
