'use client'
import { useCallback, useEffect, useState } from 'react'
import { DESIGN_DEMO_MODE, Inspection, Shipment, ShipmentHold, shipmentApi, shipmentHoldApi, workOrderApi, inspectionApi } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

export default function ShipmentHoldScreen() {
  const { can, user } = useAuth()
  const [shipments,setShipments]=useState<Shipment[]>([])
  const [shipmentId,setShipmentId]=useState('')
  const [holds,setHolds]=useState<ShipmentHold[]>([])
  const [workOrders,setWorkOrders]=useState<any[]>([])
  const [woId,setWoId]=useState('')
  const [inspections,setInspections]=useState<Inspection[]>([])
  const [inspectionId,setInspectionId]=useState('')
  const [reason,setReason]=useState('')
  const [releaseReason,setReleaseReason]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const canCreate=!DESIGN_DEMO_MODE && can('quality:*')
  const canRelease=!DESIGN_DEMO_MODE && ['ADMIN','MANAGER'].includes(user?.roleCode || '') && can('quality:*')
  const refresh=useCallback(async()=>{
    if(DESIGN_DEMO_MODE||!shipmentId){setHolds([]);return}
    try {setError('');setHolds(await shipmentHoldApi.list(shipmentId))}
    catch(e){setError(e instanceof Error?e.message:'HOLD 이력 조회 실패')}
  },[shipmentId])
  useEffect(()=>{if(DESIGN_DEMO_MODE)return;shipmentApi.list({scope:'plan',page:1,limit:100}).then(r=>setShipments(r.data||[])).catch(e=>setError(e instanceof Error?e.message:'출하 목록 조회 실패'))},[])
  useEffect(()=>{void refresh()},[refresh])
  useEffect(()=>{let cancelled=false;setWorkOrders([]);setWoId('');setInspections([]);setInspectionId('')
    const s=shipments.find(x=>x.id===shipmentId);if(!s?.lotId)return
    workOrderApi.list({search:s.lotId,page:1,limit:100}).then(r=>{if(!cancelled)setWorkOrders((r.data||[]).filter(w=>w.item.id===s.itemId&&w.lotNo===s.lotId))}).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:'작업지시 조회 실패')})
    return()=>{cancelled=true}
  },[shipmentId,shipments])
  useEffect(()=>{let cancelled=false;setInspections([]);setInspectionId('')
    if(!woId)return
    inspectionApi.list({workOrderId:woId,inspectionType:'OUTGOING',page:1,limit:100}).then(r=>{if(!cancelled)setInspections(r.data||[])}).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:'출하검사 조회 실패')})
    return()=>{cancelled=true}
  },[woId])
  async function create(){setBusy(true);setError('');try{await shipmentHoldApi.create(shipmentId,{workOrderId:woId,inspectionId,reason});setReason('');await refresh()}catch(e){setError(e instanceof Error?e.message:'HOLD 등록 실패')}finally{setBusy(false)}}
  async function release(hold:ShipmentHold){setBusy(true);setError('');try{await shipmentHoldApi.release(shipmentId,hold.id,releaseReason);setReleaseReason('');await refresh()}catch(e){setError(e instanceof Error?e.message:'HOLD 해제 실패')}finally{setBusy(false)}}
  return <section className="h-full overflow-auto p-4 space-y-4">
    <header><h1 className="text-lg font-semibold">출하 HOLD 기록</h1><p className="text-sm text-amber-800">이 화면은 내부 HOLD 대장을 관리합니다. 현재 출하 전송 API와 연결된 자동 출하 차단 기능은 없습니다.</p></header>
    {DESIGN_DEMO_MODE?<div role="status" className="rounded border bg-amber-50 p-4">데모 읽기 전용입니다. 실제 API에 연결하지 않으며 등록·해제할 수 없습니다.</div>:<>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm">출하 계획<select aria-label="출하 계획" className="block w-full border p-2" value={shipmentId} onChange={e=>setShipmentId(e.target.value)}><option value="">선택</option>{shipments.map(s=><option key={s.id} value={s.id}>{s.shipmentId} · {s.item.itemCode} · LOT {s.lotId||'미지정'} · {s.status}</option>)}</select></label>
        <div className="text-sm self-end">정확한 품목·LOT 일치 작업지시만 후보로 표시합니다. 검사 결과에 따른 자동 HOLD는 적용하지 않습니다.</div>
      </div>
      {canCreate&&shipmentId&&<div className="grid gap-3 md:grid-cols-4 items-end rounded border p-3">
        <label className="text-sm">작업지시<select aria-label="작업지시" className="block w-full border p-2" value={woId} onChange={e=>setWoId(e.target.value)}><option value="">선택</option>{workOrders.map(w=><option key={w.id} value={w.id}>{w.woNumber} · {w.lotNo}</option>)}</select></label>
        <label className="text-sm">출하검사<select aria-label="출하검사" className="block w-full border p-2" value={inspectionId} onChange={e=>setInspectionId(e.target.value)}><option value="">선택</option>{inspections.map(i=><option key={i.id} value={i.id}>{i.inspectedAt} · {i.result}</option>)}</select></label>
        <label className="text-sm md:col-span-1">등록 사유<input aria-label="등록 사유" className="block w-full border p-2" minLength={5} value={reason} onChange={e=>setReason(e.target.value)} /></label>
        <button disabled={busy||!woId||!inspectionId||reason.trim().length<5} onClick={create} className="rounded bg-red-700 px-3 py-2 text-white disabled:opacity-40">HOLD 기록</button>
      </div>}
      {shipmentId&&<div className="space-y-3"><h2 className="font-medium">HOLD 이력</h2>{holds.length===0?<p className="text-sm text-gray-500">기록이 없습니다.</p>:holds.map(h=><article key={h.id} className="rounded border p-3 text-sm"><div className="flex justify-between"><strong>{h.status==='ACTIVE'?'활성':'해제'} · LOT {h.lotNo}</strong><span>{new Date(h.createdAt).toLocaleString()}</span></div><p>등록: {h.createdByName} ({h.createdByRole}) · {h.reason}</p>{h.status==='ACTIVE'&&canRelease&&<div className="mt-2 flex gap-2"><input aria-label="해제 사유" className="border p-2" minLength={5} value={releaseReason} onChange={e=>setReleaseReason(e.target.value)} /><button disabled={busy||releaseReason.trim().length<5} onClick={()=>release(h)} className="rounded border px-3 py-2 disabled:opacity-40">대사 승인·HOLD 해제</button></div>}{h.releasedAt&&<p>해제: {h.releasedByName} · {h.releaseReason}</p>}</article>)}</div>}
      {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    </>}
  </section>
}
