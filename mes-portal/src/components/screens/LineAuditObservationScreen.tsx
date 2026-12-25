'use client'

import { useCallback, useEffect, useState } from 'react'
import { DESIGN_DEMO_MODE, qualityImprovementApi, type LineAuditObservationDraft } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

type Options = Awaited<ReturnType<typeof qualityImprovementApi.options>>

export default function LineAuditObservationScreen() {
  const { can } = useAuth()
  const write = !DESIGN_DEMO_MODE && can('quality:*')
  const [rows, setRows] = useState<LineAuditObservationDraft[]>([])
  const [options, setOptions] = useState<Options | null>(null)
  const [selected, setSelected] = useState<LineAuditObservationDraft | null>(null)
  const [code, setCode] = useState('')
  const [question, setQuestion] = useState('')
  const [observation, setObservation] = useState('')
  const [workCenterId, setWorkCenterId] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [evidenceDocumentId, setEvidenceDocumentId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (DESIGN_DEMO_MODE) return
    try {
      setError('')
      const [nextRows, nextOptions] = await Promise.all([
        qualityImprovementApi.lineAuditObservations(),
        qualityImprovementApi.options(),
      ])
      setRows(nextRows)
      setOptions(nextOptions)
    } catch (e) {
      setError(e instanceof Error ? e.message : '관찰 초안을 불러오지 못했습니다.')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const reset = () => {
    setSelected(null); setCode(''); setQuestion(''); setObservation('')
    setWorkCenterId(''); setOwnerId(''); setEvidenceDocumentId('')
  }
  const select = (row: LineAuditObservationDraft) => {
    setSelected(row); setCode(row.observationCode); setQuestion(row.question)
    setObservation(row.observation); setWorkCenterId(row.workCenterId)
    setOwnerId(row.ownerId); setEvidenceDocumentId(row.evidenceDocumentId || '')
  }
  const save = async () => {
    if (!write || busy) return
    setBusy(true); setError('')
    try {
      const body = { question, observation, workCenterId, ownerId, evidenceDocumentId: evidenceDocumentId || null }
      if (selected) await qualityImprovementApi.updateLineAuditObservation(selected.id, { ...body, revision: selected.revision })
      else await qualityImprovementApi.createLineAuditObservation({ ...body, observationCode: code })
      reset(); await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : '관찰 초안을 저장하지 못했습니다.')
    } finally { setBusy(false) }
  }

  return <section className="h-full overflow-auto p-5 space-y-4" data-screen-id="mfgq-020">
    <header>
      <h2 className="text-lg font-semibold">라인 Audit 관찰 초안</h2>
      <p className="text-sm text-slate-600">수동 질문과 현장 관찰, 담당자 및 선택적 문서 근거를 기록합니다. 공식 체크리스트·합격 판정·승인 기능은 포함하지 않습니다.</p>
    </header>
    {DESIGN_DEMO_MODE && <p role="note" className="rounded bg-amber-50 p-3">데모 보기 전용 · 합성 관찰 기록만 표시하며 저장은 사용할 수 없습니다.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!DESIGN_DEMO_MODE && <>
      <div className="grid gap-3 rounded border p-4 md:grid-cols-2">
        <label className="grid gap-1 text-sm">관찰 코드<input aria-label="관찰 코드" value={code} disabled={!!selected || !write} onChange={e => setCode(e.target.value)} className="rounded border px-2 py-1" /></label>
        <label className="grid gap-1 text-sm">작업장<select aria-label="작업장" value={workCenterId} disabled={!write} onChange={e => setWorkCenterId(e.target.value)} className="rounded border px-2 py-1"><option value="">선택</option>{options?.workCenters.map(x => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">점검 질문<input aria-label="점검 질문" value={question} disabled={!write} maxLength={240} onChange={e => setQuestion(e.target.value)} className="rounded border px-2 py-1" /></label>
        <label className="grid gap-1 text-sm">담당자<select aria-label="담당자" value={ownerId} disabled={!write} onChange={e => setOwnerId(e.target.value)} className="rounded border px-2 py-1"><option value="">선택</option>{options?.users.map(x => <option key={x.id} value={x.id}>{x.name} ({x.username})</option>)}</select></label>
        <label className="grid gap-1 text-sm md:col-span-2">관찰 메모<textarea aria-label="관찰 메모" value={observation} disabled={!write} maxLength={4000} onChange={e => setObservation(e.target.value)} className="min-h-24 rounded border px-2 py-1" /></label>
        <label className="grid gap-1 text-sm md:col-span-2">근거 문서 선택(선택 사항)<select aria-label="근거 문서" value={evidenceDocumentId} disabled={!write} onChange={e => setEvidenceDocumentId(e.target.value)} className="rounded border px-2 py-1"><option value="">문서 없음</option>{options?.documents.map(x => <option key={x.id} value={x.id}>{x.docNumber} · {x.title} ({x.status})</option>)}</select></label>
        {write && <div className="flex gap-2 md:col-span-2"><button type="button" onClick={save} disabled={busy || !code.trim() && !selected || !question.trim() || !observation.trim() || !workCenterId || !ownerId} className="rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50">{busy ? '저장 중…' : selected ? '초안 수정 저장' : '관찰 초안 등록'}</button>{selected && <button type="button" onClick={reset} className="rounded border px-3 py-2">새 초안</button>}</div>}
      </div>
      <div className="space-y-2" aria-label="관찰 초안 목록">
        <h3 className="font-medium">기록 ({rows.length})</h3>
        {rows.length === 0 ? <p className="text-sm text-slate-500">등록된 관찰 초안이 없습니다.</p> : rows.map(row => <article key={row.id} className="rounded border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{row.observationCode} · {row.question}</strong><span className="text-xs">초안 · 수정 {row.revision}회</span></div>
          <p className="mt-1 text-sm">{row.observation}</p>
          <p className="mt-1 text-xs text-slate-600">{row.workCenter?.code} · 담당 {row.ownerName}{row.evidenceDocument ? ` · 근거 ${row.evidenceDocument.docNumber}` : ''}</p>
          {write && <button type="button" className="mt-2 rounded border px-2 py-1 text-sm" onClick={() => select(row)}>초안 편집</button>}
        </article>)}
      </div>
    </>}
  </section>
}
