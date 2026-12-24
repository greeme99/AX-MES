'use client'
import {useEffect,useMemo,useState} from 'react'
import {AlertTriangle,RefreshCw,TrendingUp} from 'lucide-react'
import {DESIGN_DEMO_MODE,productionOrderApi,type ProductionOrder} from '@/lib/api-client'

const WEEK_OPTIONS=[12,16,24]
function startOfWeek(date:Date){const d=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()));const day=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()-day+1);return d}
function range(weeks:number){const monday=startOfWeek(new Date());monday.setUTCDate(monday.getUTCDate()-Math.floor(weeks/2)*7);const end=new Date(monday);end.setUTCDate(end.getUTCDate()+weeks*7-1);return{from:monday.toISOString().slice(0,10),to:end.toISOString().slice(0,10)}}
function isoPeriod(value:string){const d=new Date(value);const date=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));const day=date.getUTCDay()||7;date.setUTCDate(date.getUTCDate()+4-day);const year=date.getUTCFullYear();const yearStart=new Date(Date.UTC(year,0,1));const week=Math.ceil((((date.getTime()-yearStart.getTime())/86400000)+1)/7);return year+'-W'+String(week).padStart(2,'0')}
function demoRows(weeks:number):ProductionOrder[]{const monday=startOfWeek(new Date());monday.setUTCDate(monday.getUTCDate()-Math.floor(weeks/2)*7);return[
 {erpOrderNo:'DEMO-PO-001',itemCode:'FG-DX310',itemName:'DX310 무선이어폰',unit:'EA',planQty:480,status:'RECEIVED',offset:-2},
 {erpOrderNo:'DEMO-PO-002',itemCode:'FG-AX100',itemName:'AX100 블루투스스피커',unit:'EA',planQty:320,status:'IN_PROGRESS',offset:-1},
 {erpOrderNo:'DEMO-PO-003',itemCode:'FG-BT200',itemName:'BT200 충전기',unit:'EA',planQty:240,status:'RECEIVED',offset:0},
 {erpOrderNo:'DEMO-PO-004',itemCode:'FG-CX050',itemName:'CX050 케이블',unit:'EA',planQty:160,status:'RECEIVED',offset:1},
].map((r,i)=>{const due=new Date(monday);due.setUTCDate(due.getUTCDate()+r.offset*7+3);return{id:'demo-'+i,erpOrderNo:r.erpOrderNo,itemId:'demo-item-'+i,itemCode:r.itemCode,itemName:r.itemName,unit:r.unit,planQty:r.planQty,completedQty:0,allocatedQty:0,remainingQty:r.planQty,progressRate:0,dueDate:due.toISOString(),isOverdue:false,priorityCode:'NORMAL',status:r.status as ProductionOrder['status'],syncedAt:due.toISOString(),workOrders:[]}})}
export default function DemandForecastScreen(){
 const [weeks,setWeeks]=useState(16),[page,setPage]=useState(1),[item,setItem]=useState(''),[rows,setRows]=useState<ProductionOrder[]>([]),[total,setTotal]=useState(0),[loading,setLoading]=useState(false),[error,setError]=useState('')
 const period=useMemo(()=>range(weeks),[weeks])
 async function refresh(){setLoading(true);setError('');try{if(DESIGN_DEMO_MODE){const data=demoRows(weeks).filter(r=>(!item||r.itemCode===item));setTotal(data.length);setRows(data.slice((page-1)*100,page*100));return}const response=await productionOrderApi.list({dueFrom:period.from,dueTo:period.to,page,limit:100});setRows(response.data.filter(r=>!item||r.itemCode===item));setTotal(response.total)}catch(e){setRows([]);setTotal(0);setError(e instanceof Error?e.message:'ERP 생산오더를 불러오지 못했습니다.')}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[weeks,page,item])
 const items=[...new Map<string,{code:string;name:string;unit:string}>(rows.map(r=>[r.itemCode,{code:r.itemCode,name:r.itemName,unit:r.unit}] as const)).values()]
 return <section className="h-full overflow-auto bg-gray-50" data-testid="demand-forecast-screen">
  <header className="border-b bg-white p-4"><div className="flex flex-wrap items-center gap-3"><TrendingUp className="h-4 w-4 text-violet-600"/><h1 className="font-bold">수요계획 검토</h1><span className="text-xs text-gray-500">ERP 생산오더 계약의 품목·계획수량·납기만 조회</span><button type="button" aria-label="새로고침" className="ml-auto" onClick={()=>void refresh()} disabled={loading}><RefreshCw className="h-4 w-4"/></button></div>
  <div className="mt-3 flex gap-2"><select aria-label="품목 필터" value={item} onChange={e=>{setPage(1);setItem(e.target.value)}}><option value="">현재 결과 전체 품목</option>{items.map(i=><option key={i.code} value={i.code}>{i.code} · {i.name} ({i.unit})</option>)}</select>{WEEK_OPTIONS.map(n=><button key={n} aria-pressed={weeks===n} onClick={()=>{setPage(1);setWeeks(n)}}>{n}주</button>)}</div></header>
  <div className="p-4 space-y-3">
   {DESIGN_DEMO_MODE?<p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">DEMO 샘플 데이터 — 고정 fixture입니다. 실 ERP 데이터 또는 예측 정확도(MAPE/Bias)를 나타내지 않습니다.</p>:<p className="rounded border bg-white p-3 text-sm">실모드: {period.from}–{period.to} 납기 기준 ERP 생산오더. 수주 실적·예측 snapshot 공통 대사키가 없어 MAPE, Bias, 등급은 산출하지 않습니다.</p>}
   {error&&<p role="alert" className="text-red-700">{error}</p>}
   {loading?<p>ERP 생산오더 조회 중…</p>:rows.length===0?<p className="border rounded bg-white p-4">기간 내 표시 가능한 생산오더가 없습니다.</p>:<div className="overflow-auto border rounded bg-white"><table className="w-full text-sm"><thead><tr><th>납기 주차</th><th>ERP 오더</th><th>품목</th><th>계획수량</th><th>상태</th><th>납기일</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t"><td>{isoPeriod(r.dueDate)}</td><td>{r.erpOrderNo}</td><td>{r.itemCode} · {r.itemName}</td><td>{r.planQty.toLocaleString()} {r.unit}</td><td>{r.status}</td><td>{r.dueDate.slice(0,10)}</td></tr>)}</tbody></table></div>}
   <div className="flex items-center gap-3 text-sm"><span>현재 페이지 표시 {rows.length}건 · API 전체 {total}건{!DESIGN_DEMO_MODE&&total>100?' (페이지당 최대 100건)':''}</span><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>이전</button><span>페이지 {page}</span><button disabled={page*100>=total} onClick={()=>setPage(p=>p+1)}>다음</button></div>
   <p className="text-xs text-gray-500"><AlertTriangle className="inline h-3 w-3"/> ERP ProductionOrder의 계획수량은 실제 출하/판매 실적이 아닙니다. 예측값과 일치하는 기간·품목 대사키가 생기기 전까지 정확도 지표를 표시하지 않습니다.</p>
  </div>
 </section>
}
