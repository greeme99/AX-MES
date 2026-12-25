'use client'

import { useCallback, useEffect, useState } from 'react'
import { DESIGN_DEMO_MODE, equipmentItemReferenceApi, itemApi, machineApi, maintenanceApi, type EquipmentItemReference, type EquipmentItemReferenceKind } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

export default function EquipmentItemReferenceScreen({ kind }: { kind: EquipmentItemReferenceKind }) {
  const { can, isAuth } = useAuth()
  const canWrite = !DESIGN_DEMO_MODE && can('machine:*')
  const isJig = kind === 'JIG'
  const [rows, setRows] = useState<EquipmentItemReference[]>([])
  const [machines, setMachines] = useState<Awaited<ReturnType<typeof machineApi.list>>['data']>([])
  const [items, setItems] = useState<Awaited<ReturnType<typeof itemApi.list>>['data']>([])
  const [maintenance, setMaintenance] = useState<Awaited<ReturnType<typeof maintenanceApi.list>>>([])
  const [machineId, setMachineId] = useState('')
  const [itemId, setItemId] = useState('')
  const [maintenanceRequestId, setMaintenanceRequestId] = useState('')
  const [note, setNote] = useState('')
  const [history, setHistory] = useState<Record<string, unknown[]>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setError('')
    if (DESIGN_DEMO_MODE) { setRows([]); setMachines([]); setItems([]); setMaintenance([]); return }
    if (!isAuth) return
    try {
      const [refs, machineRows, itemRows] = await Promise.all([
        equipmentItemReferenceApi.list({ kind }),
        machineApi.list({ page: 1, limit: 100 }),
        itemApi.list({ isActive: true, page: 1, limit: 100 }),
      ])
      setRows(refs)
      setMachines(machineRows.data.filter(x => x.isActive))
      setItems(itemRows.data.filter(x => x.isActive))
      setMachineId(current => current || machineRows.data.find(x => x.isActive)?.id || '')
      setItemId(current => current || itemRows.data.find(x => x.isActive)?.id || '')
    } catch (e) { setError(e instanceof Error ? e.message : '설비 기준 연결을 불러오지 못했습니다.') }
  }, [kind, isAuth])
  useEffect(() => { if (isAuth || DESIGN_DEMO_MODE) void refresh() }, [refresh, isAuth])
  useEffect(() => {
    if (DESIGN_DEMO_MODE || !machineId) { setMaintenance([]); setMaintenanceRequestId(''); return }
    void maintenanceApi.list({ machineId, limit: 200 }).then(setMaintenance).catch(e => setError(e instanceof Error ? e.message : '정비 요청 참조를 불러오지 못했습니다.'))
  }, [machineId])

  async function create() {
    if (!canWrite || !machineId || !itemId) return
    setBusy(true); setError(''); setNotice('')
    try {
      await equipmentItemReferenceApi.create({ machineId, itemId, kind, maintenanceRequestId: maintenanceRequestId || undefined, note: note.trim() || undefined })
      setNote(''); setMaintenanceRequestId(''); setNotice('설비·품목 기준 연결을 등록했습니다.'); await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : '연결 등록에 실패했습니다.') }
    finally { setBusy(false) }
  }
  async function setActive(row: EquipmentItemReference, isActive: boolean) {
    if (!canWrite) return
    setBusy(true); setError(''); setNotice('')
    try { await equipmentItemReferenceApi.update(row.id, { revision: row.revision, isActive }); setNotice(isActive ? '기준 연결을 활성화했습니다.' : '기준 연결을 비활성화했습니다.'); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : '변경에 실패했습니다.') }
    finally { setBusy(false) }
  }
  async function showHistory(id: string) {
    try { const entries = await equipmentItemReferenceApi.history(id); setHistory(current => ({ ...current, [id]: entries })) }
    catch (e) { setError(e instanceof Error ? e.message : '이력을 불러오지 못했습니다.') }
  }

  return <section className="h-full overflow-auto p-5 space-y-4" data-equipment-item-kind={kind}>
    <header>
      <h2 className="text-lg font-semibold">{isJig ? 'Jig 기준정보 연결' : '예비부품 설비 매핑'}</h2>
      <p className="text-sm text-slate-600">기존 설비·작업장·품목 및 선택한 정비 요청을 참조로 연결합니다. 재고 수량, 수불, 실제 사용 실적은 기록하거나 계산하지 않습니다.</p>
    </header>
    {DESIGN_DEMO_MODE && <p role="note" className="rounded bg-amber-50 p-3">데모 보기 전용 · 실제 설비 및 품목 참조가 없어 빈 상태로 표시합니다. 저장 요청은 보내지 않습니다.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {notice && <p role="status" className="text-green-700">{notice}</p>}
    {!DESIGN_DEMO_MODE && canWrite && <div className="grid gap-2 rounded border p-3 md:grid-cols-2">
      <label>설비<select aria-label="연결 설비" value={machineId} onChange={e => setMachineId(e.target.value)}><option value="">설비 선택</option>{machines.map(x => <option key={x.id} value={x.id}>{x.machineCode} · {x.name} · {x.workCenter.name}</option>)}</select></label>
      <label>품목 기준정보<select aria-label="연결 품목" value={itemId} onChange={e => setItemId(e.target.value)}><option value="">품목 선택</option>{items.map(x => <option key={x.id} value={x.id}>{x.itemCode} · {x.name} ({x.unit})</option>)}</select></label>
      <label>정비 요청 참고 (선택)<select aria-label="정비 요청 참고" value={maintenanceRequestId} onChange={e => setMaintenanceRequestId(e.target.value)}><option value="">연결하지 않음</option>{maintenance.map(x => <option key={x.id} value={x.id}>{x.pmNumber} · {x.title} · {x.status}</option>)}</select></label>
      <label>참고 메모<input aria-label="기준 연결 메모" value={note} maxLength={1000} onChange={e => setNote(e.target.value)} placeholder="설치 위치/적용 설비 조건 등" /></label>
      <p className="text-xs text-slate-500">정비 요청 연결은 참고 관계이며 partsUsed 또는 재고/사용 원장을 변경하지 않습니다.</p>
      <p role="note" className="text-xs text-amber-700">설비와 품목 후보는 각 API 첫 페이지 최대 100건입니다. 전체 검색·다음 페이지는 지원하지 않아 100건 초과 시 목록에 안 보이는 항목은 연결할 수 없습니다.</p>
      <button disabled={busy || !machineId || !itemId} onClick={create}>기준 연결 등록</button>
    </div>}
    {!DESIGN_DEMO_MODE && !canWrite && <p role="note">조회 전용 · 기준 연결 변경 권한이 없습니다.</p>}
    {!DESIGN_DEMO_MODE && <div className="overflow-auto"><table className="w-full text-sm"><thead><tr><th>설비 / 작업장</th><th>품목 / 유형</th><th>정비 요청 참고</th><th>상태 / 개정</th><th>메모</th><th>이력</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} data-reference-id={row.id} className="border-t"><td>{row.machine.machineCode} · {row.machine.name}<br />{row.machine.workCenter.code} · {row.machine.workCenter.name}</td><td>{row.item.itemCode} · {row.item.name}<br />{row.kind === 'JIG' ? 'Jig' : '예비부품'} · {row.item.unit}</td><td>{row.maintenanceRequest ? row.maintenanceRequest.pmNumber + ' · ' + row.maintenanceRequest.title + ' (참고)' : '—'}</td><td>{row.isActive ? '활성' : '비활성'} · r{row.revision}</td><td>{row.note || '—'}</td><td><button onClick={() => showHistory(row.id)}>이력 보기</button>{canWrite && <button disabled={busy} onClick={() => setActive(row, !row.isActive)}>{row.isActive ? '비활성화' : '활성화'}</button>}{history[row.id] && <ul>{history[row.id].map((h, i) => <li key={i}>revision {(h as { revision?: number }).revision} · {(h as { action?: string }).action} · {(h as { actorName?: string }).actorName}</li>)}</ul>}</td></tr>)}</tbody></table></div>}
    {!DESIGN_DEMO_MODE && !rows.length && !error && <p>등록된 기준 연결이 없습니다.</p>}
  </section>
}
