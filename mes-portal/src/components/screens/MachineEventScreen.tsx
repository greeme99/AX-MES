'use client'

import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { DESIGN_DEMO_MODE, machineApi, type Machine, type MachineEvent } from '@/lib/api-client'

function stamp(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('ko-KR') }

export default function MachineEventScreen() {
  const [events, setEvents] = useState<MachineEvent[]>([])
  const [machines, setMachines] = useState<Machine[]>([])
  const [machineId, setMachineId] = useState('')
  const [eventType, setEventType] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => { let active = true; setBusy(true); setError(''); if (DESIGN_DEMO_MODE) { setMachines([]); setEvents([]); setBusy(false); return () => { active = false } }; Promise.all([machineApi.list({ page: 1, limit: 100 }), machineApi.events({ machineId: machineId || undefined, eventType: eventType || undefined, limit: 100 })]).then(([m, e]) => { if (active) { setMachines(m.data ?? []); setEvents(e ?? []) } }).catch(err => { if (active) setError(err instanceof Error ? err.message : '설비 이벤트를 조회하지 못했습니다.') }).finally(() => { if (active) setBusy(false) }); return () => { active = false } }, [machineId, eventType, tick])
  return <main className="flex h-full min-h-0 flex-col bg-gray-50" data-screen-id="prod-031" data-screen-state="implemented">
    <header className="flex items-center gap-3 border-b bg-white px-4 py-3"><h1 className="text-sm font-bold">장치/성능 관리</h1><span className="text-[11px] text-gray-500">저장된 설비 이벤트 조회 · 실측 이벤트만</span><button aria-label="새로고침" className="ml-auto rounded p-2 hover:bg-gray-100" onClick={() => setTick(n => n + 1)}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`}/></button></header>
    <section className="min-h-0 flex-1 overflow-auto p-4"><div className="mb-3 flex flex-wrap gap-2"><select aria-label="이벤트 설비" value={machineId} onChange={e => setMachineId(e.target.value)} className="rounded border bg-white px-3 py-2 text-xs"><option value="">전체 설비</option>{machines.map(m => <option key={m.id} value={m.id}>{m.machineCode} · {m.name}</option>)}</select><select aria-label="이벤트 유형" value={eventType} onChange={e => setEventType(e.target.value)} className="rounded border bg-white px-3 py-2 text-xs"><option value="">전체 이벤트 유형</option>{['STATUS', 'ALARM', 'SENSOR'].map(t => <option key={t} value={t}>{t}</option>)}</select><span className="self-center text-xs text-gray-500">최근 {events.length}건</span></div>
      {error ? <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div> : busy ? <div className="rounded border bg-white p-8 text-center text-xs text-gray-500">설비 이벤트 조회 중…</div> : events.length === 0 ? <div className="rounded border bg-white p-8 text-center text-xs text-gray-500">{DESIGN_DEMO_MODE ? '데모 모드에서는 저장된 실 설비 이벤트를 조회하지 않습니다.' : '저장된 설비 이벤트가 없습니다.'}</div> : <div className="overflow-x-auto rounded border bg-white"><table className="w-full text-xs"><thead className="bg-gray-100 text-gray-600"><tr><th className="px-3 py-2 text-left">발생 시각</th><th className="px-3 py-2 text-left">설비</th><th className="px-3 py-2 text-left">유형</th><th className="px-3 py-2 text-left">코드</th><th className="px-3 py-2 text-left">값</th><th className="px-3 py-2 text-left">심각도</th><th className="px-3 py-2 text-left">수신 시각</th></tr></thead><tbody>{events.map(e => <tr key={e.id} data-event-id={e.id} className="border-t"><td className="whitespace-nowrap px-3 py-2">{stamp(e.occurredAt)}</td><td className="px-3 py-2">{e.machine?.machineCode ?? e.machineId} · {e.machine?.name ?? ''}</td><td className="px-3 py-2">{e.eventType}</td><td className="px-3 py-2">{e.eventCode ?? '—'}</td><td className="px-3 py-2">{e.eventValue ?? '—'}</td><td className="px-3 py-2">{e.severity ?? '—'}</td><td className="whitespace-nowrap px-3 py-2">{stamp(e.receivedAt)}</td></tr>)}</tbody></table></div>}
      <p className="mt-3 text-[11px] text-gray-500">이 화면은 `/api/machines/events`에 저장된 이벤트만 조회합니다. PLC 실연동, 성능/가동률 산출은 제공하지 않습니다.</p>
    </section>
  </main>
}
