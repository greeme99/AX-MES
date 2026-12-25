'use client'

import { useEffect, useRef, useState } from 'react'
import {
  DESIGN_DEMO_MODE, equipmentItemReferenceApi, inventoryApi, machineApi,
  type EquipmentItemReference, type InventoryStock, type Machine,
} from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

const PAGE_SIZE = 25

export default function SparePartsStockScreen() {
  const { isAuth } = useAuth()
  const [machineSearch, setMachineSearch] = useState('')
  const [machinePage, setMachinePage] = useState(1)
  const [machines, setMachines] = useState<Machine[]>([])
  const [machineTotal, setMachineTotal] = useState(0)
  const [selectedMachine, setSelectedMachine] = useState<Machine | null>(null)
  const [machineLoading, setMachineLoading] = useState(false)
  const [machineError, setMachineError] = useState('')

  const [partSearch, setPartSearch] = useState('')
  const [partPage, setPartPage] = useState(1)
  const [parts, setParts] = useState<EquipmentItemReference[]>([])
  const [partTotal, setPartTotal] = useState(0)
  const [selectedPart, setSelectedPart] = useState<EquipmentItemReference | null>(null)
  const [partLoading, setPartLoading] = useState(false)
  const [partError, setPartError] = useState('')

  const [stockPage, setStockPage] = useState(1)
  const [stocks, setStocks] = useState<InventoryStock[]>([])
  const [stockTotal, setStockTotal] = useState(0)
  const [stockLoading, setStockLoading] = useState(false)
  const [stockError, setStockError] = useState('')
  const machineRequest = useRef(0)
  const partRequest = useRef(0)
  const stockRequest = useRef(0)

  useEffect(() => {
    if (DESIGN_DEMO_MODE || !isAuth) return
    const requestId = ++machineRequest.current
    setMachineLoading(true)
    setMachineError('')
    void machineApi.list({ search: machineSearch.trim() || undefined, page: machinePage, limit: PAGE_SIZE })
      .then(result => {
        if (requestId !== machineRequest.current) return
        setMachines(result.data)
        setMachineTotal(result.total)
      })
      .catch(error => {
        if (requestId === machineRequest.current) setMachineError(error instanceof Error ? error.message : '설비 목록을 불러오지 못했습니다.')
      })
      .finally(() => {
        if (requestId === machineRequest.current) setMachineLoading(false)
      })
  }, [isAuth, machineSearch, machinePage])

  useEffect(() => {
    if (DESIGN_DEMO_MODE || !isAuth || !selectedMachine) {
      setParts([])
      setPartTotal(0)
      return
    }
    const requestId = ++partRequest.current
    setPartLoading(true)
    setPartError('')
    void equipmentItemReferenceApi.page({
      machineId: selectedMachine.id, kind: 'SPARE_PART', activeOnly: true,
      search: partSearch.trim() || undefined, page: partPage, limit: PAGE_SIZE,
    }).then(result => {
      if (requestId !== partRequest.current) return
      setParts(result.data)
      setPartTotal(result.total)
    }).catch(error => {
      if (requestId === partRequest.current) setPartError(error instanceof Error ? error.message : '설비의 예비부품 연결을 불러오지 못했습니다.')
    }).finally(() => {
      if (requestId === partRequest.current) setPartLoading(false)
    })
  }, [isAuth, selectedMachine, partSearch, partPage])

  useEffect(() => {
    if (DESIGN_DEMO_MODE || !isAuth || !selectedPart) {
      setStocks([])
      setStockTotal(0)
      return
    }
    const requestId = ++stockRequest.current
    setStockLoading(true)
    setStockError('')
    void inventoryApi.stocksPage({ itemId: selectedPart.itemId, page: stockPage, limit: PAGE_SIZE })
      .then(result => {
        if (requestId !== stockRequest.current) return
        setStocks(result.data)
        setStockTotal(result.total)
      }).catch(error => {
        if (requestId === stockRequest.current) setStockError(error instanceof Error ? error.message : '재고 원장을 불러오지 못했습니다.')
      }).finally(() => {
        if (requestId === stockRequest.current) setStockLoading(false)
      })
  }, [isAuth, selectedPart, stockPage])

  if (DESIGN_DEMO_MODE) {
    return <section className="p-4 space-y-3 text-[12px]" data-testid="spare-parts-demo">
      <h2 className="text-[14px] font-bold">Spare Parts 현재고 조회</h2>
      <p className="rounded border border-blue-200 bg-blue-50 p-3 text-blue-800">
        데모 읽기 전용 · 아래는 화면 확인용 고정 fixture이며 실제 설비 연결이나 재고 수량을 나타내지 않습니다.
      </p>
      <div className="overflow-x-auto rounded border border-gray-200 bg-white">
        <table className="w-full text-left"><thead><tr className="border-b bg-gray-50 text-gray-500"><th className="p-2">설비 예시</th><th className="p-2">예비부품 예시</th><th className="p-2">단위</th><th className="p-2">재고</th></tr></thead>
          <tbody><tr><td className="p-2">DEMO-EQP-001</td><td className="p-2">DEMO-SPARE-001 · 필터</td><td className="p-2">fixture 미지정</td><td className="p-2">실재고 조회 안 함</td></tr></tbody>
        </table>
      </div>
      <p className="text-gray-500">설비별 예약·할당·사용량은 이 화면에서 계산하지 않습니다.</p>
    </section>
  }

  const pages = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE))
  const pager = (label: string, page: number, total: number, setPage: (page: number) => void) =>
    <div className="flex items-center gap-2 text-[11px] text-gray-500">
      <span>{label} {total.toLocaleString()}건 · {page}/{pages(total)}페이지</span>
      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-2 py-1 disabled:opacity-40">이전</button>
      <button type="button" disabled={page >= pages(total)} onClick={() => setPage(page + 1)} className="rounded border px-2 py-1 disabled:opacity-40">다음</button>
    </div>

  return <section className="p-4 space-y-4 overflow-auto text-[12px]" data-testid="spare-parts-stock">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-[14px] font-bold">Spare Parts 현재고 조회</h2><p className="mt-1 text-gray-500">기준 연결된 품목의 실제 InventoryStock 원장 행을 위치·LOT별로 조회합니다. 설비별 합산·예약·사용량은 계산하지 않습니다.</p></div>
      {selectedMachine && <div className="text-right text-gray-600">선택 설비 <strong>{selectedMachine.machineCode} · {selectedMachine.name}</strong><p>{selectedMachine.workCenter.code} · {selectedMachine.workCenter.name}</p></div>}
    </div>
    {!isAuth && <p role="status" className="rounded border bg-gray-50 p-3">로그인 후 권한 범위의 설비 기준 연결과 현재고를 조회할 수 있습니다.</p>}
    {isAuth && <div className="grid gap-4 xl:grid-cols-2">
      <section className="rounded border bg-white p-3 space-y-2">
        <h3 className="font-semibold">설비 검색</h3>
        <input aria-label="설비 검색" value={machineSearch} onChange={e => { setMachineSearch(e.target.value); setMachinePage(1) }} placeholder="설비 코드 또는 명" className="w-full rounded border px-2 py-1.5" />
        {machineLoading && <p role="status">설비 검색 중…</p>}
        {machineError && <p role="alert" className="text-red-600">{machineError}</p>}
        {!machineLoading && !machineError && machines.length === 0 && <p className="text-gray-500">설비 검색 결과가 없습니다.</p>}
        <div className="space-y-1">{machines.map(machine => <button type="button" key={machine.id} onClick={() => { setSelectedMachine(machine); setPartPage(1); setPartSearch(''); setSelectedPart(null); setStockPage(1) }} aria-pressed={selectedMachine?.id === machine.id} className="flex w-full justify-between rounded border px-2 py-2 text-left aria-pressed:border-blue-500 aria-pressed:bg-blue-50">
          <span>{machine.machineCode} · {machine.name}</span><span className="text-gray-500">{machine.workCenter.code}</span>
        </button>)}</div>
        {pager('설비', machinePage, machineTotal, setMachinePage)}
      </section>
      <section className="rounded border bg-white p-3 space-y-2">
        <h3 className="font-semibold">연결 예비부품</h3>
        {!selectedMachine && <p className="text-gray-500">설비를 선택하세요.</p>}
        {selectedMachine && <>
          <input aria-label="예비부품 검색" value={partSearch} onChange={e => { setPartSearch(e.target.value); setPartPage(1) }} placeholder="품목 코드 또는 명" className="w-full rounded border px-2 py-1.5" />
          {partLoading && <p role="status">예비부품 검색 중…</p>}
          {partError && <p role="alert" className="text-red-600">{partError}</p>}
          {!partLoading && !partError && parts.length === 0 && <p className="text-gray-500">활성 예비부품 연결이 없습니다.</p>}
          <div className="space-y-1">{parts.map(reference => <button type="button" key={reference.id} onClick={() => { setSelectedPart(reference); setStockPage(1) }} aria-pressed={selectedPart?.id === reference.id} className="flex w-full justify-between rounded border px-2 py-2 text-left aria-pressed:border-blue-500 aria-pressed:bg-blue-50">
            <span>{reference.item.itemCode} · {reference.item.name}</span><span>{reference.item.unit}</span>
          </button>)}</div>
          {pager('예비부품 연결', partPage, partTotal, setPartPage)}
        </>}
      </section>
    </div>}
    {isAuth && selectedPart && <section className="rounded border bg-white p-3 space-y-2">
      <h3 className="font-semibold">위치·LOT별 재고 원장 · {selectedPart.item.itemCode} ({selectedPart.item.unit})</h3>
      <p className="text-gray-500">동일 품목이 여러 설비에 연결되어도 재고 원장을 한 번 표시합니다. 수량 단위가 다르면 변환하지 않고 경고합니다.</p>
      {stockLoading && <p role="status">재고 원장 조회 중…</p>}
      {stockError && <p role="alert" className="text-red-600">{stockError}</p>}
      {!stockLoading && !stockError && stockTotal === 0 && <p role="status">예비부품 연결은 있으나 현재 재고 원장 행이 없습니다. 이는 0 수량 행과 구분됩니다.</p>}
      {!stockLoading && !stockError && stockTotal > 0 && <>
        <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b bg-gray-50 text-gray-500"><th className="p-2">위치</th><th className="p-2">LOT</th><th className="p-2">현재고</th><th className="p-2">할당수량</th><th className="p-2">가용수량</th><th className="p-2">원장 단위</th></tr></thead>
          <tbody>{stocks.map(stock => <tr key={stock.id} data-stock-id={stock.id} className="border-b"><td className="p-2">{stock.locationCode}</td><td className="p-2">{stock.lotNo || '—'}</td><td className="p-2">{stock.qtyOnHand}</td><td className="p-2">{stock.qtyAllocated}</td><td className="p-2">{stock.qtyAvailable}</td><td className="p-2">{stock.unitCode}{stock.unitCode !== selectedPart.item.unit && <span role="alert" className="ml-2 text-amber-700">단위 불일치 · 변환/합산 안 함</span>}</td></tr>)}</tbody>
        </table></div>
        {pager('재고 원장', stockPage, stockTotal, setStockPage)}
      </>}
    </section>}
  </section>
}
