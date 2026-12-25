'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DESIGN_DEMO_MODE, equipmentItemReferenceApi, itemApi, machineApi, maintenanceApi, type EquipmentItemReference, type EquipmentItemReferenceKind } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

const PAGE_SIZE = 100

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
  const [machineSearch, setMachineSearch] = useState('')
  const [itemSearch, setItemSearch] = useState('')
  const [maintenanceSearch, setMaintenanceSearch] = useState('')
  const [machinePage, setMachinePage] = useState(1)
  const [itemPage, setItemPage] = useState(1)
  const [maintenancePage, setMaintenancePage] = useState(1)
  const [machinePages, setMachinePages] = useState(1)
  const [itemPages, setItemPages] = useState(1)
  const [maintenanceHasMore, setMaintenanceHasMore] = useState(false)
  const [history, setHistory] = useState<Record<string, unknown[]>>({})
  const [busy, setBusy] = useState(false)
  const [optionsLoading, setOptionsLoading] = useState(false)
  const [maintenanceLoading, setMaintenanceLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const optionsRequest = useRef(0)
  const maintenanceRequest = useRef(0)
  const selectedIds = useRef({ machineId: '', itemId: '' })
  const currentOptions = useRef({ machines, items })
  selectedIds.current = { machineId, itemId }
  currentOptions.current = { machines, items }

  const refresh = useCallback(async () => {
    setError('')
    if (DESIGN_DEMO_MODE) { setRows([]); return }
    if (!isAuth) return
    try { setRows(await equipmentItemReferenceApi.list({ kind })) }
    catch (e) { setError(e instanceof Error ? e.message : '설비 기준 연결을 불러오지 못했습니다.') }
  }, [kind, isAuth])
  useEffect(() => { if (isAuth || DESIGN_DEMO_MODE) void refresh() }, [refresh, isAuth])

  useEffect(() => {
    if (DESIGN_DEMO_MODE || !isAuth) return
    const requestId = ++optionsRequest.current
    setOptionsLoading(true)
    void Promise.all([
      machineApi.list({ search: machineSearch.trim() || undefined, page: machinePage, limit: PAGE_SIZE }),
      itemApi.list({ search: itemSearch.trim() || undefined, isActive: true, page: itemPage, limit: PAGE_SIZE }),
    ]).then(([machineRows, itemRows]) => {
      if (requestId !== optionsRequest.current) return
      const activeMachines = machineRows.data.filter(x => x.isActive)
      const activeItems = itemRows.data.filter(x => x.isActive)
      const selectedMachine = currentOptions.current.machines.find(x => x.id === selectedIds.current.machineId)
      const selectedItem = currentOptions.current.items.find(x => x.id === selectedIds.current.itemId)
      setMachines(selectedMachine && !activeMachines.some(x => x.id === selectedMachine.id) ? [selectedMachine, ...activeMachines] : activeMachines)
      setItems(selectedItem && !activeItems.some(x => x.id === selectedItem.id) ? [selectedItem, ...activeItems] : activeItems)
      setMachinePages(Math.max(1, Math.ceil(machineRows.total / PAGE_SIZE)))
      setItemPages(Math.max(1, Math.ceil(itemRows.total / PAGE_SIZE)))
      setMachineId(current => current || activeMachines[0]?.id || '')
      setItemId(current => current || activeItems[0]?.id || '')
    }).catch(e => {
      if (requestId === optionsRequest.current) setError(e instanceof Error ? e.message : '설비·품목 후보를 불러오지 못했습니다.')
    }).finally(() => {
      if (requestId === optionsRequest.current) setOptionsLoading(false)
    })
  }, [isAuth, machineSearch, itemSearch, machinePage, itemPage])

  useEffect(() => {
    if (DESIGN_DEMO_MODE || !isAuth || !machineId) { setMaintenance([]); setMaintenanceHasMore(false); return }
    const requestId = ++maintenanceRequest.current
    setMaintenanceLoading(true)
    void maintenanceApi.list({ machineId, search: maintenanceSearch.trim() || undefined, page: maintenancePage, limit: PAGE_SIZE }).then(result => {
      if (requestId !== maintenanceRequest.current) return
      setMaintenance(result)
      setMaintenanceHasMore(result.length === PAGE_SIZE)
    }).catch(e => {
      if (requestId === maintenanceRequest.current) setError(e instanceof Error ? e.message : '정비 요청 참조를 불러오지 못했습니다.')
    }).finally(() => {
      if (requestId === maintenanceRequest.current) setMaintenanceLoading(false)
    })
  }, [isAuth, machineId, maintenanceSearch, maintenancePage])

  async function create() {
    if (!canWrite || !machineId || !itemId) return
    setBusy(true); setError(''); setNotice('')
    try {
      await equipmentItemReferenceApi.create({ machineId, itemId, kind, maintenanceRequestId: maintenanceRequestId || undefined, note: note.trim() || undefined })
      setMaintenanceRequestId(''); setNote(''); setNotice('설비·품목 기준 연결을 등록했습니다.'); await refresh()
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
    {!DESIGN_DEMO_MODE && canWrite && <div className="grid gap-3 rounded border p-3 md:grid-cols-2">
      <div className="space-y-1">
        <label>설비 검색<input aria-label="설비 검색" value={machineSearch} onChange={e => { setMachineSearch(e.target.value); setMachinePage(1) }} placeholder="설비 코드 또는 명칭" /></label>
        <label>연결 설비<select aria-label="연결 설비" value={machineId} onChange={e => { setMachineId(e.target.value); setMaintenancePage(1); setMaintenanceSearch(''); setMaintenanceRequestId('') }}><option value="">설비 선택</option>{machines.map(x => <option key={x.id} value={x.id}>{x.machineCode} · {x.name} · {x.workCenter.name}</option>)}</select></label>
        <div className="flex items-center gap-2"><button type="button" disabled={optionsLoading || machinePage <= 1} onClick={() => setMachinePage(p => p - 1)}>이전 설비</button><span>설비 {machinePage}/{machinePages}</span><button type="button" disabled={optionsLoading || machinePage >= machinePages} onClick={() => setMachinePage(p => p + 1)}>다음 설비</button></div>
      </div>
      <div className="space-y-1">
        <label>품목 검색<input aria-label="품목 검색" value={itemSearch} onChange={e => { setItemSearch(e.target.value); setItemPage(1) }} placeholder="품목 코드 또는 명칭" /></label>
        <label>품목 기준정보<select aria-label="연결 품목" value={itemId} onChange={e => setItemId(e.target.value)}><option value="">품목 선택</option>{items.map(x => <option key={x.id} value={x.id}>{x.itemCode} · {x.name} ({x.unit})</option>)}</select></label>
        <div className="flex items-center gap-2"><button type="button" disabled={optionsLoading || itemPage <= 1} onClick={() => setItemPage(p => p - 1)}>이전 품목</button><span>품목 {itemPage}/{itemPages}</span><button type="button" disabled={optionsLoading || itemPage >= itemPages} onClick={() => setItemPage(p => p + 1)}>다음 품목</button></div>
      </div>
      <div className="space-y-1">
        <label>정비 요청 검색<input aria-label="정비 요청 검색" value={maintenanceSearch} onChange={e => { setMaintenanceSearch(e.target.value); setMaintenancePage(1) }} placeholder="PM 번호 또는 제목" /></label>
        <label>정비 요청 참고 (선택)<select aria-label="정비 요청 참고" value={maintenanceRequestId} onChange={e => setMaintenanceRequestId(e.target.value)}><option value="">연결하지 않음</option>{maintenance.map(x => <option key={x.id} value={x.id}>{x.pmNumber} · {x.title} · {x.status}</option>)}</select></label>
        <div className="flex items-center gap-2"><button type="button" disabled={maintenanceLoading || maintenancePage <= 1} onClick={() => setMaintenancePage(p => p - 1)}>이전 정비 요청</button><span>정비 요청 {maintenancePage}페이지</span><button type="button" disabled={maintenanceLoading || !maintenanceHasMore} onClick={() => setMaintenancePage(p => p + 1)}>다음 정비 요청</button></div>
      </div>
      <label>참고 메모<input aria-label="기준 연결 메모" value={note} maxLength={1000} onChange={e => setNote(e.target.value)} placeholder="설치 위치/적용 설비 조건 등" /></label>
      <p className="text-xs text-slate-500">정비 요청 연결은 참고 관계이며 partsUsed 또는 재고/사용 원장을 변경하지 않습니다.</p>
      <button disabled={busy || optionsLoading || !machineId || !itemId} onClick={create}>기준 연결 등록</button>
    </div>}
    {!DESIGN_DEMO_MODE && !canWrite && <p role="note">조회 전용 · 기준 연결 변경 권한이 없습니다.</p>}
    {!DESIGN_DEMO_MODE && <div className="overflow-auto"><table className="w-full text-sm"><thead><tr><th>설비 / 작업장</th><th>품목 / 유형</th><th>정비 요청 참고</th><th>상태 / 개정</th><th>이력</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} data-reference-id={row.id} className="border-t"><td>{row.machine.machineCode} · {row.machine.name}<br />{row.machine.workCenter.code} · {row.machine.workCenter.name}</td><td>{row.item.itemCode} · {row.item.name}<br />{row.kind === 'JIG' ? 'Jig' : '예비부품'} · {row.item.unit}</td><td>{row.maintenanceRequest ? row.maintenanceRequest.pmNumber + ' · ' + row.maintenanceRequest.title + ' (참고)' : '—'}</td><td>{row.isActive ? '활성' : '비활성'} · r{row.revision}</td><td><button onClick={() => showHistory(row.id)}>이력 보기</button>{canWrite && <button disabled={busy} onClick={() => setActive(row, !row.isActive)}>{row.isActive ? '비활성화' : '활성화'}</button>}{history[row.id] && <ul>{history[row.id].map((h, i) => <li key={i}>revision {(h as { revision?: number }).revision} · {(h as { action?: string }).action} · {(h as { actorName?: string }).actorName}</li>)}</ul>}</td></tr>)}</tbody></table></div>}
    {!DESIGN_DEMO_MODE && optionsLoading && <p role="status">기준정보 후보를 불러오는 중입니다.</p>}
    {!DESIGN_DEMO_MODE && !rows.length && !error && <p>등록된 기준 연결이 없습니다.</p>}
  </section>
}
