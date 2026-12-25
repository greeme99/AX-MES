'use client'
import {useCallback,useEffect,useState} from 'react'
import {useAuth} from '@/hooks/useAuth'
import {DESIGN_DEMO_MODE,planExceptionApi,type PlanExceptionOptions,type PlanExceptionRow,type PlanControlDraftRow} from '@/lib/api-client'

export default function PlanExceptionScreen({mode}:{mode:'problems'|'control'}){
 const {can}=useAuth(),write=!DESIGN_DEMO_MODE&&can('planning:*')
 const [options,setOptions]=useState<PlanExceptionOptions|null>(null),[rows,setRows]=useState<PlanExceptionRow[]>([]),[selected,setSelected]=useState(''),[drafts,setDrafts]=useState<PlanControlDraftRow[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [title,setTitle]=useState(''),[cause,setCause]=useState(''),[action,setAction]=useState(''),[ownerId,setOwnerId]=useState(''),[sourceId,setSourceId]=useState(''),[sourceKind,setSourceKind]=useState<'productionOrderId'|'workOrderId'|'alertId'>('productionOrderId')
 const [draftTitle,setDraftTitle]=useState(''),[justification,setJustification]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[targetWo,setTargetWo]=useState(''),[calendar,setCalendar]=useState(''),[resource,setResource]=useState('')
 const refresh=useCallback(async()=>{setError('');try{const [o,r]=await Promise.all([planExceptionApi.options(),planExceptionApi.list()]);setOptions(o);setRows(r);if(!ownerId&&o.users[0])setOwnerId(o.users[0].id);if(!selected&&r[0])setSelected(r[0].id)}catch(e){setError(e instanceof Error?e.message:'조회에 실패했습니다.')}},[ownerId,selected])
 useEffect(()=>{void refresh()},[refresh])
 useEffect(()=>{if(!selected){setDrafts([]);return}void planExceptionApi.drafts(selected).then(setDrafts).catch(e=>setError(e instanceof Error?e.message:'초안 조회에 실패했습니다.'))},[selected])
 async function run(fn:()=>Promise<unknown>){setBusy(true);setError('');try{await fn();await refresh();if(selected)setDrafts(await planExceptionApi.drafts(selected))}catch(e){setError(e instanceof Error?e.message:'처리에 실패했습니다.')}finally{setBusy(false)}}
 const sourceOptions=sourceKind==='productionOrderId'?options?.productionOrders:sourceKind==='workOrderId'?options?.workOrders:options?.alerts
 return <section className="h-full overflow-auto p-4 space-y-4" data-testid="plan-exception-screen">
  <header><h2 className="text-lg font-semibold">{mode==='problems'?'생산 문제 목록':'생산계획 조정 관리'}</h2><p className="text-sm text-amber-700">내부 추적 및 검토용입니다. 계획 조정은 초안이며 생산계획·작업지시·수주를 변경하거나 확정하지 않습니다.</p></header>
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  <button type="button" onClick={()=>void refresh()} disabled={busy}>새로고침</button>
  {mode==='problems'&&<form className="grid gap-2 max-w-2xl" onSubmit={e=>{e.preventDefault();void run(async()=>{if(!sourceId)throw new Error('원천을 선택하세요.');await planExceptionApi.create({code:'PEX-'+crypto.randomUUID().slice(0,8).toUpperCase(),title,causeEvidence:cause,actionText:action,ownerId,[sourceKind]:sourceId})})}}>
   <h3>예외 근거 기록</h3><input aria-label="문제 제목" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={160} placeholder="문제 제목"/>
   <textarea aria-label="원인 근거" value={cause} onChange={e=>setCause(e.target.value)} required maxLength={4000} placeholder="관측한 원인 근거"/>
   <textarea aria-label="조치 메모" value={action} onChange={e=>setAction(e.target.value)} maxLength={2000} placeholder="후속 조치 메모"/>
   <select aria-label="원천 유형" value={sourceKind} onChange={e=>{setSourceKind(e.target.value as typeof sourceKind);setSourceId('')}}><option value="productionOrderId">생산오더</option><option value="workOrderId">작업지시</option><option value="alertId">알람</option></select>
   <select aria-label="원천 기록" value={sourceId} onChange={e=>setSourceId(e.target.value)} required><option value="">원천 선택</option>{sourceOptions?.map((x:any)=><option key={x.id} value={x.id}>{x.erpOrderNo||x.woNumber||x.message||x.id}</option>)}</select>
   <select aria-label="담당자" value={ownerId} onChange={e=>setOwnerId(e.target.value)} required>{options?.users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>
   {write&&<button disabled={busy||!options?.users.length}>예외 기록</button>}
  </form>}
  <div className="space-y-2"><h3>예외 기록</h3>{rows.length===0?<p>등록된 예외가 없습니다.</p>:rows.map(r=><button key={r.id} type="button" onClick={()=>setSelected(r.id)} className="block border rounded p-2 w-full text-left"><strong>{r.code} · {r.title}</strong><span className="ml-2">{r.status} · 담당 {r.ownerName}</span><p>{r.causeEvidence}</p></button>)}</div>
  {mode==='control'&&<div className="grid gap-2 max-w-2xl"><h3>계획 조정 초안</h3><select aria-label="대상 예외" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">예외 선택</option>{rows.map(r=><option key={r.id} value={r.id}>{r.code} · {r.title}</option>)}</select><input aria-label="초안 제목" value={draftTitle} onChange={e=>setDraftTitle(e.target.value)} placeholder="조정안 제목"/><textarea aria-label="조정 근거" value={justification} onChange={e=>setJustification(e.target.value)} placeholder="근거와 영향 설명"/><input aria-label="제안 시작" type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/><input aria-label="제안 종료" type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/><select aria-label="참조 작업지시" value={targetWo} onChange={e=>setTargetWo(e.target.value)}><option value="">작업지시 참조(선택)</option>{options?.workOrders.map(w=><option key={w.id} value={w.id}>{w.woNumber} · {w.status}</option>)}</select><select aria-label="참조 작업달력" value={calendar} onChange={e=>setCalendar(e.target.value)}><option value="">작업달력(선택)</option>{options?.calendars.map(c=><option key={c.id} value={c.id}>{c.code} · {c.timeZone}</option>)}</select><select aria-label="참조 자원" value={resource} onChange={e=>setResource(e.target.value)}><option value="">자원 기준정보(선택)</option>{options?.resources.map(r=><option key={r.id} value={r.id}>{r.code}</option>)}</select>{write&&<button disabled={busy||!selected||!draftTitle||!justification} onClick={()=>void run(async()=>{await planExceptionApi.addDraft(selected,{draftCode:'PCD-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:draftTitle,justification,proposedStart:start||null,proposedEnd:end||null,targetWorkOrderId:targetWo||null,calendarId:calendar||null,resourceBaselineId:resource||null})})}>초안 저장</button>}<ul>{drafts.map(d=><li key={d.id}>{d.draftCode} · {d.title} · {d.status}</li>)}</ul></div>}
 </section>
}
