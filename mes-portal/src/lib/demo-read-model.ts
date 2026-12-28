// Synthetic, read-only MES fixtures. No production data or persistence.
import * as m from './mock-data'
import type { Inspection, LotTrace, MaterialInput, StockMovementRow, Role, MesUser, Document } from './api-client'

const now = new Date().toISOString()
const page = <T>(rows: T[], q: URLSearchParams) => {
  const p = Math.max(1, Number(q.get('page')) || 1)
  const limit = Math.max(1, Math.min(200, Number(q.get('limit')) || 20))
  return { data: rows.slice((p - 1) * limit, p * limit), total: rows.length, page: p, limit }
}
const matches = (q: URLSearchParams, name: string, value: unknown) => !q.get(name) || q.get(name) === String(value)
const contains = (query: string | null, ...values: unknown[]) =>
  !query || values.some(v => String(v ?? '').toLowerCase().includes(query.toLowerCase()))
const dateMatches = (q: URLSearchParams, value: string) =>
  (!q.get('dateFrom') || value.slice(0,10) >= q.get('dateFrom')!.slice(0,10)) &&
  (!q.get('dateTo') || value.slice(0,10) <= q.get('dateTo')!.slice(0,10))
const percent = (n: number, d: number) => d ? Math.round(n / d * 1000)/10 : 0
const inspections: Inspection[] = m.MOCK_INSPECTIONS.map(i => {
  const op = m.MOCK_WORK_ORDER_OPERATIONS.find(o => o.id === i.operationId)
  const wo = m.MOCK_WORK_ORDERS.find(w => w.id === op?.workOrderId)
  return op && wo ? { ...i, operation: {
    id: op.id, sequence: op.sequence, workOrder: {woNumber: wo.woNumber, item:{name:wo.item.name}},
    routingStep: { operationName: op.routingStep?.operationName ?? '', workCenter: op.workCenter },
  }} : i
})
const workInspections = (id: string) => inspections.filter(i => m.MOCK_WORK_ORDER_OPERATIONS.some(o => o.workOrderId === id && o.id === i.operationId))
const materials: MaterialInput[] = [
  { id:'mat-001', workOrderId:'wo-001', lotNo:'MAT-DEMO-001', plannedQty:5000, actualQty:5000, isKitted:true, kittingRate:100, material:m.MOCK_ITEMS[5], workOrder:{id:'wo-001',woNumber:m.MOCK_WORK_ORDERS[0].woNumber,status:m.MOCK_WORK_ORDERS[0].status,item:m.MOCK_WORK_ORDERS[0].item} },
  { id:'mat-002', workOrderId:'wo-001', lotNo:'MAT-DEMO-002', plannedQty:10000, actualQty:5000, isKitted:false, kittingRate:50, material:m.MOCK_ITEMS[6], workOrder:{id:'wo-001',woNumber:m.MOCK_WORK_ORDERS[0].woNumber,status:m.MOCK_WORK_ORDERS[0].status,item:m.MOCK_WORK_ORDERS[0].item} },
]
const movements: StockMovementRow[] = [
  {id:'movement-001',movementType:'ISSUE',qty:5000,referenceNo:'MV-001',createdAt:now,stockId:'stk-2',locationCode:'WH-A01',itemCode:'MT-1001',itemName:'납 솔더 페이스트'},
]
const roles: Role[] = [{id:'role-demo',code:'VIEWER',name:'조회자(샘플)',permissions:[],isSystem:false,_count:{users:1}}]
const users: MesUser[] = [{id:'user-demo',username:'demo-viewer',email:'viewer@example.invalid',name:'샘플 사용자',status:'ACTIVE',createdAt:now,updatedAt:now,role:roles[0]}]
const documents: Document[] = [{id:'doc-demo',docNumber:'SOP-DEMO-001',title:'SMT 공정 점검표 (샘플)',type:'SOP',status:'APPROVED',version:'1',revision:1,createdAt:now,updatedAt:now,description:'교육용 문서 정보이며 실제 승인 문서가 아닙니다.'}]

export function demoRead(path: string): unknown {
  const [route, query = ''] = path.split('?')
  const q = new URLSearchParams(query)
  const segments = route.split('/').slice(1).map(decodeURIComponent)
  const [domain, sub, id] = segments
  if (domain === 'material-inputs' && sub === 'bom-reference' && id) {
    const wo = m.MOCK_WORK_ORDERS.find(x => x.id === id)
    if (!wo) return undefined
    const refs = m.MOCK_BOMS.filter(x => x.parentItemId === wo.item.id && x.isActive && x.effectiveFrom <= now && (!x.effectiveTo || x.effectiveTo > now))
    const base = { workOrderId: id, woNumber: wo.woNumber, asOf: now, basis: 'CURRENT_EFFECTIVE_BOM_REFERENCE' }
    if (refs.length !== 1) return { ...base, status: refs.length ? 'AMBIGUOUS_REFERENCE' : 'NO_REFERENCE', reference: null, recorded: [], notInReference: [], notRecorded: [] }
    const bom = refs[0], expected = new Map((bom.lines ?? []).map(line => [line.componentItemId, { ...line.componentItem, id: line.componentItemId }]))
    const actual = materials.filter(x => x.workOrderId === id && x.actualQty > 0)
    const recorded = [...new Map(actual.map(row => [row.material.id, row.material])).values()].map(item => ({ ...item, recordCount: actual.filter(row => row.material.id === item.id).length })).sort((a,b) => a.itemCode.localeCompare(b.itemCode))
    return { ...base, status: 'COMPARABLE', reference: { id: bom.id, version: bom.version, effectiveFrom: bom.effectiveFrom, effectiveTo: bom.effectiveTo ?? null }, recorded,
      notInReference: recorded.filter(item => !expected.has(item.id)), notRecorded: [...expected.values()].filter(item => !recorded.some(row => row.id === item.id)) }
  }
  switch (route) {
    case '/machines': return page(m.MOCK_MACHINES.filter(x=>matches(q,'workCenterId',x.workCenter.id)&&(q.get('activeOnly')!=='true'||x.isActive)&&contains(q.get('search'),x.machineCode,x.name)),q)
    case '/work-centers': return page(m.MOCK_WORK_CENTERS,q)
    case '/operators': return page(m.MOCK_OPERATORS.filter(x=>matches(q,'department',x.department)&&contains(q.get('search'),x.name,x.employeeNo)),q)
    case '/inspections': return page(inspections.filter(x=>matches(q,'operationId',x.operationId)&&matches(q,'inspectionType',x.inspectionType)&&matches(q,'result',x.result)&&(!q.get('workOrderId')||workInspections(q.get('workOrderId')!).includes(x))),q)
    case '/ncr': return page(m.MOCK_NCRS.filter(x=>matches(q,'workOrderId',x.workOrderId)&&matches(q,'status',x.status)),q)
    case '/alarms': {const all=m.MOCK_ALARMS.filter(x=>matches(q,'severity',x.severity)&&matches(q,'category',x.category)&&(q.get('unackOnly')!=='true'||!x.acknowledgedAt));return {...page(all,q),unackCount:m.MOCK_ALARMS.filter(x=>!x.acknowledgedAt).length}}
    case '/alarms/count': return {unackCount:m.MOCK_ALARMS.filter(x=>!x.acknowledgedAt).length}
    case '/material-inputs': return materials.filter(x=>matches(q,'workOrderId',x.workOrderId))
    case '/material-inputs/lot-trace': return page(materials.filter(x=>x.material.id===q.get('itemId')&&x.lotNo===q.get('lotNo')&&x.actualQty>0),q)
    case '/maintenance/paged': {const rows=m.MOCK_MAINTENANCE.filter(x=>matches(q,'machineId',x.machineId)&&matches(q,'status',x.status)&&matches(q,'type',x.maintenanceType)&&contains(q.get('search'),x.pmNumber,x.title));const p=Math.max(1,Number(q.get('page'))||1),limit=Math.max(1,Math.min(100,Number(q.get('limit'))||50));return {data:rows.slice((p-1)*limit,p*limit),total:rows.length,page:p,limit}}
    case '/maintenance': return m.MOCK_MAINTENANCE.filter(x=>matches(q,'machineId',x.machineId)&&matches(q,'status',x.status)&&matches(q,'type',x.maintenanceType)&&contains(q.get('search'),x.pmNumber,x.title)).slice(0,Number(q.get('limit'))||200)
    case '/maintenance/summary': {const r=m.MOCK_MAINTENANCE;return {total:r.length,open:r.filter(x=>x.status==='REQUESTED').length,inProgress:r.filter(x=>x.status==='IN_PROGRESS').length,completed:r.filter(x=>x.status==='COMPLETED').length,cancelled:r.filter(x=>x.status==='CANCELLED').length,avgDowntimeMin:0}}
    case '/users': return users.filter(x=>matches(q,'status',x.status)&&matches(q,'roleId',x.role.id))
    case '/roles': return roles
    case '/documents': return documents.filter(x=>matches(q,'type',x.type)&&matches(q,'status',x.status)&&matches(q,'workCenterId',x.workCenterId)&&matches(q,'itemId',x.itemId)&&contains(q.get('q'),x.title,x.docNumber))
    case '/documents/summary': return {total:documents.length,draft:0,review:0,approved:documents.length,obsolete:0}
    case '/kpi/tact-time': return m.MOCK_TACT_TIME
    case '/kpi/production-analysis': return m.MOCK_PROD_ANALYSIS
    case '/shipments': return page(m.MOCK_SHIPMENTS.filter(x=>matches(q,'status',x.status)&&contains(q.get('customer'),x.customer)&&dateMatches(q,x.shipDate)
      && contains(q.get('q'),x.shipmentId,x.customer,x.item.itemCode,x.item.name,x.lotId,x.palletId)
      && (q.get('scope')!=='plan'||['PLANNED','IN_PROGRESS','PARTIAL'].includes(x.status))
      && (q.get('scope')!=='result'||['PARTIAL','COMPLETED'].includes(x.status))
      && (q.get('scope')!=='pallet'||!!x.palletId)),q)
    case '/shipments/summary': {const r=m.MOCK_SHIPMENTS;const today=r.filter(x=>x.shipDate.slice(0,10)===now.slice(0,10));const planned=today.reduce((s,x)=>s+x.plannedQty,0);const shipped=today.reduce((s,x)=>s+x.shippedQty,0);return {total:r.length,planned:r.filter(x=>x.status==='PLANNED').length,inProgress:r.filter(x=>x.status==='IN_PROGRESS').length,partial:r.filter(x=>x.status==='PARTIAL').length,completed:r.filter(x=>x.status==='COMPLETED').length,cancelled:r.filter(x=>x.status==='CANCELLED').length,businessDate:now.slice(0,10),todayCount:today.length,todayPlanned:planned,todayShipped:shipped,todayByUnit:today.length?[{unit:'EA',plannedQty:planned,shippedQty:shipped,planAchieveRate:percent(shipped,planned)}]:[],planAchieveRate:percent(shipped,planned)}}
    case '/shipments/by-item': return m.MOCK_SHIPMENTS.map(x=>({itemCode:x.item.itemCode,itemName:x.item.name,unit:x.item.unit,plannedQty:x.plannedQty,shippedQty:x.shippedQty,achieveRate:percent(x.shippedQty,x.plannedQty),count:1,byCustomer:{[x.customer]:x.shippedQty}}))
    case '/inventory/stocks': return m.MOCK_STOCKS.filter(x=>matches(q,'locationCode',x.locationCode)&&(q.get('shortageOnly')!=='true'||x.isShortage)&&contains(q.get('q'),x.itemCode,x.itemName,x.locationCode,x.lotNo))
    case '/inventory/wip': return m.MOCK_WIP.filter(x=>matches(q,'workOrderId',x.workOrderId))
    case '/inventory/movements': return movements.filter(x=>matches(q,'stockId',x.stockId)&&(!q.get('itemId')||m.MOCK_STOCKS.some(s=>s.id===x.stockId&&s.itemId===q.get('itemId')))).slice(0,Number(q.get('limit'))||200)
    case '/inventory/summary': return {totalStockItems:m.MOCK_STOCKS.length,shortageCount:m.MOCK_STOCKS.filter(x=>x.isShortage).length,totalQtyOnHand:m.MOCK_STOCKS.reduce((s,x)=>s+x.qtyOnHand,0),totalWipQty:m.MOCK_WIP.reduce((s,x)=>s+x.qtyWip,0),wipCount:m.MOCK_WIP.length,todayMovements:movements.length}
    case '/work-orders/lot/search': return m.MOCK_WORK_ORDERS.filter(w=>w.lotNo&&contains(q.get('q'),w.lotNo,w.woNumber)).map(w=>({...w,lotNo:w.lotNo!}))
  }
  if(domain==='work-orders'&&sub==='lot'&&id==='trace'){
    const wo=m.MOCK_WORK_ORDERS.find(w=>w.lotNo===segments[3])
    if(!wo)return undefined
    const trace: LotTrace={...wo,lotNo:wo.lotNo!,routing:null,operations:m.MOCK_WORK_ORDER_OPERATIONS.filter(o=>o.workOrderId===wo.id).map(o=>({...o,plannedQty:Number(o.plannedQty),actualQty:Number(o.actualQty),defectQty:Number(o.defectQty),routingStep:{operationName:o.routingStep?.operationName??'',workCenter:o.workCenter},machine:null,laborLogs:[],productionResults:o.actualQty||o.defectQty?[{goodQty:Number(o.actualQty),defectQty:Number(o.defectQty),reportedAt:now}]:[],inspections:inspections.filter(x=>x.operationId===o.id)}))}
    return trace
  }
  if(domain==='inspections'&&sub==='by-operation')return inspections.filter(x=>x.operationId===id)
  if(domain==='inspections'&&sub==='summary'&&id==='work-order'){const rows=workInspections(segments[3]);const passed=rows.filter(x=>x.result==='PASS').length;return {inspections:rows,summary:{total:rows.length,passed,failed:rows.filter(x=>x.result==='FAIL').length,passRate:rows.length?Math.round(passed/rows.length*100):null}}}
  if(domain==='ncr'&&sub==='summary'&&id==='work-order'){const rows=m.MOCK_NCRS.filter(x=>x.workOrderId===segments[3]);return {total:rows.length,open:rows.filter(x=>x.status==='OPEN').length,reworking:rows.filter(x=>x.status==='REWORK_IN_PROGRESS').length,closed:rows.filter(x=>x.status==='CLOSED'||x.status==='SCRAPPED').length,totalDefectQty:rows.reduce((s,x)=>s+x.defectQty,0)}}
  if(domain==='material-inputs'&&sub==='kitting-status'){const items=materials.filter(x=>x.workOrderId===id).map(x=>({itemCode:x.material.itemCode,itemName:x.material.name,unit:x.material.unit,plannedQty:x.plannedQty,actualQty:x.actualQty,isKitted:x.isKitted,rate:x.kittingRate}));const kitted=items.filter(x=>x.isKitted).length;return {workOrderId:id,total:items.length,kitted,rate:percent(kitted,items.length),items}}
  if(domain==='auth'&&sub==='profile')return users.find(x=>x.id===id)
  const collections: Record<string, readonly {id:string}[]> = {machines:m.MOCK_MACHINES,'work-centers':m.MOCK_WORK_CENTERS,operators:m.MOCK_OPERATORS,ncr:m.MOCK_NCRS,'material-inputs':materials,maintenance:m.MOCK_MAINTENANCE,documents}
  return sub&&segments.length===2 ? collections[domain]?.find(x=>x.id===sub) : undefined
}
