'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Clock, RefreshCw, Wrench, XCircle, CheckCircle } from 'lucide-react'
import { DESIGN_DEMO_MODE, machineApi, type Machine, type MachineStatusLog, type MachineStatus } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

type Mode = 'line-stop' | 'equipment-downtime'
const statusLabel: Record<MachineStatus, string> = { RUNNING: '가동', IDLE: '대기', DOWN: '정지', PM: '보전', SETUP: '준비' }
const fmt = (value: string) => new Date(value).toLocaleString('ko-KR')
const minutes = (from: string, to?: string | null) => Math.max(0, Math.floor((new Date(to ?? Date.now()).getTime() - new Date(from).getTime()) / 60000))

export default function MachineDowntimeScreen({ mode = 'equipment-downtime' }: { mode?: Mode } = {}) {
  const { can } = useAuth()
  const canWrite = !DESIGN_DEMO_MODE && can('machine:*')
  const [machines, setMachines] = useState<Machine[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [selected, setSelected] = useState<Machine | null>(null)
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const title = mode === 'line-stop' ? 'Line Stop 현황' : '설비 유실 등록/분석'

  const reload = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const page = await machineApi.list({ page: 1, limit: 100 })
      setMachines(page.data ?? [])
      const id = selectedId || page.data?.[0]?.id || ''
      if (id) {
        const row = await machineApi.get(id)
        setSelected(row); setSelectedId(id)
      } else setSelected(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '설비 상태 이력을 불러오지 못했습니다.')
      setSelected(null)
    } finally { setLoading(false) }
  }, [selectedId])

  useEffect(() => { void reload() }, [reload, tick])
  const history = useMemo(() => (selected?.statusHistory ?? []).filter(x => x.status === 'DOWN'), [selected])
  const latest: MachineStatusLog | undefined = selected?.statusHistory?.[0]
  const canStartStop = !!latest && ['RUNNING', 'IDLE', 'SETUP'].includes(latest.status)
  const canResume = latest?.status === 'DOWN'

  const change = async (status: MachineStatus) => {
    if (!canWrite || !selectedId || !reason.trim()) return
    setSaving(true); setError(null)
    try {
      await machineApi.changeStatus(selectedId, status, reason.trim())
      setReason('')
      setTick(v => v + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : '설비 상태 변경을 저장하지 못했습니다.')
    } finally { setSaving(false) }
  }

  return (
    <main className="flex h-full flex-col overflow-hidden bg-gray-50">
      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <Wrench className="h-4 w-4 text-amber-600" />
        <h1 className="text-sm font-bold text-gray-900">{title}</h1>
        <span className="text-[11px] text-gray-500">설비 상태 로그의 실제 시작·종료 시각과 입력 사유만 표시</span>
        <button type="button" onClick={() => setTick(v => v + 1)} className="ml-auto rounded p-2 text-gray-500 hover:bg-gray-100" aria-label="새로고침"><RefreshCw className="h-4 w-4" /></button>
      </header>
      <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
        {error && <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700"><AlertCircle className="mr-2 inline h-4 w-4" />{error}</div>}
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-3">
          <label className="flex min-w-64 flex-col gap-1 text-[11px] text-gray-600">설비
            <select aria-label="설비 선택" value={selectedId} onChange={e => setSelectedId(e.target.value)} className="rounded border px-3 py-2 text-xs">
              <option value="">설비 선택</option>
              {machines.map(m => <option key={m.id} value={m.id}>{m.machineCode} · {m.name}</option>)}
            </select>
          </label>
          <div className="text-xs text-gray-600">현재 상태: <b>{latest ? statusLabel[latest.status] : '상태 이력 없음'}</b></div>
          {canWrite && (
            <>
              <label className="flex min-w-64 flex-1 flex-col gap-1 text-[11px] text-gray-600">상태 변경 사유
                <input value={reason} onChange={e => setReason(e.target.value)} maxLength={500} placeholder={canResume ? '복귀 사유를 입력하세요' : '정지 사유를 입력하세요'} className="rounded border px-3 py-2 text-xs" />
              </label>
              {canStartStop && <button type="button" disabled={saving || !reason.trim()} onClick={() => void change('DOWN')} className="inline-flex items-center gap-2 rounded bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"><XCircle className="h-4 w-4" />정지 등록</button>}
              {canResume && <button type="button" disabled={saving || !reason.trim()} onClick={() => void change('IDLE')} className="inline-flex items-center gap-2 rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"><CheckCircle className="h-4 w-4" />가동 복귀</button>}
            </>
          )}
          {DESIGN_DEMO_MODE && <span className="text-[11px] text-indigo-700">데모 조회 전용</span>}
        </div>
        <section className="min-h-48 overflow-hidden rounded-lg border bg-white">
          <div className="border-b px-4 py-3 text-xs font-semibold text-gray-700">최근 DOWN 이력 {selected?.statusHistory?.length === 10 && <span className="font-normal text-gray-400">(최근 10개 상태 로그 범위)</span>}</div>
          {loading ? <div className="p-8 text-center text-xs text-gray-400">상태 이력 조회 중…</div> :
           !selectedId ? <div className="p-8 text-center text-xs text-gray-400">설비를 선택하세요.</div> :
           history.length === 0 ? <div className="p-8 text-center text-xs text-gray-400">기록된 DOWN 상태 이력이 없습니다.</div> :
           <div className="divide-y">
             {history.map(row => <article key={row.id} className="grid gap-2 px-4 py-3 text-xs md:grid-cols-[1fr_1fr_1fr_2fr]">
               <div><span className="text-gray-400">정지 시작</span><div className="font-medium">{fmt(row.startedAt)}</div></div>
               <div><span className="text-gray-400">종료 시각</span><div className="font-medium">{row.endedAt ? fmt(row.endedAt) : '진행 중'}</div></div>
               <div><span className="text-gray-400">경과</span><div className="inline-flex items-center gap-1 font-medium"><Clock className="h-3 w-3" />{minutes(row.startedAt, row.endedAt)}분</div></div>
               <div><span className="text-gray-400">입력 사유</span><div className="font-medium">{row.reason?.trim() || '사유 미입력'}</div></div>
             </article>)}
           </div>}
        </section>
        <p className="text-[10px] text-gray-500">표시 범위는 설비 API가 반환하는 최근 10개 상태 로그입니다. 이벤트 원문과 원인 미입력 건에 대해 추가 추정하지 않습니다.</p>
      </section>
    </main>
  )
}
