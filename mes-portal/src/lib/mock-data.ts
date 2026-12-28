// ─────────────────────────────────────────────────────────────
// MES Portal – Mock 데이터 (Demo Mode)
// NEXT_PUBLIC_DEMO_MODE=true 또는 API URL 미설정 시 사용
// ─────────────────────────────────────────────────────────────

import type {
  WorkOrder, Operation, Machine, Item, Inspection,
  WorkCenter, Ncr, Alarm, AlarmListResponse, Operator,
  MaintenanceRequest, Shipment, ShipmentSummary, LogisticsMove,
  Bom, BomLine, Routing, RoutingStep, InventoryStock, WipRow, InventorySummary,
  ProductionOrder, PoSummary, TactTimeRow, ProductionAnalysisRow,
  PaginatedResponse, MoveSummary,
} from './api-client'

// ── 유틸 ─────────────────────────────────────────────────────
function paginate<T>(data: T[], page = 1, limit = 20): PaginatedResponse<T> {
  const start = (page - 1) * limit
  return { data: data.slice(start, start + limit), total: data.length, page, limit }
}
function id(prefix: string, n: number) { return `${prefix}-${String(n).padStart(3, '0')}` }
const now = new Date().toISOString()
const d = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10)

// ── WorkOrders ────────────────────────────────────────────────
export const MOCK_WORK_ORDERS: WorkOrder[] = [
  { id: id('wo',1), lotNo:'LOT-DEMO-001', woNumber:'WO-2026-001', status:'IN_PROGRESS', plannedQty:500, completedQty:320, defectQty:8,  plannedStart:d(-5), plannedEnd:d(2),  actualStart:d(-5), priority:1, createdAt:now, updatedAt:now, item:{id:'item-1',itemCode:'PA-1000',name:'전자제어모듈 A',unit:'EA',itemType:'PRODUCT'} },
  { id: id('wo',2), woNumber:'WO-2026-002', status:'PLANNED',     plannedQty:200, completedQty:0,   defectQty:0,  plannedStart:d(1),  plannedEnd:d(5),  priority:2, createdAt:now, updatedAt:now, item:{id:'item-2',itemCode:'PA-2000',name:'센서 모듈 B',unit:'EA',itemType:'PRODUCT'} },
  { id: id('wo',3), lotNo:'LOT-DEMO-003', woNumber:'WO-2026-003', status:'COMPLETED',   plannedQty:300, completedQty:298, defectQty:2,  plannedStart:d(-10),plannedEnd:d(-3), actualStart:d(-10), actualEnd:d(-4), priority:1, createdAt:now, updatedAt:now, item:{id:'item-3',itemCode:'PA-3000',name:'배터리팩 C',unit:'EA',itemType:'PRODUCT'} },
  { id: id('wo',4), woNumber:'WO-2026-004', status:'RELEASED',    plannedQty:150, completedQty:0,   defectQty:0,  plannedStart:d(0),  plannedEnd:d(4),  priority:3, createdAt:now, updatedAt:now, item:{id:'item-1',itemCode:'PA-1000',name:'전자제어모듈 A',unit:'EA',itemType:'PRODUCT'} },
  { id: id('wo',5), woNumber:'WO-2026-005', status:'ON_HOLD',     plannedQty:400, completedQty:180, defectQty:15, plannedStart:d(-3), plannedEnd:d(3),  actualStart:d(-3), priority:2, createdAt:now, updatedAt:now, item:{id:'item-4',itemCode:'PA-4000',name:'PCB 기판 D',unit:'EA',itemType:'SEMI_PRODUCT'} },
  { id: id('wo',6), woNumber:'WO-2026-006', status:'IN_PROGRESS', plannedQty:250, completedQty:90,  defectQty:3,  plannedStart:d(-2), plannedEnd:d(6),  actualStart:d(-2), priority:1, createdAt:now, updatedAt:now, item:{id:'item-5',itemCode:'PA-5000',name:'하우징 E',unit:'EA',itemType:'PRODUCT'} },
]

// ── Machines ──────────────────────────────────────────────────
export const MOCK_MACHINES: Machine[] = [
  { id:'mch-1', machineCode:'MCH-A01', name:'SMT 라인 1호기', model:'SIPLACE SX4', manufacturer:'SIEMENS', isActive:true, workCenter:{id:'wc-1',name:'SMT 공정',code:'SMT'}, currentStatus:{status:'RUNNING',startedAt:now} },
  { id:'mch-2', machineCode:'MCH-A02', name:'SMT 라인 2호기', model:'SIPLACE SX4', manufacturer:'SIEMENS', isActive:true, workCenter:{id:'wc-1',name:'SMT 공정',code:'SMT'}, currentStatus:{status:'IDLE',startedAt:now} },
  { id:'mch-3', machineCode:'MCH-B01', name:'AOI 검사기 1호', model:'AOI-5000', manufacturer:'KYNETICS', isActive:true, workCenter:{id:'wc-2',name:'AOI 검사',code:'AOI'}, currentStatus:{status:'RUNNING',startedAt:now} },
  { id:'mch-4', machineCode:'MCH-C01', name:'리플로우 오븐 1', model:'RF-3000', manufacturer:'HELLER', isActive:true, workCenter:{id:'wc-3',name:'리플로우',code:'REFLOW'}, currentStatus:{status:'DOWN',startedAt:now,reason:'설비 점검 중'} },
  { id:'mch-5', machineCode:'MCH-D01', name:'나사 조립기 1호', model:'SA-100', manufacturer:'ATLAS', isActive:true, workCenter:{id:'wc-4',name:'조립',code:'ASSEM'}, currentStatus:{status:'PM',startedAt:now} },
  { id:'mch-6', machineCode:'MCH-D02', name:'나사 조립기 2호', model:'SA-100', manufacturer:'ATLAS', isActive:true, workCenter:{id:'wc-4',name:'조립',code:'ASSEM'}, currentStatus:{status:'RUNNING',startedAt:now} },
]

// ── Items ─────────────────────────────────────────────────────
export const MOCK_ITEMS: Item[] = [
  { id:'item-1', itemCode:'PA-1000', name:'전자제어모듈 A', nameEn:'ECM-A',   itemType:'PRODUCT',   unit:'EA', revision:'R3', isActive:true, createdAt:now, updatedAt:now },
  { id:'item-2', itemCode:'PA-2000', name:'센서 모듈 B',   nameEn:'Sensor-B', itemType:'PRODUCT',   unit:'EA', revision:'R1', isActive:true, createdAt:now, updatedAt:now },
  { id:'item-3', itemCode:'PA-3000', name:'배터리팩 C',    nameEn:'BAT-C',    itemType:'PRODUCT',   unit:'EA', revision:'R2', isActive:true, createdAt:now, updatedAt:now },
  { id:'item-4', itemCode:'PA-4000', name:'PCB 기판 D',    nameEn:'PCB-D',    itemType:'SEMI_PRODUCT',      unit:'EA', revision:'R1', isActive:true, createdAt:now, updatedAt:now },
  { id:'item-5', itemCode:'PA-5000', name:'하우징 E',      nameEn:'Case-E',   itemType:'PRODUCT',   unit:'EA', revision:'R1', isActive:true, createdAt:now, updatedAt:now },
  { id:'item-6', itemCode:'MT-1001', name:'납 솔더 페이스트',nameEn:'Solder',  itemType:'RAW_MATERIAL',  unit:'g',  revision:'R1', isActive:true, createdAt:now, updatedAt:now },
  { id:'item-7', itemCode:'MT-2001', name:'SMD 커패시터',  nameEn:'Cap-100n', itemType:'COMPONENT',  unit:'EA', revision:'R1', isActive:true, createdAt:now, updatedAt:now },
]

// ── WorkCenters ───────────────────────────────────────────────
export const MOCK_WORK_CENTERS: WorkCenter[] = [
  { id:'wc-1', code:'SMT',    name:'SMT 공정',  capacity:3, isActive:true, createdAt:now, updatedAt:now, _count:{operations:45} },
  { id:'wc-2', code:'AOI',    name:'AOI 검사',  capacity:2, isActive:true, createdAt:now, updatedAt:now, _count:{operations:23} },
  { id:'wc-3', code:'REFLOW', name:'리플로우',  capacity:1, isActive:true, createdAt:now, updatedAt:now, _count:{operations:18} },
  { id:'wc-4', code:'ASSEM',  name:'조립',      capacity:5, isActive:true, createdAt:now, updatedAt:now, _count:{operations:67} },
  { id:'wc-5', code:'TEST',   name:'출하검사',  capacity:2, isActive:true, createdAt:now, updatedAt:now, _count:{operations:12} },
]

// ── Inspections ───────────────────────────────────────────────
export const MOCK_INSPECTIONS: Inspection[] = [
  { id:'ins-1', operationId:'wo-001-step-1', inspectionType:'IN_PROCESS', inspectedAt:now, inspectedQty:100, passQty:98, failQty:2, result:'PASS' },
  { id:'ins-2', operationId:'wo-001-step-1', inspectionType:'IN_PROCESS',      inspectedAt:now, inspectedQty:50,  passQty:50, failQty:0, result:'PASS' },
  { id:'ins-3', operationId:'wo-004-step-1', inspectionType:'INCOMING',   inspectedAt:now, inspectedQty:200, passQty:195,failQty:5, result:'CONDITIONAL' },
  { id:'ins-4', operationId:'wo-001-step-2', inspectionType:'IN_PROCESS', inspectedAt:now, inspectedQty:80,  passQty:72, failQty:8, result:'FAIL' },
  { id:'ins-5', operationId:'wo-004-step-2', inspectionType:'INCOMING',      inspectedAt:now, inspectedQty:150, passQty:149,failQty:1, result:'PASS' },
]

// ── Alarms ────────────────────────────────────────────────────
export const MOCK_ALARMS: Alarm[] = [
  { id:'alm-1', severity:'CRITICAL', category:'MACHINE', code:'MCH-DOWN-001', title:'MCH-C01 설비 다운',      message:'리플로우 오븐 1호기 온도 이상으로 라인 정지', createdAt:now },
  { id:'alm-2', severity:'WARNING',  category:'QUALITY',  code:'QLT-DEFECT-002',title:'불량률 임계값 초과',  message:'WO-2026-001 불량률 3.2% (임계값 2%)', createdAt:now },
  { id:'alm-3', severity:'WARNING',  category:'KPI',      code:'KPI-OEE-003',   title:'OEE 목표치 미달',     message:'금일 OEE 82.3% (목표 90%)', createdAt:now },
  { id:'alm-4', severity:'INFO',     category:'WORK_ORDER',code:'WO-DELAY-004', title:'작업지시 일정 지연',  message:'WO-2026-005 계획 대비 40% 지연', createdAt:now },
  { id:'alm-5', severity:'INFO',     category:'MACHINE',  code:'MCH-PM-005',    title:'PM 예정 알림',        message:'MCH-D01 예방정비 D-2일 전', createdAt:now },
]

// ── Operators ─────────────────────────────────────────────────
export const MOCK_OPERATORS: Operator[] = [
  { id:'op-1', employeeNo:'EMP-001', name:'김철수', department:'SMT팀',  skills:['SMT','AOI'],    isActive:true, createdAt:now, updatedAt:now },
  { id:'op-2', employeeNo:'EMP-002', name:'이영희', department:'조립팀', skills:['ASSEMBLY'],     isActive:true, createdAt:now, updatedAt:now },
  { id:'op-3', employeeNo:'EMP-003', name:'박민준', department:'품질팀', skills:['QC','FINAL'],   isActive:true, createdAt:now, updatedAt:now },
  { id:'op-4', employeeNo:'EMP-004', name:'정수연', department:'SMT팀',  skills:['SMT','REFLOW'], isActive:true, createdAt:now, updatedAt:now },
  { id:'op-5', employeeNo:'EMP-005', name:'홍길동', department:'설비팀', skills:['PM','BM'],      isActive:false,createdAt:now, updatedAt:now },
]

// ── Maintenance ───────────────────────────────────────────────
export const MOCK_MAINTENANCE: MaintenanceRequest[] = [
  { id:'pm-1', pmNumber:'PM-001', machineId:'mch-4', maintenanceType:'CORRECTIVE', priority:'CRITICAL', status:'IN_PROGRESS', title:'리플로우 오븐 온도 제어 불량', autoGenerated:true,  createdAt:now, updatedAt:now, machine:{id:'mch-4',machineCode:'MCH-C01',name:'리플로우 오븐 1',workCenter:{name:'리플로우'}} },
  { id:'pm-2', pmNumber:'PM-002', machineId:'mch-5', maintenanceType:'PREVENTIVE', priority:'MEDIUM',   status:'REQUESTED',   title:'나사 조립기 1호 월간 PM',     autoGenerated:false, createdAt:now, updatedAt:now, machine:{id:'mch-5',machineCode:'MCH-D01',name:'나사 조립기 1호',workCenter:{name:'조립'}} },
  { id:'pm-3', pmNumber:'PM-003', machineId:'mch-1', maintenanceType:'INSPECTION', priority:'LOW',      status:'COMPLETED',   title:'SMT 1호기 노즐 청소',         autoGenerated:false, createdAt:now, updatedAt:now, machine:{id:'mch-1',machineCode:'MCH-A01',name:'SMT 라인 1호기',workCenter:{name:'SMT 공정'}} },
]

// ── Shipments ─────────────────────────────────────────────────
export const MOCK_SHIPMENTS: Shipment[] = [
  { id:'shp-1', shipmentId:'SH-001', shipDate:d(1), customer:'데모 고객 A', itemId:'item-1', item:{itemCode:'PA-1000',name:'전자제어모듈 A',unit:'EA'}, plannedQty:200, shippedQty:0,   progressRate:0,   carrier:'대한통운', status:'PLANNED',     createdAt:now, updatedAt:now },
  { id:'shp-2', shipmentId:'SH-002', shipDate:d(0), customer:'데모 고객 B', itemId:'item-2', item:{itemCode:'PA-2000',name:'센서 모듈 B',unit:'EA'},   plannedQty:150, shippedQty:150, progressRate:100, carrier:'CJ물류',   status:'COMPLETED',   createdAt:now, updatedAt:now },
  { id:'shp-3', shipmentId:'SH-003', shipDate:d(2), customer:'데모 고객 C',itemId:'item-3', item:{itemCode:'PA-3000',name:'배터리팩 C',unit:'EA'},    plannedQty:100, shippedQty:60,  progressRate:60,  palletId:'PAL-DEMO-003', lotId:'LOT-DEMO-003', carrier:'롯데글로벌', status:'PARTIAL',   createdAt:now, updatedAt:now },
]

export const MOCK_SHIPMENT_SUMMARY: ShipmentSummary = {
  total:3, planned:1, inProgress:0, partial:1, completed:1, cancelled:0, businessDate:now.slice(0,10), todayCount:1, todayPlanned:150, todayShipped:150, todayByUnit:[{unit:'EA',plannedQty:150,shippedQty:150,planAchieveRate:100}], planAchieveRate:100,
}

// ── LogisticsMoves ────────────────────────────────────────────
export const MOCK_LOGISTICS: LogisticsMove[] = [
  { id:'mv-1', moveId:'MV-001', moveDate:now, sourceLocation:'WH-A01', targetLocation:'LINE-SMT', itemId:'item-6', item:{itemCode:'MT-1001',name:'납 솔더 페이스트',unit:'g'},  qty:5000, uom:'g',  moveType:'OUTBOUND',    automationFlag:true,  status:'COMPLETED', createdAt:now },
  { id:'mv-2', moveId:'MV-002', moveDate:now, sourceLocation:'LINE-AOI',targetLocation:'WH-FG',   itemId:'item-1', item:{itemCode:'PA-1000',name:'전자제어모듈 A',unit:'EA'}, qty:50,   uom:'EA', moveType:'INTERNAL', automationFlag:true,  status:'COMPLETED', createdAt:now },
  { id:'mv-3', moveId:'MV-003', moveDate:now, sourceLocation:'DOCK-IN', targetLocation:'WH-B01',itemId:'item-7',item:{itemCode:'MT-2001',name:'SMD 커패시터',unit:'EA'},    qty:10000,uom:'EA', moveType:'INBOUND',     automationFlag:false, status:'IN_TRANSIT',createdAt:now },
  { id:'mv-4', moveId:'MV-004', moveDate:now, sourceLocation:'DOCK-IN',targetLocation:'WH-A01',itemId:'item-6',item:{itemCode:'MT-1001',name:'납 솔더 페이스트',unit:'g'},qty:2500,uom:'g',moveType:'INBOUND',automationFlag:false,status:'PENDING',createdAt:now },
]

const completedMoves = MOCK_LOGISTICS.filter(move => move.status === 'COMPLETED').length
const automatedMoves = MOCK_LOGISTICS.filter(move => move.automationFlag).length
const totalMoves = MOCK_LOGISTICS.length
const moveRate = (count: number) => totalMoves ? Math.round(count / totalMoves * 1000) / 10 : 0

export const MOCK_MOVE_SUMMARY: MoveSummary = {
  total: totalMoves, completed: completedMoves, automation: automatedMoves,
  completionRate: moveRate(completedMoves), autoRate: moveRate(automatedMoves),
}

// ── Inventory ─────────────────────────────────────────────────
export const MOCK_STOCKS: InventoryStock[] = [
  { id:'stk-1', itemId:'item-1', itemCode:'PA-1000', itemName:'전자제어모듈 A', itemType:'PRODUCT',  locationCode:'WH-FG',  qtyOnHand:320, qtyAllocated:200, qtyAvailable:120, safetyStock:50,  isShortage:false, unitCode:'EA', updatedAt:now },
  { id:'stk-2', itemId:'item-6', itemCode:'MT-1001', itemName:'납 솔더 페이스트',itemType:'RAW_MATERIAL', locationCode:'WH-A01', qtyOnHand:8000,qtyAllocated:5000,qtyAvailable:3000,safetyStock:5000,isShortage:false, unitCode:'g',  updatedAt:now },
  { id:'stk-3', itemId:'item-7', itemCode:'MT-2001', itemName:'SMD 커패시터',   itemType:'COMPONENT', locationCode:'WH-B01', qtyOnHand:5000,qtyAllocated:10000,qtyAvailable:-5000,safetyStock:8000,isShortage:true,  unitCode:'EA', updatedAt:now },
  { id:'stk-4', itemId:'item-4', itemCode:'PA-4000', itemName:'PCB 기판 D',     itemType:'SEMI_PRODUCT',     locationCode:'WH-WIP', qtyOnHand:180, qtyAllocated:180, qtyAvailable:0,   safetyStock:100, isShortage:false, unitCode:'EA', updatedAt:now },
]

export const MOCK_WIP: WipRow[] = [
  { id:'wip-1', processCode:'SMT',   qtyWip:180, lineCode:'LINE-1', updatedAt:now, workOrderId:'wo-001', woNumber:'WO-2026-001', woStatus:'IN_PROGRESS', itemCode:'PA-1000', itemName:'전자제어모듈 A' },
  { id:'wip-2', processCode:'ASSEM', qtyWip:90,  lineCode:'LINE-2', updatedAt:now, workOrderId:'wo-006', woNumber:'WO-2026-006', woStatus:'IN_PROGRESS', itemCode:'PA-5000', itemName:'하우징 E' },
]

export const MOCK_INVENTORY_SUMMARY: InventorySummary = {
  totalStockItems:24, shortageCount:3, totalQtyOnHand:15200, totalWipQty:270, wipCount:2, todayMovements:38,
}

// ── Production Orders ─────────────────────────────────────────
function linkedWorkOrders(...ids: string[]): ProductionOrder['workOrders'] {
  return MOCK_WORK_ORDERS.filter(wo => ids.includes(wo.id)).map(
    ({ id, woNumber, status, plannedQty, completedQty }) => ({ id, woNumber, status, plannedQty, completedQty })
  )
}

const sampleProductionOrders: Omit<ProductionOrder, 'allocatedQty' | 'remainingQty'>[] = [
  { id:'po-1', erpOrderNo:'ERP-2026-001', itemId:'item-1', itemCode:'PA-1000', itemName:'전자제어모듈 A', unit:'EA', planQty:500, completedQty:320, progressRate:64, dueDate:d(-1), isOverdue:true, priorityCode:'HIGH', status:'IN_PROGRESS', syncedAt:now, customer:'데모 고객 A', workOrders:linkedWorkOrders('wo-001') },
  { id:'po-2', erpOrderNo:'ERP-2026-002', itemId:'item-2', itemCode:'PA-2000', itemName:'센서 모듈 B', unit:'EA', planQty:200, completedQty:0, progressRate:0, dueDate:d(5), isOverdue:false, priorityCode:'NORMAL', status:'PLANNED', syncedAt:now, customer:'데모 고객 B', workOrders:linkedWorkOrders('wo-002') },
  { id:'po-3', erpOrderNo:'ERP-2026-003', itemId:'item-3', itemCode:'PA-3000', itemName:'배터리팩 C', unit:'EA', planQty:300, completedQty:298, progressRate:99, dueDate:d(-2), isOverdue:false, priorityCode:'URGENT', status:'COMPLETED', syncedAt:now, customer:'데모 고객 C', workOrders:linkedWorkOrders('wo-003') },
]

export const MOCK_PRODUCTION_ORDERS: ProductionOrder[] = sampleProductionOrders.map(order => {
  const allocatedQty = order.workOrders.filter(w => w.status !== 'CANCELLED').reduce((sum, w) => sum + w.plannedQty, 0)
  return { ...order, allocatedQty, remainingQty: Math.max(0, order.planQty - allocatedQty) }
})

const demoOrdersByStatus = new Map<ProductionOrder['status'], number>()
for (const order of MOCK_PRODUCTION_ORDERS) {
  demoOrdersByStatus.set(order.status, (demoOrdersByStatus.get(order.status) ?? 0) + 1)
}

export const MOCK_PO_SUMMARY: PoSummary = {
  total: MOCK_PRODUCTION_ORDERS.length,
  overdue: MOCK_PRODUCTION_ORDERS.filter(order => order.isOverdue).length,
  byStatus: Array.from(demoOrdersByStatus, ([status, count]) => ({ status, count })),
}

// ── KPI Analysis ──────────────────────────────────────────────
export const MOCK_TACT_TIME: TactTimeRow[] = [
  { stepId:'step-1', routingId:'rt-1', itemCode:'PA-1000', itemName:'전자제어모듈 A', sequence:1, operationCode:'SMT-01', operationName:'SMT 장착',  workCenterName:'SMT 공정',  standardTimeMin:12, actualAvgMin:11.5, sampleCount:320, achieveRatio:95.8, status:'normal' },
  { stepId:'step-2', routingId:'rt-1', itemCode:'PA-1000', itemName:'전자제어모듈 A', sequence:2, operationCode:'AOI-01', operationName:'AOI 검사',  workCenterName:'AOI 검사',  standardTimeMin:5,  actualAvgMin:6.2,  sampleCount:318, achieveRatio:124, status:'danger' },
  { stepId:'step-3', routingId:'rt-1', itemCode:'PA-1000', itemName:'전자제어모듈 A', sequence:3, operationCode:'ASM-01', operationName:'조립',      workCenterName:'조립',      standardTimeMin:20, actualAvgMin:19.8, sampleCount:310, achieveRatio:99, status:'normal' },
  { stepId:'step-4', routingId:'rt-2', itemCode:'PA-2000', itemName:'센서 모듈 B',   sequence:1, operationCode:'SMT-02', operationName:'SMT 장착',  workCenterName:'SMT 공정',  standardTimeMin:8,  actualAvgMin:9.5,  sampleCount:42,  achieveRatio:118.8, status:'warning' },
]

export const MOCK_PROD_ANALYSIS: ProductionAnalysisRow[] = [
  { itemCode:'PA-1000', itemName:'전자제어모듈 A', unit:'EA', goodQty:312, defectQty:8,  totalQty:320, defectRate:2.5,  reportCount:45 },
  { itemCode:'PA-3000', itemName:'배터리팩 C',     unit:'EA', goodQty:296, defectQty:2,  totalQty:298, defectRate:0.67, reportCount:28 },
  { itemCode:'PA-5000', itemName:'하우징 E',       unit:'EA', goodQty:87,  defectQty:3,  totalQty:90,  defectRate:3.33, reportCount:12 },
]

// ── NCR ───────────────────────────────────────────────────────
export const MOCK_NCRS: Ncr[] = [
  { id:'ncr-1', ncrNumber:'NCR-001', workOrderId:'wo-001', operationId:'wo-001-step-2', defectType:'PROCESS', defectQty:8, description:'SMT 공정 솔더 브릿지 발생', disposition:'REWORK', status:'REWORK_IN_PROGRESS', createdAt:now, updatedAt:now, workOrder:{woNumber:'WO-2026-001',item:{name:'전자제어모듈 A',itemCode:'PA-1000'}} },
  { id:'ncr-2', ncrNumber:'NCR-002', workOrderId:'wo-005', defectType:'MATERIAL',defectQty:15,description:'자재 치수 불량',             disposition:'SCRAP',  status:'OPEN',                createdAt:now, updatedAt:now, workOrder:{woNumber:'WO-2026-005',item:{name:'PCB 기판 D',    itemCode:'PA-4000'}} },
]

// ── Bom / Routing (Simplified) ────────────────────────────────
const mockItemsById = new Map(MOCK_ITEMS.map(item => [item.id, item]))

function makeMockBom(bomId: string, parentItemId: string, components: [string, number][]): Bom {
  const parentItem = mockItemsById.get(parentItemId)!
  const lines: BomLine[] = components.map(([componentItemId, quantity], i) => ({
    id: bomId + '-line-' + (i + 1), bomId, sequence: i + 1, componentItemId,
    componentItem: mockItemsById.get(componentItemId)!, quantity, scrapRate: 0,
  }))
  return {
    id: bomId, parentItemId, parentItem, version: '1', effectiveFrom: d(-365),
    isActive: true, createdAt: now, updatedAt: now, lines, _count: { lines: lines.length },
  }
}

export const MOCK_BOMS: Bom[] = [
  makeMockBom('bom-1', 'item-1', [['item-4', 1], ['item-5', 1], ['item-7', 4]]),
  makeMockBom('bom-2', 'item-2', [['item-4', 1], ['item-7', 2]]),
]

type MockOperation = [code: string, name: string, centerId: string, time: number, setup: number, inspection: boolean, standard: string]

const mockWorkCentersById = new Map(MOCK_WORK_CENTERS.map(center => [center.id, center]))

function makeMockRouting(routingId: string, itemId: string, operations: MockOperation[]): Routing {
  const item = mockItemsById.get(itemId)!
  const steps: RoutingStep[] = operations.map(([operationCode, operationName, workCenterId, standardTimeMin, setupTimeMin, isInspection, note], i) => {
    const { code, name } = mockWorkCentersById.get(workCenterId)!
    return {
      id: routingId + '-step-' + (i + 1), routingId, sequence: i + 1,
      operationCode, operationName, workCenterId, workCenter: { code, name },
      standardTimeMin, setupTimeMin, isInspection, note,
    }
  })
  return { id: routingId, itemId, item, version: '1', isActive: true, createdAt: now,
    updatedAt: now, steps, _count: { steps: steps.length } }
}

export const MOCK_ROUTINGS: Routing[] = [
  makeMockRouting('rt-1', 'item-1', [
    ['OP-110', '부품 실장', 'wc-1', 3.0, 10, false, '작업표의 부품 번호와 장착 방향을 확인한다.'],
    ['OP-120', '리플로우', 'wc-3', 4.0, 8, false, '작업 전 지정된 설비 프로파일을 확인한다.'],
    ['OP-130', 'AOI 검사', 'wc-2', 2.0, 5, true, '누락·오정렬 판정 결과를 기록한다.'],
    ['OP-140', '기능 검사', 'wc-5', 3.5, 5, true, '검사 결과와 품목 이력을 대조한다.'],
  ]),
  makeMockRouting('rt-2', 'item-2', [
    ['OP-210', '센서 실장', 'wc-1', 2.5, 8, false, '센서 모델과 위치를 작업표와 대조한다.'],
    ['OP-220', '하우징 조립', 'wc-4', 3.0, 6, false, '체결 상태와 외관을 확인한다.'],
    ['OP-230', '출하 검사', 'wc-5', 2.0, 4, true, '검사 기록과 품목 라벨을 확인한다.'],
  ]),
]

export const MOCK_WORK_ORDER_OPERATIONS: Operation[] = MOCK_WORK_ORDERS.flatMap(wo => {
  if (wo.status === 'PLANNED' || wo.status === 'CANCELLED') return []
  const routing = MOCK_ROUTINGS.find(route => route.itemId === wo.item.id)
  return (routing?.steps ?? []).map((step, index): Operation => {
    const finished = wo.status === 'COMPLETED' || (wo.status === 'IN_PROGRESS' && index === 0)
    const running = wo.status === 'IN_PROGRESS' && index === 1
    return {
      id: wo.id + '-step-' + step.sequence, workOrderId: wo.id, sequence: step.sequence,
      workOrder: { woNumber: wo.woNumber, status: wo.status },
      routingStep: { operationCode: step.operationCode, operationName: step.operationName },
      workCenter: { name: step.workCenter.name },
      status: finished ? 'COMPLETED' : running ? 'IN_PROGRESS' : 'WAITING',
      plannedQty: wo.plannedQty, actualQty: finished ? wo.completedQty : 0,
      defectQty: finished ? wo.defectQty : 0,
    }
  })
})
