'use client'
import {useCallback,useEffect,useState} from 'react'
import {DESIGN_DEMO_MODE,planningMasterApi,type WorkCalendarRow,type WorkCalendarDayRow,type ResourceBaselineRow} from '@/lib/api-client'
import {useAuth} from '@/hooks/useAuth'
type Mode='calendar'|'resources'
const minute=(s:string)=>{const [h,m]=s.split(':').map(Number);return h*60+m}
const shown=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export default function PlanningMasterScreen({mode}:{mode:Mode}){
 const {can}=useAuth(),write=!DESIGN_DEMO_MODE&&can('planning:*')
 const [calendars,setCalendars]=useState<WorkCalendarRow[]>([]),[days,setDays]=useState<WorkCalendarDayRow[]>([]),[resources,setResources]=useState<ResourceBaselineRow[]>([]),[opts,setOpts]=useState<Awaited<ReturnType<typeof planningMasterApi.resourceOptions>>|null>(null),[selected,setSelected]=useState('')
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [code,setCode]=useState(''),[name,setName]=useState(''),[zone,setZone]=useState('Asia/Seoul'),[date,setDate]=useState(''),[working,setWorking]=useState(true),[start,setStart]=useState('08:00'),[end,setEnd]=useState('17:00'),[overnight,setOvernight]=useState(false),[note,setNote]=useState('')
 const [kind,setKind]=useState<'WORK_CENTER'|'MACHINE'|'OPERATOR'>('WORK_CENTER'),[ref,setRef]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('')
 const load=useCallback(async()=>{if(DESIGN_DEMO_MODE)return;try{setError('');if(mode==='calendar'){const rows=await planningMasterApi.calendars();setCalendars(rows);setSelected(v=>v||rows[0]?.id||'')}else{const [rows,o]=await Promise.all([planningMasterApi.resources(),planningMasterApi.resourceOptions()]);setResources(rows);setOpts(o)}}catch(e){setError(e instanceof Error?e.message:'기준정보 조회에 실패했습니다.')}},[mode])
 useEffect(()=>{void load()},[load])
 const loadDays=useCallback(async()=>{if(!selected||DESIGN_DEMO_MODE)return;try{setDays(await planningMasterApi.days(selected))}catch(e){setError(e instanceof Error?e.message:'달력 날짜 조회에 실패했습니다.')}},[selected])
 useEffect(()=>{void loadDays()},[loadDays])
 const run=async(fn:()=>Promise<unknown>,refresh:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();await refresh()}catch(e){setError(e instanceof Error?e.message:'저장에 실패했습니다.')}finally{setBusy(false)}}
 const createCalendar=()=>run(async()=>{const x=await planningMasterApi.createCalendar({code,name,timeZone:zone});setSelected(x.id);setCode('');setName('')},load)
 const addDay=()=>run(()=>planningMasterApi.addDay(selected,{workDate:date,isWorkingDay:working,note:note||undefined}),loadDays)
 const addInterval=async(day:WorkCalendarDayRow)=>run(()=>planningMasterApi.addInterval(day.id,{sequence:(day.intervals?.length||0)+1,startMinute:minute(start),endMinute:minute(end),endsNextDay:overnight,label:'Configured local-time interval'}),loadDays)
 const createResource=()=>run(async()=>{await planningMasterApi.createResource({code,name,resourceKind:kind,[kind==='WORK_CENTER'?'workCenterId':kind==='MACHINE'?'machineId':'operatorId']:ref,effectiveFrom:from||undefined,effectiveTo:to||undefined});setCode('');setName('');setRef('')},load)
 const resourcesFor=kind==='WORK_CENTER'?opts?.workCenters||[]:kind==='MACHINE'?opts?.machines||[]:opts?.operators||[]
 return <section className="h-full overflow-auto p-5 space-y-4" data-planning-master-mode={mode}>
  <header><h2 className="text-lg font-semibold">{mode==='calendar'?'작업달력':'자원 기준정보'}</h2><p className="text-sm text-slate-600">내부 기준정보 초안입니다. 작업계획·가용능력·OEE 분모를 자동 산출하거나 운영 적용하지 않습니다.</p></header>
  {DESIGN_DEMO_MODE&&<p role="note" className="rounded bg-amber-50 p-3">데모 보기 전용 · 합성 예시만 조회하며 저장 요청을 보내지 않습니다.</p>}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  {mode==='calendar'&&<>
   {write&&<div className="grid gap-2 rounded border p-3 md:grid-cols-4"><input aria-label="달력 코드" value={code} onChange={e=>setCode(e.target.value)} placeholder="CAL-01"/><input aria-label="달력명" value={name} onChange={e=>setName(e.target.value)} placeholder="작업달력명"/><input aria-label="시간대" value={zone} onChange={e=>setZone(e.target.value)}/><button disabled={busy||!code||!name} onClick={createCalendar}>달력 등록</button></div>}
   {!DESIGN_DEMO_MODE&&<label>작업달력 <select aria-label="작업달력" value={selected} onChange={e=>setSelected(e.target.value)}>{calendars.map(x=><option key={x.id} value={x.id}>{x.code} · {x.name} ({x.timeZone})</option>)}</select></label>}
   {write&&selected&&<div className="grid gap-2 rounded border p-3 md:grid-cols-4"><input aria-label="업무일" type="date" value={date} onChange={e=>setDate(e.target.value)}/><label><input type="checkbox" checked={working} onChange={e=>setWorking(e.target.checked)}/> 근무일</label><input aria-label="일자 메모" value={note} onChange={e=>setNote(e.target.value)} placeholder="휴일/업무일 메모"/><button disabled={busy||!date} onClick={addDay}>날짜 등록</button>{working&&<><label>시작 <input aria-label="시작 시각" type="time" value={start} onChange={e=>setStart(e.target.value)}/></label><label>종료 <input aria-label="종료 시각" type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label><label><input type="checkbox" checked={overnight} onChange={e=>setOvernight(e.target.checked)}/> 다음 날 종료</label></>}</div>}
   <ul className="space-y-2">{days.map(d=><li key={d.id} className="rounded border p-3"><b>{String(d.workDate).slice(0,10)}</b> · {d.isWorkingDay?'근무일':'휴일'} {d.note||''}{write&&d.isWorkingDay&&<button disabled={busy} onClick={()=>addInterval(d)}>구간 추가</button>}<ul>{d.intervals.map(i=><li key={i.id}>{shown(i.startMinute)}–{shown(i.endMinute)}{i.endsNextDay?' (다음 날 종료)':''}</li>)}</ul></li>)}</ul>
  </>}
  {mode==='resources'&&<>
   {write&&opts&&<div className="grid gap-2 rounded border p-3 md:grid-cols-4"><input aria-label="자원 코드" value={code} onChange={e=>setCode(e.target.value)} placeholder="RES-01"/><input aria-label="자원명" value={name} onChange={e=>setName(e.target.value)} placeholder="자원명"/><select aria-label="자원 유형" value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setRef('')}}><option value="WORK_CENTER">작업장</option><option value="MACHINE">설비</option><option value="OPERATOR">작업자</option></select><select aria-label="실제 자원 참조" value={ref} onChange={e=>setRef(e.target.value)}><option value="">참조 선택</option>{resourcesFor.map((x:any)=><option key={x.id} value={x.id}>{x.code||x.machineCode||x.employeeNo} · {x.name}</option>)}</select><label>유효 시작 <input aria-label="유효 시작" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>유효 종료 <input aria-label="유효 종료" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button disabled={busy||!code||!name||!ref} onClick={createResource}>자원 등록</button></div>}
   <ul>{resources.map(x=><li key={x.id} className="border-t p-3">{x.code} · {x.name} · {x.resourceKind} · {x.workCenter?.code||x.machine?.machineCode||x.operator?.employeeNo} · {x.effectiveFrom?String(x.effectiveFrom).slice(0,10):'—'} ~ {x.effectiveTo?String(x.effectiveTo).slice(0,10):'—'}</li>)}</ul>
  </>}
  {!DESIGN_DEMO_MODE&&mode==='calendar'&&!calendars.length&&!error&&<p>등록된 작업달력이 없습니다.</p>}
 </section>
}
