// ─────────────────────────────────────────────────────────────
// MES Portal – API 클라이언트
// 모든 API 호출은 이 모듈을 통해 일원화한다.
// ─────────────────────────────────────────────────────────────

import { demoRead } from './demo-read-model'
import { isDemoMode } from './runtime-mode'
import { MOCK_ITEMS, MOCK_BOMS, MOCK_ROUTINGS, MOCK_WORK_ORDERS, MOCK_WORK_ORDER_OPERATIONS, MOCK_LOGISTICS, MOCK_MOVE_SUMMARY, MOCK_PRODUCTION_ORDERS, MOCK_PO_SUMMARY } from './mock-data'

export const DESIGN_DEMO_MODE = isDemoMode()

const BASE_URL = process.env.NEXT_PUBLIC_API_URL
const API_PREFIX = `${BASE_URL}/api`

// ── 인증 토큰 (클라이언트 전역) ──────────────────────────────
let _authToken: string | null = null
const tokenListeners = new Set<() => void>()
export const SESSION_REJECTED = 'mes:session-rejected'

/** useAuth 또는 SessionProvider에서 accessToken 주입 */
export function setAuthToken(token: string | null) {
  if (_authToken === token) return
  _authToken = token
  tokenListeners.forEach(listener => listener())
}

export function subscribeAuthToken(listener: () => void) {
  tokenListeners.add(listener)
  return () => { tokenListeners.delete(listener) }
}

export function getAuthToken(): string | null {
  return _authToken
}

// ── 공통 응답 래퍼 (NestJS ApiResponse 규격) ──────────────────
export interface ApiResponse<T = unknown> {
  data:       T
  statusCode: number
  message:    string
  timestamp:  string
}

export interface PaginatedResponse<T = unknown> {
  data:  T[]
  total: number
  page:  number
  limit: number
}

// ── API 에러 ─────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(
    public readonly status:  number,
    public readonly message: string,
    public readonly detail?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// ── fetch 래퍼 ───────────────────────────────────────────────
async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  if (DESIGN_DEMO_MODE) {
    if ((init?.method ?? 'GET') !== 'GET') return demoReadOnly<T>()
    const result = demoRead(path)
    if (result === undefined) throw new ApiError(404, '지원되지 않는 데모 조회 또는 데이터 없음: ' + path)
    return result as T
  }
  if (!BASE_URL) throw new ApiError(503, 'MES API 주소가 구성되지 않았습니다.')
  const token = getAuthToken()
  if (!token) throw new ApiError(401, '로그인 세션이 필요합니다.')
  const url = `${API_PREFIX}${path}`

  const headers: Record<string, string> = {
    ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers as Record<string, string>),
  }
  headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(url, { ...init, headers })

  if (!res.ok) {
    // Do not revoke a newer session because an old request failed. Never retry a write.
    if (res.status === 401 && getAuthToken() === token) {
      setAuthToken(null)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_REJECTED))
    }
    let detail: unknown
    try { detail = await res.json() } catch { /* empty */ }
    // 서버가 알려준 사유를 화면에 그대로 보여 준다.
    const reason = res.status < 500 ? (detail as { message?: string | string[] } | undefined)?.message : undefined
    throw new ApiError(res.status, [reason].flat().filter(Boolean).join(' / ') || `API Error ${res.status}: ${path}`, detail)
  }

  // 204 No Content
  if (res.status === 204) return undefined as T

  const json = await res.json()
  // NestJS ApiResponse 래퍼 { statusCode, message, data } 형식만 벗기기
  // PagedResult { data:[], total, page, limit } 는 그대로 반환
  if (json !== null && typeof json === 'object' && 'statusCode' in json && 'data' in json) {
    return json.data
  }
  return json
}

// ── HTTP 메서드 헬퍼 ─────────────────────────────────────────
export const api = {
  get<T>(path: string, params?: Record<string, string | number | boolean | undefined>) {
    const url = params
      ? `${path}?${new URLSearchParams(
          Object.fromEntries(
            Object.entries(params)
              .filter(([, v]) => v !== undefined)
              .map(([k, v]) => [k, String(v)])
          )
        ).toString()}`
      : path
    return request<T>(url, { method: 'GET' })
  },

  post<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },

  patch<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  },

  delete<T>(path: string) {
    return request<T>(path, { method: 'DELETE' })
  },
}

// ─────────────────────────────────────────────────────────────
// 도메인별 API 함수
// ─────────────────────────────────────────────────────────────

export interface CodeMasterEntry {
  id: string; domainKey: string; code: string; name: string; description?: string | null
  sortOrder: number; isActive: boolean; effectiveFrom?: string | null; effectiveTo?: string | null
  revision: number; createdByName: string; updatedByName: string; updatedAt: string
}
export interface CodeMasterHistory { id: string; action: string; revision: number; actorName: string; createdAt: string }
export const codeMasterApi = {
  list(domainKey?: string, includeInactive = true) { return api.get<CodeMasterEntry[]>('/code-master', { ...(domainKey ? { domainKey } : {}), includeInactive }) },
  history(id: string) { return api.get<CodeMasterHistory[]>(`/code-master/${id}/history`) },
  create(body: { domainKey: string; code: string; name: string; description?: string; sortOrder?: number }) { return api.post<CodeMasterEntry>('/code-master', body) },
  update(id: string, body: Partial<Pick<CodeMasterEntry, 'name' | 'description' | 'sortOrder'>> & { revision: number }) { return api.patch<CodeMasterEntry>(`/code-master/${id}`, body) },
  setActive(id: string, revision: number, isActive: boolean) { return api.patch<CodeMasterEntry>(`/code-master/${id}/active`, { revision, isActive }) },
}

export interface InspectionMappingDraft {
  id:string; itemId:string; routingStepId:string; inspectionType:'INCOMING'|'IN_PROCESS'|'FINAL'|'OUTGOING'
  inspectionItemCode:string; inspectionItemName:string; unitCode:string; version:string
  effectiveFrom:string|null; effectiveTo:string|null; status:string; isActive:boolean; revision:number
  reviewerId:string|null; reviewerName:string|null; reviewerAssignedAt:string|null; createdById:string
  item:{itemCode:string;name:string}; routingStep:{sequence:number;operationCode:string;operationName:string;workCenter:{code:string;name:string};routing:{version:string}}
}
export interface InspectionMappingOptionItem { id:string; itemCode:string; name:string; unit:string; itemType:string }
export interface InspectionMappingOptionStep { id:string; sequence:number; operationCode:string; operationName:string; routing:{itemId:string;version:string}; workCenter:{code:string;name:string} }
export interface InspectionMappingReviewer { id:string;username:string;name:string }
export const inspectionMappingApi = {
  options(itemId?:string) { return api.get<{items:InspectionMappingOptionItem[];steps:InspectionMappingOptionStep[]}>('/inspection-mappings/options',{itemId}) },
  reviewers() { return api.get<InspectionMappingReviewer[]>('/inspection-mappings/reviewers') },
  list(includeInactive=true) { return api.get<InspectionMappingDraft[]>('/inspection-mappings',{includeInactive}) },
  history(id:string) { return api.get<Array<{id:string;action:string;revision:number;actorName:string;createdAt:string}>>(`/inspection-mappings/${id}/history`) },
  create(body:Pick<InspectionMappingDraft,'itemId'|'routingStepId'|'inspectionType'|'inspectionItemCode'|'inspectionItemName'|'unitCode'|'version'> & {effectiveFrom?:string;effectiveTo?:string}) { return api.post<InspectionMappingDraft>('/inspection-mappings',body) },
  update(id:string,body:{revision:number;inspectionItemName?:string;unitCode?:string}) { return api.patch<InspectionMappingDraft>(`/inspection-mappings/${id}`,body) },
  assignReviewer(id:string,revision:number,reviewerId:string) { return api.patch<InspectionMappingDraft>(`/inspection-mappings/${id}/reviewer`,{revision,reviewerId}) },
  setActive(id:string,revision:number,isActive:boolean) { return api.patch<InspectionMappingDraft>(`/inspection-mappings/${id}/active`,{revision,isActive}) },
}

// ── WorkOrder ─────────────────────────────────────────────────
export type WoStatus =
  | 'PLANNED' | 'RELEASED' | 'IN_PROGRESS'
  | 'ON_HOLD' | 'COMPLETED' | 'CLOSED' | 'CANCELLED'

export interface WorkOrder {
  id:           string
  woNumber:     string
  status:       WoStatus
  plannedQty:   number
  completedQty: number
  defectQty:    number
  plannedStart: string
  plannedEnd:   string
  actualStart?: string
  actualEnd?:   string
  lotNo?:       string
  priority:     number
  note?:        string
  createdAt:    string
  updatedAt:    string
  item: {
    id:       string
    itemCode: string
    name:     string
    unit:     string
    itemType: string
  }
  routing?: { id: string; name: string } | null
  _count?: { operations: number }
}

export interface CreateWorkOrderDto {
  itemId:       string
  routingId?:   string
  plannedQty:   number
  plannedStart: string
  plannedEnd:   string
  priority?:    number
  lotNo?:       string
  note?:        string
}

export interface WorkOrderListParams {
  status?: WoStatus
  plannedStartFrom?: string
  plannedStartTo?: string
  planScope?: 'all' | 'components'
  search?: string
  page?: number
  limit?: number
}
export interface WorkOrderPlanSummary {
  total: number; activeTotal: number; completed: number; inProgress: number; cancelled: number; delayed: number; completionRate: number
  byUnit: { unit: string; plannedQty: number | string; completedQty: number | string }[]
}
function demoPlanRows(params?: WorkOrderListParams) {
  const q = params?.search?.trim().toLowerCase()
  return MOCK_WORK_ORDERS.filter(wo =>
    (!params?.status || wo.status === params.status) &&
    (params?.planScope !== 'components' || ['COMPONENT','SEMI_PRODUCT'].includes(wo.item.itemType)) &&
    (!q || [wo.woNumber,wo.lotNo,wo.item.itemCode,wo.item.name].some(v=>v?.toLowerCase().includes(q))) &&
    demoDateMatches(wo.plannedStart, params?.plannedStartFrom, params?.plannedStartTo))
}
export const workOrderApi = {
  findByNumber(woNumber: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_WORK_ORDERS.find(wo => wo.woNumber === woNumber), '작업지시')
    return api.get<WorkOrder>(`/work-orders/by-number/${encodeURIComponent(woNumber)}`)
  },
  list(params?: WorkOrderListParams) {
    if (DESIGN_DEMO_MODE) return Promise.resolve(designPage(demoPlanRows(params), params?.page, params?.limit))
    return api.get<PaginatedResponse<WorkOrder>>('/work-orders', params ? {...params} : undefined)
  },
  planSummary(params?: WorkOrderListParams) {
    if (!DESIGN_DEMO_MODE) return api.get<WorkOrderPlanSummary>('/work-orders/plan-summary', params ? {...params} : undefined)
    const rows=demoPlanRows(params), active=rows.filter(w=>w.status!=='CANCELLED')
    const completed=active.filter(w=>['COMPLETED','CLOSED'].includes(w.status)).length
    const byUnit=new Map<string,{unit:string;plannedQty:number;completedQty:number}>()
    for(const w of active) {
      const r=byUnit.get(w.item.unit)??{unit:w.item.unit,plannedQty:0,completedQty:0}
      r.plannedQty+=Number(w.plannedQty);r.completedQty+=Number(w.completedQty);byUnit.set(r.unit,r)
    }
    return Promise.resolve({total:rows.length,activeTotal:active.length,completed,inProgress:active.filter(w=>w.status==='IN_PROGRESS').length,
      cancelled:rows.length-active.length,delayed:active.filter(w=>!['COMPLETED','CLOSED'].includes(w.status)&&new Date(w.plannedEnd)<new Date()).length,
      completionRate:active.length?Math.round(completed/active.length*1000)/10:0,byUnit:[...byUnit.values()]})
  },

  get(id: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_WORK_ORDERS.find(wo => wo.id === id), '작업지시')
    return api.get<WorkOrder>(`/work-orders/${id}`)
  },

  create(dto: CreateWorkOrderDto) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<WorkOrder>()
    return api.post<WorkOrder>('/work-orders', dto)
  },

  changeStatus(id: string, status: WoStatus, reason?: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<WorkOrder>()
    return api.patch<WorkOrder>(`/work-orders/${id}/status`, { status, reason })
  },
}

// ── Operation ─────────────────────────────────────────────────
export type OpStatus =
  | 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED' | 'ON_HOLD'

export interface Operation {
  id:           string
  sequence:     number
  status:       OpStatus
  plannedQty:   number | string
  actualQty:    number | string
  defectQty:    number | string
  startedAt?:   string
  completedAt?: string
  workOrderId:  string
  workOrder?:   { woNumber: string; status: WoStatus }
  routingStep?: { operationCode: string; operationName: string } | null
  workCenter?:  { id?: string; code?: string; name: string }
  machine?:     { id: string; machineCode: string; name: string; isActive: boolean; statusHistory: Array<{ status: MachineStatus; startedAt: string }> } | null
  operator?:    { id: string; name: string } | null
  productionResults?: ProductionResult[]
}

export interface ProductionResult {
  id:           string
  goodQty:      number | string
  defectQty:    number | string
  reportedAt:   string
  operatorId?:  string
  defectCode?: string
}

export interface ReportResultDto {
  goodQty:       number
  defectQty:     number
  defectCode?: string
  badgeProof:    string
  submissionKey: string
}

export const badgeApi = {
  verify(employeeNo: string, pin: string, operationId: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<{ proof: string; operator: { id: string; name: string; employeeNo: string } }>()
    return api.post<{ proof: string; operator: { id: string; name: string; employeeNo: string } }>('/operators/badge-pin/verify', { employeeNo, pin, operationId })
  },
  change(employeeNo: string, currentPin: string, newPin: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<{ operatorId: string }>()
    return api.post<{ operatorId: string }>('/operators/badge-pin/change', { employeeNo, currentPin, newPin })
  },
}

export const operationApi = {
  listByWorkOrder(workOrderId: string) {
    if (DESIGN_DEMO_MODE) return Promise.resolve(MOCK_WORK_ORDER_OPERATIONS.filter(op => op.workOrderId === workOrderId))
    return api.get<Operation[]>(`/operations/by-work-order/${workOrderId}`)
  },

  get(id: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_WORK_ORDER_OPERATIONS.find(op => op.id === id), '공정')
    return api.get<Operation>(`/operations/${id}`)
  },

  changeStatus(id: string, status: OpStatus, opts?: {
    machineId?:  string
    operatorId?: string
    reason?:     string
  }) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Operation>()
    return api.patch<Operation>(`/operations/${id}/status`, { status, ...opts })
  },

  reportResult(id: string, dto: ReportResultDto) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<ProductionResult>()
    return api.post<ProductionResult>(`/operations/${id}/results`, dto)
  },
}

// ── Machine ───────────────────────────────────────────────────
export type MachineStatus = 'RUNNING' | 'IDLE' | 'DOWN' | 'PM' | 'SETUP'

export interface MachineStatusLog {
  id: string
  status: MachineStatus
  startedAt: string
  endedAt?: string | null
  reason?: string | null
  operatorId?: string | null
}

export interface Machine {
  id:           string
  machineCode:  string
  name:         string
  model?:       string
  manufacturer?: string
  installDate?: string
  isActive:     boolean
  workCenter:   { id: string; name: string; code: string }
  currentStatus?: {
    status:    MachineStatus
    startedAt: string
    reason?:   string
  } | null
  statusHistory?: MachineStatusLog[]
}

export const machineApi = {
  list(params?: { workCenterId?: string; activeOnly?: boolean; search?: string; page?: number; limit?: number }) {
    return api.get<PaginatedResponse<Machine>>('/machines', params)
  },

  get(id: string) {
    return api.get<Machine>(`/machines/${id}`)
  },

  observedDay(id: string) {
    return api.get<{ machineId: string; date: string; timeZone: string; metricDefinition: string; totalMin: number; observedMin: number; unobservedMin: number; statusMinutes: Record<string, number>; runningMin: number }>(`/machines/${id}/oee`)
  },

  changeStatus(id: string, status: MachineStatus, reason?: string) {
    return api.patch<Machine>(`/machines/${id}/status`, { status, reason })
  },
  create(dto: { machineCode: string; name: string; workCenterId: string; model?: string; manufacturer?: string; installDate?: string }) {
    return api.post<Machine>('/machines', dto)
  },
  update(id: string, dto: { name?: string; workCenterId?: string; model?: string; manufacturer?: string; installDate?: string; isActive?: boolean }) {
    return api.patch<Machine>(`/machines/${id}`, dto)
  },
  deactivate(id: string) {
    return api.delete<Machine>(`/machines/${id}`)
  },
  events(params?: { machineId?: string; eventType?: string; limit?: number }) {
    return api.get<MachineEvent[]>('/machines/events', params)
  },
}

export interface MachineEvent {
  id: string
  machineId: string
  eventType: string
  eventCode?: string | null
  eventValue?: string | null
  severity?: string | null
  occurredAt: string
  receivedAt: string
  machine?: { machineCode: string; name: string }
}

// ── Item ──────────────────────────────────────────────────────
export type ItemType = 'PRODUCT' | 'SEMI_PRODUCT' | 'RAW_MATERIAL' | 'COMPONENT' | 'CONSUMABLE'

export interface Item {
  id:          string
  itemCode:    string
  name:        string
  nameEn?:     string
  itemType:    ItemType
  unit:        string
  revision:    string
  drawingNo?:  string
  description?: string
  isActive:    boolean
  createdAt:   string
  updatedAt:   string
}

export interface CreateItemDto {
  itemCode:    string
  name:        string
  nameEn?:     string
  itemType:    ItemType
  unit?:       string
  revision?:   string
  drawingNo?:  string
  description?: string
}

function demoDateMatches(date: string, from?: string, to?: string): boolean {
  const day = date.slice(0, 10)
  return (!from || day >= from.slice(0, 10)) && (!to || day <= to.slice(0, 10))
}

function designPage<T>(data: T[], page = 1, limit = 20): PaginatedResponse<T> {
  return { data: data.slice((page - 1) * limit, page * limit), total: data.length, page, limit }
}

function demoLookup<T>(entry: T | undefined, label: string): Promise<T> {
  return entry === undefined
    ? Promise.reject(new ApiError(404, label + '을(를) 찾을 수 없습니다.'))
    : Promise.resolve(entry)
}

function demoReadOnly<T>(): Promise<T> {
  return Promise.reject(new ApiError(403, '데모 데이터는 조회만 가능합니다.'))
}

export const itemApi = {
  list(params?: {
    itemType?: ItemType
    search?: string
    isActive?: boolean
    page?: number
    limit?: number
  }) {
    if (DESIGN_DEMO_MODE) {
      const q = params?.search?.trim().toLowerCase()
      const rows = MOCK_ITEMS.filter(item =>
        (!params?.itemType || item.itemType === params.itemType) &&
        (params?.isActive === undefined || item.isActive === params.isActive) &&
        (!q || [item.itemCode, item.name, item.nameEn].some(value => value?.toLowerCase().includes(q)))
      )
      return Promise.resolve(designPage(rows, params?.page, params?.limit))
    }
    return api.get<PaginatedResponse<Item>>('/items', params)
  },

  get(id: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_ITEMS.find(item => item.id === id), '품목')
    return api.get<Item>(`/items/${id}`)
  },

  create(dto: CreateItemDto) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Item>()
    return api.post<Item>('/items', dto)
  },

  update(id: string, dto: Partial<CreateItemDto>) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Item>()
    return api.patch<Item>(`/items/${id}`, dto)
  },

  remove(id: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<void>()
    return api.delete<void>(`/items/${id}`)
  },
}

// ── Inspection (품질검사) ──────────────────────────────────────
export type QualityResult   = 'PASS' | 'FAIL' | 'CONDITIONAL'
export type InspectionType  = 'INCOMING' | 'IN_PROCESS' | 'FINAL' | 'OUTGOING'

export interface Inspection {
  id:             string
  operationId:    string
  inspectionType: InspectionType
  inspectedAt:    string
  inspectedQty:   number
  passQty:        number
  failQty:        number
  result:         QualityResult
  inspectorId?:   string
  note?:          string
  operation?: {
    id:          string
    sequence:    number
    workOrder:   { woNumber: string; item: { name: string } }
    routingStep?: { operationName: string; workCenter?: { name: string } } | null
  }
}

export interface CreateInspectionDto {
  operationId:    string
  inspectionType: InspectionType
  inspectedQty:   number
  passQty:        number
  failQty?:       number
  result:         QualityResult
  inspectorId?:   string
  note?:          string
}

export interface InspectionSummary {
  inspections: Inspection[]
  summary: { total: number; passed: number; failed: number; passRate: number | null }
}

export interface InspectionMonitoring {
  inspectionType: InspectionType
  groupBy: 'day' | 'workCenter' | 'workOrder'
  from: string
  to: string
  timeZone: string
  definition: string
  summary: { inspectionCount: number; passedRecords: number; failedRecords: number; conditionalRecords: number; unitGroupCount: number }
  groups: Array<{ groupKey: string; label: string; detailCode: string | null; unitCode: string; inspectionCount: number; inspectedQty: number; passQty: number; failQty: number; passedRecords: number; failedRecords: number; conditionalRecords: number; failRatePct: number | null; passRatePct: number | null }>
}

export const inspectionApi = {
  monitoring(params: { inspectionType: InspectionType; from: string; to: string; groupBy: 'day' | 'workCenter' | 'workOrder' }) {
    return api.get<InspectionMonitoring>('/inspections/monitoring', params)
  },
  list(params?: {
    workOrderId?:    string
    operationId?:    string
    inspectionType?: InspectionType
    result?:         QualityResult
    page?:           number
    limit?:          number
  }) {
    return api.get<PaginatedResponse<Inspection>>('/inspections', params)
  },

  listByOperation(operationId: string) {
    return api.get<Inspection[]>(`/inspections/by-operation/${operationId}`)
  },

  summaryByWorkOrder(workOrderId: string) {
    return api.get<InspectionSummary>(`/inspections/summary/work-order/${workOrderId}`)
  },

  create(dto: CreateInspectionDto) {
    return api.post<Inspection>('/inspections', dto)
  },
}

// ── WorkCenter ────────────────────────────────────────────────

export type EquipmentItemReferenceKind = 'JIG' | 'SPARE_PART'
export interface EquipmentItemReference {
  id:string; machineId:string; itemId:string; kind:EquipmentItemReferenceKind; maintenanceRequestId:string|null
  note:string|null; isActive:boolean; revision:number; createdById:string; createdByName:string; updatedById:string; updatedByName:string
  machine:{id:string;machineCode:string;name:string;isActive:boolean;workCenter:{id:string;code:string;name:string;isActive:boolean}}
  item:{id:string;itemCode:string;name:string;itemType:ItemType;unit:string;isActive:boolean}
  maintenanceRequest?:{id:string;pmNumber:string;title:string;status:string;machineId:string}|null
}
export const equipmentItemReferenceApi = {
  list:(params?:{machineId?:string;kind?:EquipmentItemReferenceKind;activeOnly?:boolean})=>api.get<EquipmentItemReference[]>('/machines/item-references',params),
  page:(params:{machineId:string;kind:EquipmentItemReferenceKind;activeOnly:boolean;search?:string;page:number;limit:number})=>api.get<PaginatedResponse<EquipmentItemReference>>('/machines/item-references',params),
  history:(id:string)=>api.get<Array<{id:string;action:string;revision:number;actorId:string;actorName:string;createdAt:string}>>('/machines/item-references/'+id+'/history'),
  create:(body:{machineId:string;itemId:string;kind:EquipmentItemReferenceKind;maintenanceRequestId?:string;note?:string})=>api.post<EquipmentItemReference>('/machines/item-references',body),
  update:(id:string,body:{revision:number;note?:string|null;isActive?:boolean})=>api.patch<EquipmentItemReference>('/machines/item-references/'+id,body),
}


export interface WorkCenter {
  id:          string
  code:        string
  name:        string
  description?: string
  capacity:    number
  isActive:    boolean
  createdAt:   string
  updatedAt:   string
  machines?:   { id: string; machineCode: string; name: string; isActive: boolean }[]
  _count?:     { operations: number }
}

export interface CreateWorkCenterDto {
  code:        string
  name:        string
  description?: string
  capacity?:   number
}

export const workCenterApi = {
  list(params?: { search?: string; page?: number; limit?: number }) {
    return api.get<PaginatedResponse<WorkCenter>>('/work-centers', params)
  },
  get(id: string) {
    return api.get<WorkCenter>(`/work-centers/${id}`)
  },
  create(dto: CreateWorkCenterDto) {
    return api.post<WorkCenter>('/work-centers', dto)
  },
  update(id: string, dto: Partial<CreateWorkCenterDto>) {
    return api.patch<WorkCenter>(`/work-centers/${id}`, dto)
  },
  remove(id: string) {
    return api.delete<void>(`/work-centers/${id}`)
  },
}

// ── NCR (부적합 보고서) ───────────────────────────────────────
export type NcrStatus      = 'OPEN' | 'REWORK_IN_PROGRESS' | 'CLOSED' | 'SCRAPPED'
export type NcrDisposition = 'REWORK' | 'SCRAP' | 'USE_AS_IS' | 'RETURN_VENDOR'
export type DefectType     = 'MATERIAL' | 'PROCESS' | 'MACHINE' | 'OPERATOR' | 'OTHER'

export interface Ncr {
  id:             string
  ncrNumber:      string
  workOrderId:    string
  operationId?:   string
  defectType:     DefectType
  defectQty:      number
  description:    string
  disposition:    NcrDisposition
  status:         NcrStatus
  reworkWoId?:    string
  reportedBy?:    string
  closedAt?:      string
  closedNote?:    string
  createdAt:      string
  updatedAt:      string
  workOrder?: {
    woNumber: string
    lotNo?:   string
    item:     { name: string; itemCode: string }
  }
  operation?: {
    sequence:    number
    routingStep?: { operationName: string } | null
  } | null
  reworkWo?: { id: string; woNumber: string; status: WoStatus } | null
}

export interface CreateNcrDto {
  workOrderId:  string
  operationId?: string
  defectType:   DefectType
  defectQty:    number
  description:  string
  disposition?: NcrDisposition
  reportedBy?:  string
}

export interface NcrSummary {
  total: number; open: number; reworking: number; closed: number; totalDefectQty: number
}

export const ncrApi = {
  list(params?: {
    workOrderId?: string
    status?:      NcrStatus
    page?:        number
    limit?:       number
  }) {
    return api.get<PaginatedResponse<Ncr>>('/ncr', params)
  },
  get(id: string) {
    return api.get<Ncr>(`/ncr/${id}`)
  },
  summaryByWorkOrder(workOrderId: string) {
    return api.get<NcrSummary>(`/ncr/summary/work-order/${workOrderId}`)
  },
  create(dto: CreateNcrDto) {
    return api.post<Ncr>('/ncr', dto)
  },
  linkReworkWo(id: string, reworkWoId: string) {
    return api.patch<Ncr>(`/ncr/${id}/rework-wo`, { reworkWoId })
  },
  close(id: string, dto: { disposition?: NcrDisposition; closedNote?: string }) {
    return api.patch<Ncr>(`/ncr/${id}/close`, dto)
  },
}

// ── Alarm (알람 & 예외) ───────────────────────────────────────
export type AlarmSeverity = 'CRITICAL' | 'WARNING' | 'INFO'
export type AlarmCategory = 'MACHINE' | 'WORK_ORDER' | 'QUALITY' | 'KPI'

export interface Alarm {
  id:               string
  severity:         AlarmSeverity
  category:         AlarmCategory
  code:             string
  title:            string
  message:          string
  sourceId?:        string
  sourceRef?:       string
  createdAt:        string
  acknowledgedAt?:  string
  acknowledgedBy?:  string
}

export interface AlarmListResponse {
  data:        Alarm[]
  total:       number
  unackCount:  number
}

export const alarmApi = {
  list(params?: {
    severity?:   AlarmSeverity
    category?:   AlarmCategory
    unackOnly?:  boolean
    page?:       number
    limit?:      number
  }) {
    return api.get<AlarmListResponse>('/alarms', {
      ...params,
      unackOnly: params?.unackOnly ? 'true' : undefined,
    } as Record<string, string | number | boolean | undefined>)
  },

  getCount() {
    return api.get<{ unackCount: number }>('/alarms/count')
  },

  acknowledge(id: string) {
    return api.patch<Alarm>(`/alarms/${id}/acknowledge`)
  },

  acknowledgeAll() {
    return api.patch<{ acknowledged: number }>('/alarms/acknowledge-all')
  },
}

// ── LOT Traceability ──────────────────────────────────────────
export interface LotSearchResult {
  id:           string
  woNumber:     string
  lotNo:        string
  status:       WoStatus
  item:         { name: string; itemCode: string }
  plannedStart: string
  plannedEnd:   string
}

export interface LotTraceOperation {
  id:           string
  sequence:     number
  status:       OpStatus
  plannedQty:   number
  defectQty:    number
  actualQty:    number
  startedAt?:   string
  completedAt?: string
  routingStep?: { operationName: string; workCenter?: { name: string } } | null
  machine?:     { machineCode: string; name: string } | null
  laborLogs:    { operator: { name: string; employeeNo: string } | null; startedAt: string; endedAt?: string }[]
  productionResults: { goodQty: number; defectQty: number; reportedAt: string }[]
  inspections:  {
    inspectionType: InspectionType
    result:         QualityResult
    passQty:        number
    failQty:        number
    inspectedAt:    string
    note?:          string
  }[]
}

export interface LotTrace {
  id:           string
  woNumber:     string
  lotNo:        string
  status:       WoStatus
  plannedQty:   number
  completedQty: number
  defectQty:    number
  plannedStart: string
  plannedEnd:   string
  actualStart?: string
  actualEnd?:   string
  item:         { id: string; itemCode: string; name: string; unit: string }
  routing?:     { version: number } | null
  operations:   LotTraceOperation[]
}

export const lotApi = {
  search(q: string) {
    return api.get<LotSearchResult[]>('/work-orders/lot/search', { q })
  },
  trace(lotNo: string) {
    return api.get<LotTrace>(`/work-orders/lot/trace/${encodeURIComponent(lotNo)}`)
  },
}

// ── Operator ──────────────────────────────────────────────────
export interface Operator {
  id:         string
  employeeNo: string
  name:       string
  department?: string
  skills:     string[]
  isActive:   boolean
  createdAt:  string
  updatedAt:  string
}

export interface CreateOperatorDto {
  employeeNo:  string
  name:        string
  department?: string
  skills?:     string[]
}

export const operatorApi = {
  resetBadgePin(id: string, temporaryPin: string) {
    return api.post<{ operatorId: string; mustChange: boolean }>(`/operators/${id}/badge-pin/reset`, { temporaryPin })
  },
  list(params?: { search?: string; department?: string; isActive?: boolean; page?: number; limit?: number }) {
    return api.get<PaginatedResponse<Operator>>('/operators', params)
  },
  get(id: string) {
    return api.get<Operator>(`/operators/${id}`)
  },
  create(dto: CreateOperatorDto) {
    return api.post<Operator>('/operators', dto)
  },
  update(id: string, dto: Partial<CreateOperatorDto>) {
    return api.patch<Operator>(`/operators/${id}`, dto)
  },
  remove(id: string) {
    return api.delete<void>(`/operators/${id}`)
  },
}

// ── MaterialInput (자재투입) ───────────────────────────────────

export interface MaterialInput {
  id:          string
  workOrderId: string
  lotNo?:      string
  wmsLotId?:   string | null
  plannedQty:  number
  actualQty:   number
  inputAt?:    string
  operatorId?: string
  isKitted:    boolean
  kittingRate: number
  material: {
    id:       string
    itemCode: string
    name:     string
    unit:     string
  }
  workOrder: {
    id:       string
    woNumber: string
    status:   WoStatus
    item:     { itemCode: string; name: string }
  }
}

export interface KittingStatusItem {
  itemCode:   string
  itemName:   string  // backend formats to itemName in kitting response
  unit:       string
  plannedQty: number
  actualQty:  number
  isKitted:   boolean
  rate:       number
}

export interface KittingStatus {
  workOrderId: string
  total:       number
  kitted:      number
  rate:        number
  items:       KittingStatusItem[]
}

export interface MaterialBomReference {
  workOrderId: string
  woNumber: string
  asOf: string
  basis: 'CURRENT_EFFECTIVE_BOM_REFERENCE'
  status: 'NO_REFERENCE' | 'AMBIGUOUS_REFERENCE' | 'COMPARABLE'
  reference: null | { id: string; version: string; effectiveFrom: string; effectiveTo: string | null }
  recorded: Array<{ id: string; itemCode: string; name: string; unit: string; recordCount: number }>
  notInReference: Array<{ id: string; itemCode: string; name: string; unit: string; recordCount: number }>
  notRecorded: Array<{ id: string; itemCode: string; name: string; unit: string }>
}

export interface CreateMaterialInputDto {
  workOrderId: string
  materialId:  string
  lotNo?:      string
  plannedQty:  number
  actualQty?:  number
  operatorId?: string
  scanProof?: string
}

export interface UpdateMaterialInputDto {
  actualQty?:  number
  lotNo?:      string | null
  operatorId?: string
  scanProof?: string
}

export interface MaterialScanVerification {
  proof: string
  expiresInSeconds: number
  workOrderId: string
  materialId: string
  inputId: string | null
  wmsLotId: string
  lotNo: string
  bomId: string
  availableAtCheck: string
  basis: 'WMS_READ_ONLY_SNAPSHOT'
}

export const materialInputApi = {
  scanGateStatus() {
    return api.get<{ required: boolean; labelFormat: string; source: string }>('/material-inputs/scan-gate/status')
  },
  verifyScan(dto: { workOrderId: string; materialId: string; inputId?: string; actualQty: number; label: string }) {
    return api.post<MaterialScanVerification>('/material-inputs/scan-gate/verify', dto)
  },
  list(workOrderId?: string) {
    return api.get<MaterialInput[]>('/material-inputs', workOrderId ? { workOrderId } : undefined)
  },
  traceLot(itemId: string, lotNo: string, page = 1, limit = 50) {
    return api.get<PaginatedResponse<MaterialInput>>('/material-inputs/lot-trace', { itemId, lotNo, page, limit })
  },
  bomReference(workOrderId: string) {
    return api.get<MaterialBomReference>(`/material-inputs/bom-reference/${encodeURIComponent(workOrderId)}`)
  },
  get(id: string) {
    return api.get<MaterialInput>(`/material-inputs/${id}`)
  },
  kittingStatus(workOrderId: string) {
    return api.get<KittingStatus>(`/material-inputs/kitting-status/${workOrderId}`)
  },
  create(dto: CreateMaterialInputDto) {
    return api.post<MaterialInput>('/material-inputs', dto)
  },
  update(id: string, dto: UpdateMaterialInputDto) {
    return api.patch<MaterialInput>(`/material-inputs/${id}`, dto)
  },
  remove(id: string) {
    return api.delete<void>(`/material-inputs/${id}`)
  },
}

// ── Maintenance (유지보수 PM) ──────────────────────────────────

export type MaintenanceType     = 'PREVENTIVE' | 'CORRECTIVE' | 'PREDICTIVE' | 'INSPECTION'
export type MaintenancePriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type MaintenanceStatus   = 'REQUESTED' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED'

export interface MaintenanceRequest {
  id:              string
  pmNumber:        string
  machineId:       string
  maintenanceType: MaintenanceType
  priority:        MaintenancePriority
  status:          MaintenanceStatus
  title:           string
  description?:    string
  symptom?:        string
  scheduledAt?:    string
  startedAt?:      string
  completedAt?:    string
  assignedTo?:     string
  reportedBy?:     string
  workContent?:    string
  partsUsed?:      string
  downtime?:       number
  cost?:           number
  autoGenerated:   boolean
  sourceAlarmId?:  string
  createdAt:       string
  updatedAt:       string
  machine: {
    id:          string
    machineCode: string
    name:        string
    workCenter:  { name: string }
  }
}

export interface MaintenanceSummary {
  total:           number
  open:            number
  inProgress:      number
  completed:       number
  cancelled:       number
  avgDowntimeMin:  number
}

export interface MaintenancePage {
  data: MaintenanceRequest[]
  total: number
  page: number
  limit: number
}

export interface CreateMaintenanceDto {
  machineId:       string
  maintenanceType?: MaintenanceType
  priority?:       MaintenancePriority
  title:           string
  description?:    string
  symptom?:        string
  scheduledAt?:    string
  assignedTo?:     string
  reportedBy?:     string
}

export interface UpdateMaintenanceDto {
  status?:       MaintenanceStatus
  assignedTo?:   string
  scheduledAt?:  string
  startedAt?:    string
  completedAt?:  string
  workContent?:  string
  partsUsed?:    string
  downtime?:     number
  cost?:         number
}

export const maintenanceApi = {
  list(params?: { machineId?: string; status?: string; type?: string; search?: string; page?: number; limit?: number }) {
    return api.get<MaintenanceRequest[]>('/maintenance', params)
  },
  listPage(params?: { machineId?: string; status?: string; type?: string; search?: string; page?: number; limit?: number }) {
    return api.get<MaintenancePage>('/maintenance/paged', params)
  },
  summary() {
    return api.get<MaintenanceSummary>('/maintenance/summary')
  },
  get(id: string) {
    return api.get<MaintenanceRequest>(`/maintenance/${id}`)
  },
  create(dto: CreateMaintenanceDto) {
    return api.post<MaintenanceRequest>('/maintenance', dto)
  },
  update(id: string, dto: UpdateMaintenanceDto) {
    return api.patch<MaintenanceRequest>(`/maintenance/${id}`, dto)
  },
}

// ── Auth / RBAC ───────────────────────────────────────────────
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED'

export interface Role {
  id:          string
  code:        string
  name:        string
  description?: string
  permissions: string[]
  isSystem:    boolean
  _count?:     { users: number }
}

export interface MesUser {
  id:          string
  username:    string
  email:       string
  name:        string
  department?: string
  status:      UserStatus
  lastLoginAt?: string
  operatorId?: string
  createdAt:   string
  updatedAt:   string
  role: {
    id:          string
    code:        string
    name:        string
    permissions: string[]
  }
}

export interface LoginResponse {
  user:    MesUser
  token:   string
  message: string
}

export interface CreateUserDto {
  username:    string
  email:       string
  password:    string
  name:        string
  roleId:      string
  department?: string
  operatorId?: string
}

export const authApi = {
  login(username: string, password: string) {
    return api.post<LoginResponse>('/auth/login', { username, password })
  },
  getProfile(userId: string) {
    return api.get<MesUser>(`/auth/profile/${userId}`)
  },
  listUsers(params?: { roleId?: string; status?: UserStatus }) {
    return api.get<MesUser[]>('/users', params)
  },
  createUser(dto: CreateUserDto) {
    return api.post<MesUser>('/users', dto)
  },
  updateUserStatus(id: string, status: UserStatus) {
    return api.patch<MesUser>(`/users/${id}/status`, { status })
  },
  listRoles() {
    return api.get<Role[]>('/roles')
  },
}

// ── Document 문서 관리 ───────────────────────────────────────
export type DocumentType =
  | 'SOP' | 'WORK_INSTRUCTION' | 'QUALITY_PLAN'
  | 'SAFETY' | 'MAINTENANCE_MANUAL' | 'FORM' | 'OTHER'

export type DocumentStatus = 'DRAFT' | 'REVIEW' | 'APPROVED' | 'OBSOLETE'

export interface Document {
  id:           string
  docNumber:    string
  title:        string
  type:         DocumentType
  status:       DocumentStatus
  version:      string
  revision:     number
  description?: string
  fileName?:    string
  fileSize?:    number
  fileMimeType?:string
  fileUrl?:     string
  workCenterId?:string
  itemId?:      string
  machineId?:   string
  authorId?:    string
  approvedById?:string
  approvedAt?:  string
  effectiveAt?: string
  expiresAt?:   string
  createdAt:    string
  updatedAt:    string
}

export interface DocumentSummary {
  total:    number
  draft:    number
  review:   number
  approved: number
  obsolete: number
}

export interface CreateDocumentDto {
  title:        string
  type:         DocumentType
  status?:      DocumentStatus
  version?:     string
  description?: string
  workCenterId?:string
  itemId?:      string
  machineId?:   string
  authorId?:    string
  effectiveAt?: string
  expiresAt?:   string
}

export const documentApi = {
  summary() {
    return api.get<DocumentSummary>('/documents/summary')
  },
  list(params?: {
    type?: string; status?: string
    workCenterId?: string; itemId?: string
    q?: string; page?: number; limit?: number
  }) {
    return api.get<Document[]>('/documents', params as any)
  },
  get(id: string) {
    return api.get<Document>(`/documents/${id}`)
  },
  create(dto: CreateDocumentDto) {
    return api.post<Document>('/documents', dto)
  },
  update(id: string, dto: Partial<CreateDocumentDto>) {
    return api.patch<Document>(`/documents/${id}`, dto)
  },
  approve(id: string, approvedById: string) {
    return api.patch<Document>(`/documents/${id}/approve`, { approvedById })
  },
  obsolete(id: string) {
    return api.patch<Document>(`/documents/${id}/obsolete`, {})
  },
  /** 파일 업로드 — FormData 직접 사용 */
  uploadFile(id: string, file: File): Promise<Document> {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Document>()
    const form = new FormData()
    form.append('file', file)
    return request<Document>(`/documents/${id}/upload`, { method: 'POST', body: form })
  },
}

// ── KPI (Tact Time · 생산분석) ──────────────────────────────
export interface TactTimeRow {
  stepId:          string
  routingId:       string
  itemCode:        string
  itemName:        string
  sequence:        number
  operationCode:   string
  operationName:   string
  workCenterName:  string
  standardTimeMin: number
  actualAvgMin:    number | null
  sampleCount:     number
  achieveRatio:    number | null
  status:          'normal' | 'warning' | 'danger' | 'no_data'
}

export interface ProductionAnalysisRow {
  itemCode:    string
  itemName:    string
  unit:        string
  goodQty:     number
  defectQty:   number
  totalQty:    number
  defectRate:  number
  reportCount: number
}

export const kpiAnalysisApi = {
  getTactTime() {
    if (DESIGN_DEMO_MODE) {
      return Promise.resolve(MOCK_ROUTINGS.flatMap(routing => (routing.steps ?? []).map(step => ({
        stepId: step.id, routingId: routing.id, itemCode: routing.item.itemCode, itemName: routing.item.name,
        sequence: step.sequence, operationCode: step.operationCode, operationName: step.operationName,
        workCenterName: step.workCenter.name, standardTimeMin: Number(step.standardTimeMin),
        actualAvgMin: null, sampleCount: 0, achieveRatio: null, status: 'no_data' as const,
      }))))
    }
    return api.get<TactTimeRow[]>('/kpi/tact-time')
  },
  getProductionAnalysis(days = 30) {
    return api.get<ProductionAnalysisRow[]>('/kpi/production-analysis', { days })
  },
}

// ── Shipment 출하·물류 ──────────────────────────────────────
export type ShipmentStatus = 'PLANNED' | 'IN_PROGRESS' | 'PARTIAL' | 'COMPLETED' | 'CANCELLED'

export interface Shipment {
  id:          string
  shipmentId:  string
  shipDate:    string
  customer:    string
  orderId?:    string
  itemId:      string
  item:        { itemCode: string; name: string; unit: string }
  lotId?:      string
  plannedQty:  number
  shippedQty:  number
  progressRate?: number
  carrier?:    string
  palletId?:   string
  status:      ShipmentStatus
  delayReason?: string
  createdAt:   string
  updatedAt:   string
}

export interface ShipmentSummary {
  total:           number
  planned:         number
  inProgress:      number
  partial:         number
  completed:       number
  cancelled:       number
  businessDate: string
  todayCount: number
  todayPlanned: number
  todayShipped:    number
  todayByUnit: { unit: string; plannedQty: number; shippedQty: number; planAchieveRate: number }[]
  planAchieveRate: number
}

export interface ShipmentByItem {
  itemCode:    string
  itemName:    string
  unit: string
  plannedQty:  number
  shippedQty:  number
  achieveRate: number
  count:       number
  byCustomer:  Record<string, number>
}

export interface LogisticsMove {
  id:             string
  moveId:         string
  moveDate:       string
  sourceLocation: string
  targetLocation: string
  itemId:         string
  item:           { itemCode: string; name: string; unit: string }
  lotId?:         string
  qty:            number
  uom:            string
  moveType:       string
  sourceStatus?: string
  sourceMoveType?: string
  deviceId?:      string
  automationFlag: boolean
  status:         string
  requestedBy?:   string
  completedTime?: string
  createdAt:      string
}

export interface MoveSummary {
  total:          number
  completed:      number
  automation:     number
  completionRate: number
  autoRate:       number
}


export interface ShipmentHold {
  id:string; shipmentId:string; workOrderId:string; inspectionId:string; lotNo:string; status:'ACTIVE'|'RELEASED'
  reason:string; createdBySub:string; createdByName:string; createdByRole:string; createdAt:string
  releasedBySub?:string|null; releasedByName?:string|null; releasedByRole?:string|null
  releaseReason?:string|null; releasedAt?:string|null
}
export const shipmentHoldApi = {
  list(shipmentId:string) { return api.get<ShipmentHold[]>(`/shipments/${encodeURIComponent(shipmentId)}/holds`) },
  create(shipmentId:string,input:{workOrderId:string;inspectionId:string;reason:string}) {
    return api.post<ShipmentHold>(`/shipments/${encodeURIComponent(shipmentId)}/holds`,input)
  },
  release(shipmentId:string,holdId:string,reason:string) {
    return api.patch<ShipmentHold>(`/shipments/${encodeURIComponent(shipmentId)}/holds/${encodeURIComponent(holdId)}/release`,{reason})
  },
}

export const shipmentApi = {
  list(params?: {
    status?: ShipmentStatus; customer?: string
    q?: string; scope?: 'plan' | 'result' | 'pallet'
    dateFrom?: string; dateTo?: string
    page?: number; limit?: number
  }) {
    return api.get<PaginatedResponse<Shipment>>('/shipments', params as any)
  },
  summary() {
    return api.get<ShipmentSummary>('/shipments/summary')
  },
  byItem() {
    return api.get<ShipmentByItem[]>('/shipments/by-item')
  },
  listMoves(params?: {
    status?: string; moveType?: string
    q?: string; scope?: 'processing' | 'inout' | 'history'
    dateFrom?: string; dateTo?: string
    page?: number; limit?: number
  }) {
    if (DESIGN_DEMO_MODE) {
      const q = params?.q?.trim().toLowerCase()
      const rows = MOCK_LOGISTICS.filter(move =>
        (params?.scope !== 'processing' || ['PENDING','ASSIGNED','IN_TRANSIT','DELAYED'].includes(move.status)) &&
        (params?.scope !== 'inout' || ['INBOUND','OUTBOUND'].includes(move.moveType)) &&
        (!q || [move.moveId,move.item.itemCode,move.item.name,move.sourceLocation,move.targetLocation,move.lotId].some(v=>v?.toLowerCase().includes(q))) &&
        (!params?.status || move.status === params.status) &&
        (!params?.moveType || move.moveType === params.moveType) &&
        demoDateMatches(move.moveDate, params?.dateFrom, params?.dateTo)
      )
      return Promise.resolve(designPage(rows, params?.page, params?.limit))
    }
    return api.get<PaginatedResponse<LogisticsMove>>('/shipments/moves', params)
  },
  moveSummary() {
    if (DESIGN_DEMO_MODE) return Promise.resolve(MOCK_MOVE_SUMMARY)
    return api.get<MoveSummary>('/shipments/moves/summary')
  },
}

// ── BOM (제조설계) ──────────────────────────────────────────────
export interface BomItemRef {
  itemCode: string
  name:     string
  itemType: string
  unit:     string
}

export interface BomLine {
  id:              string
  bomId:           string
  sequence:        number
  componentItemId: string
  componentItem:   BomItemRef
  quantity:        number
  scrapRate:       number
  note?:           string
}

export interface Bom {
  id:           string
  parentItemId: string
  parentItem:   BomItemRef
  version:      string
  effectiveFrom: string
  effectiveTo?:  string
  isActive:      boolean
  note?:         string
  createdAt:     string
  updatedAt:     string
  lines?:        BomLine[]
  _count?:       { lines: number }
}

export interface BomSummary {
  total:      number
  active:     number
  inactive:   number
  totalLines: number
}

export const bomApi = {
  summary() {
    if (DESIGN_DEMO_MODE) {
      const active = MOCK_BOMS.filter(bom => bom.isActive).length
      return Promise.resolve({
        total: MOCK_BOMS.length, active, inactive: MOCK_BOMS.length - active,
        totalLines: MOCK_BOMS.reduce((total, bom) => total + (bom.lines?.length ?? 0), 0),
      })
    }
    return api.get<BomSummary>('/boms/summary')
  },
  list(params?: { q?: string; itemType?: string; activeOnly?: boolean; page?: number; limit?: number }) {
    if (DESIGN_DEMO_MODE) {
      const q = params?.q?.trim().toLowerCase()
      const type = params?.itemType
      const rows = MOCK_BOMS.filter(bom =>
        (!type || bom.parentItem.itemType === type) &&
        (!params?.activeOnly || bom.isActive) &&
        (!q || [bom.parentItem.itemCode, bom.parentItem.name].some(value => value.toLowerCase().includes(q)))
      )
      return Promise.resolve(designPage(rows, params?.page, params?.limit))
    }
    return api.get<PaginatedResponse<Bom>>('/boms', params)
  },
  get(id: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_BOMS.find(bom => bom.id === id), 'BOM')
    return api.get<Bom>(`/boms/${id}`)
  },
  getByItem(itemId: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_BOMS.find(bom => bom.parentItemId === itemId && bom.isActive), 'BOM')
    return api.get<Bom>(`/boms/by-item/${itemId}`)
  },
  create(dto: { parentItemId: string; version?: string; note?: string; lines?: BomLine[] }) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Bom>()
    return api.post<Bom>('/boms', dto)
  },
  updateLines(id: string, lines: Partial<BomLine>[]) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Bom>()
    return api.patch<Bom>(`/boms/${id}/lines`, { lines })
  },
  deactivate(id: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Bom>()
    return api.patch<Bom>(`/boms/${id}/deactivate`)
  },
}

// ── Routing (제조설계) ──────────────────────────────────────────
export interface RoutingStep {
  id:              string
  routingId:       string
  sequence:        number
  operationCode:   string
  operationName:   string
  workCenterId:    string
  workCenter:      { code: string; name: string }
  standardTimeMin: number
  setupTimeMin:    number
  isInspection:    boolean
  note?:           string
}

export interface Routing {
  id:        string
  itemId:    string
  item:      BomItemRef
  version:   string
  isActive:  boolean
  note?:     string
  createdAt: string
  updatedAt: string
  steps?:    RoutingStep[]
  _count?:   { steps: number }
}

export interface RoutingSummary {
  total:            number
  active:           number
  inactive:         number
  totalSteps:       number
  avgSteps:         number
  inspectionSteps:  number
}

export const routingApi = {
  summary() {
    if (DESIGN_DEMO_MODE) {
      const total = MOCK_ROUTINGS.length
      const active = MOCK_ROUTINGS.filter(routing => routing.isActive).length
      const steps = MOCK_ROUTINGS.flatMap(routing => routing.steps ?? [])
      return Promise.resolve({
        total, active, inactive: total - active, totalSteps: steps.length,
        avgSteps: total ? Math.round(steps.length / total * 10) / 10 : 0,
        inspectionSteps: steps.filter(step => step.isInspection).length,
      })
    }
    return api.get<RoutingSummary>('/routings/summary')
  },
  list(params?: { q?: string; itemType?: string; activeOnly?: boolean; page?: number; limit?: number }) {
    if (DESIGN_DEMO_MODE) {
      const q = params?.q?.trim().toLowerCase()
      const type = params?.itemType
      const rows = MOCK_ROUTINGS.filter(routing =>
        (!type || routing.item.itemType === type) &&
        (!params?.activeOnly || routing.isActive) &&
        (!q || [routing.item.itemCode, routing.item.name].some(value => value.toLowerCase().includes(q)))
      )
      return Promise.resolve(designPage(rows, params?.page, params?.limit))
    }
    return api.get<PaginatedResponse<Routing>>('/routings', params)
  },
  get(id: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_ROUTINGS.find(routing => routing.id === id), '공정 경로')
    return api.get<Routing>(`/routings/${id}`)
  },
  getByItem(itemId: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_ROUTINGS.find(routing => routing.itemId === itemId && routing.isActive), '공정 경로')
    return api.get<Routing>(`/routings/by-item/${itemId}`)
  },
  create(dto: { itemId: string; version?: string; note?: string; steps?: Partial<RoutingStep>[] }) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Routing>()
    return api.post<Routing>('/routings', dto)
  },
  updateSteps(id: string, steps: Partial<RoutingStep>[]) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Routing>()
    return api.patch<Routing>(`/routings/${id}/steps`, { steps })
  },
  deactivate(id: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<Routing>()
    return api.patch<Routing>(`/routings/${id}/deactivate`)
  },
}

// ── 재고/WIP (Phase A — 명세서 v2 BE-05) ────────────────────────
export type MovementType = 'RECEIPT' | 'ISSUE' | 'TRANSFER' | 'ADJUST'

export interface InventoryStock {
  id:           string
  itemId:       string
  itemCode:     string
  itemName:     string
  itemType:     string
  locationCode: string
  lotNo?:       string | null
  qtyOnHand:    number
  qtyAllocated: number
  qtyAvailable: number
  safetyStock?: number | null
  isShortage:   boolean
  unitCode:     string
  updatedAt:    string
}

export interface WipRow {
  id:          string
  processCode: string
  qtyWip:      number
  lineCode?:   string | null
  updatedAt:   string
  workOrderId: string
  woNumber:    string
  woStatus:    string
  itemCode:    string
  itemName:    string
}

export interface StockMovementRow {
  id:           string
  movementType: MovementType
  qty:          number
  referenceNo?: string | null
  note?:        string | null
  createdBy?:   string | null
  createdAt:    string
  stockId:      string
  locationCode: string
  lotNo?:       string | null
  itemCode:     string
  itemName:     string
}

export interface InventorySummary {
  totalStockItems: number
  shortageCount:   number
  totalQtyOnHand:  number
  totalWipQty:     number
  wipCount:        number
  todayMovements:  number
}

export interface CreateMovementDto {
  idempotencyKey?:      string
  itemId:              string
  locationCode:        string
  lotNo?:              string
  movementType:        MovementType
  qty:                 number
  targetLocationCode?: string
  referenceNo?:        string
  note?:               string
  createdBy?:          string
}

export const inventoryApi = {
  stocks(params?: { q?: string; itemId?: string; locationCode?: string; shortageOnly?: boolean }) {
    return api.get<InventoryStock[]>('/inventory/stocks', params as any)
  },
  stocksPage(params: { itemId: string; page: number; limit: number }) {
    return api.get<PaginatedResponse<InventoryStock>>('/inventory/stocks', params as any)
  },
  wip(workOrderId?: string) {
    return api.get<WipRow[]>('/inventory/wip', workOrderId ? { workOrderId } : undefined)
  },
  movements(params?: { stockId?: string; itemId?: string; limit?: number }) {
    return api.get<StockMovementRow[]>('/inventory/movements', params as any)
  },
  summary() {
    return api.get<InventorySummary>('/inventory/summary')
  },
  createMovement(dto: CreateMovementDto) {
    return api.post<InventoryStock>('/inventory/movements', dto)
  },
}

// ── 생산오더 / ERP 연계 (Phase B) ────────────────────────────────
export type ProductionOrderStatus =
  'RECEIVED' | 'PLANNED' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'

export interface PoWorkOrder {
  id:           string
  woNumber:     string
  status:       string
  plannedQty:   number
  completedQty: number
}

export interface ProductionOrder {
  id:           string
  erpOrderNo:   string
  itemId:       string
  itemCode:     string
  itemName:     string
  unit:         string
  planQty:      number
  completedQty: number
  allocatedQty: number
  remainingQty: number
  progressRate: number
  dueDate:      string
  isOverdue:    boolean
  priorityCode: string
  status:       ProductionOrderStatus
  lineCode?:    string | null
  customer?:    string | null
  sourceSystem?: string | null
  syncedAt:     string
  workOrders:   PoWorkOrder[]
}

export interface PoSummary {
  total:    number
  overdue:  number
  byStatus: { status: ProductionOrderStatus; count: number }[]
}

export interface ErpSyncResult {
  requestId: string
  received:  number
  created:   number
  updated:   number
  skipped:   { erpOrderNo?: string; itemCode?: string; reason: string }[]
}

export const productionOrderApi = {
  list(params?: { status?: string; q?: string; dueFrom?: string; dueTo?: string; page?: number; limit?: number }) {
    if (DESIGN_DEMO_MODE) {
      const q = params?.q?.trim().toLowerCase()
      const rows = MOCK_PRODUCTION_ORDERS.filter(order =>
        (!params?.status || order.status === params.status) &&
        (!q || [order.erpOrderNo, order.itemCode, order.itemName, order.customer]
          .some(value => value?.toLowerCase().includes(q))) &&
        demoDateMatches(order.dueDate, params?.dueFrom, params?.dueTo)
      )
      return Promise.resolve(designPage(rows, params?.page, params?.limit))
    }
    return api.get<PaginatedResponse<ProductionOrder>>('/production-orders', params)
  },
  get(id: string) {
    if (DESIGN_DEMO_MODE) return demoLookup(MOCK_PRODUCTION_ORDERS.find(order => order.id === id), '수주')
    return api.get<ProductionOrder>(`/production-orders/${id}`)
  },
  summary() {
    if (DESIGN_DEMO_MODE) return Promise.resolve(MOCK_PO_SUMMARY)
    return api.get<PoSummary>('/production-orders/summary')
  },
  changeStatus(id: string, status: ProductionOrderStatus, reason?: string) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<ProductionOrder>()
    return api.patch<ProductionOrder>(`/production-orders/${id}/status`, { status, reason })
  },
  createWorkOrder(id: string, dto?: { qty?: number; plannedStart?: string; plannedEnd?: string; priority?: number }) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<ProductionOrder>()
    return api.post<ProductionOrder>(`/production-orders/${id}/work-orders`, dto ?? {})
  },
}

export const integrationApi = {
  syncErpOrders(dto: {
    requestId: string
    orders: {
      erpOrderNo: string; productCode: string; planQty: number; dueDate: string
      priorityCode?: string; lineCode?: string; customer?: string
    }[]
  }) {
    if (DESIGN_DEMO_MODE) return demoReadOnly<ErpSyncResult>()
    return api.post<ErpSyncResult>('/integration/erp/orders/sync', dto)
  },
}

export type QualityImprovementCase = { id:string; caseCode:string; title:string; description:string|null; workCenterId:string; ownerId:string; ownerName:string; dueAt:string|null; sourceNcrId:string|null; evidenceDocumentId:string|null; status:string; revision:number; workCenter?:{code:string;name:string}; owner?:{username:string;name:string}; sourceNcr?:{ncrNumber:string;status:string}; evidenceDocument?:{docNumber:string;title:string;status:string} }
export type QualityImprovementActivity = { id:string; caseId:string; activityCode:string; title:string; description:string|null; ownerId:string; ownerName:string; dueAt:string|null; evidenceDocumentId:string|null; status:string; revision:number; owner?:{username:string;name:string} }
export type QualityImprovementMine = {cases:QualityImprovementCase[];activities:(QualityImprovementActivity&{improvementCase:{id:string;caseCode:string;title:string;status:string;ownerId:string}})[]}
export type QualityImprovementSummary = {asOf:string;scope:'INTERNAL_TRACKING_ONLY';cases:{total:number;byStatus:Record<string,number>;overdue:number};activities:{total:number;byStatus:Record<string,number>;overdue:number}}
export type LineAuditObservationDraft = {id:string;observationCode:string;workCenterId:string;question:string;observation:string;ownerId:string;ownerName:string;evidenceDocumentId:string|null;status:'DRAFT';revision:number;createdById:string;createdByName:string;updatedById:string;updatedByName:string;createdAt:string;updatedAt:string;workCenter?:{code:string;name:string};owner?:{username:string;name:string};evidenceDocument?:{docNumber:string;title:string;status:string}|null}
export const qualityImprovementApi = {
 list: () => api.get<QualityImprovementCase[]>('/quality-improvements'),
 mine: () => api.get<QualityImprovementMine>('/quality-improvements/mine'),
 summary: () => api.get<QualityImprovementSummary>('/quality-improvements/summary'),
 options: () => api.get<{workCenters:{id:string;code:string;name:string}[];users:{id:string;username:string;name:string}[];ncrs:{id:string;ncrNumber:string;status:string}[];documents:{id:string;docNumber:string;title:string;status:string}[]}>('/quality-improvements/options'),
 create: (body:unknown) => api.post<QualityImprovementCase>('/quality-improvements',body),
 update: (id:string,body:unknown) => api.patch<QualityImprovementCase>('/quality-improvements/'+id,body),
 activities: (id:string) => api.get<QualityImprovementActivity[]>('/quality-improvements/'+id+'/activities'),
 addActivity: (id:string,body:unknown) => api.post<QualityImprovementActivity>('/quality-improvements/'+id+'/activities',body),
 updateActivity: (id:string,body:unknown) => api.patch<QualityImprovementActivity>('/quality-improvements/activities/'+id,body),
 lineAuditObservations: (workCenterId?:string) => api.get<LineAuditObservationDraft[]>('/quality-improvements/line-audit-observations',workCenterId?{workCenterId}:undefined),
 createLineAuditObservation: (body:unknown) => api.post<LineAuditObservationDraft>('/quality-improvements/line-audit-observations',body),
 updateLineAuditObservation: (id:string,body:unknown) => api.patch<LineAuditObservationDraft>('/quality-improvements/line-audit-observations/'+id,body),
 lineAuditObservationHistory: (id:string) => api.get<Array<{action:string;revision:number;actorId:string;actorName:string;createdAt:string}>>('/quality-improvements/line-audit-observations/'+id+'/history'),
}

export type WorkCalendarRow={id:string;code:string;name:string;timeZone:string;validFrom:string|null;validTo:string|null;revision:number}
export type WorkCalendarDayRow={id:string;workDate:string;isWorkingDay:boolean;note:string|null;revision:number;intervals:{id:string;sequence:number;label:string|null;startMinute:number;endMinute:number;endsNextDay:boolean;revision:number}[]}
export type ResourceBaselineRow={id:string;code:string;name:string;resourceKind:string;workCenterId:string|null;machineId:string|null;operatorId:string|null;effectiveFrom:string|null;effectiveTo:string|null;revision:number;workCenter?:{code:string;name:string};machine?:{machineCode:string;name:string};operator?:{employeeNo:string;name:string}}
export const planningMasterApi={
 calendars:()=>api.get<WorkCalendarRow[]>('/planning-masters/calendars'),
 createCalendar:(body:unknown)=>api.post<WorkCalendarRow>('/planning-masters/calendars',body),
 days:(id:string)=>api.get<WorkCalendarDayRow[]>('/planning-masters/calendars/'+id+'/days'),
 addDay:(id:string,body:unknown)=>api.post<WorkCalendarDayRow>('/planning-masters/calendars/'+id+'/days',body),
 addInterval:(id:string,body:unknown)=>api.post<WorkCalendarDayRow>('/planning-masters/days/'+id+'/intervals',body),
 resources:()=>api.get<ResourceBaselineRow[]>('/planning-masters/resources'),
 resourceOptions:()=>api.get<{workCenters:{id:string;code:string;name:string}[];machines:{id:string;machineCode:string;name:string}[];operators:{id:string;employeeNo:string;name:string}[]}>('/planning-masters/resources/options'),
 createResource:(body:unknown)=>api.post<ResourceBaselineRow>('/planning-masters/resources',body),
}


export interface PlanExceptionRow { id:string; code:string; title:string; description?:string|null; causeEvidence:string; actionText?:string|null; ownerId:string; ownerName:string; dueAt?:string|null; status:string; revision:number; productionOrderId?:string|null; workOrderId?:string|null; alertId?:string|null; productionOrder?:{erpOrderNo:string;status:string}|null; workOrder?:{woNumber:string;status:string}|null; alert?:{alertType:string;severity:string;status:string;message:string}|null; _count?:{controlDrafts:number} }
export interface PlanControlDraftRow { id:string; draftCode:string; exceptionId:string; title:string; justification:string; proposedStart?:string|null; proposedEnd?:string|null; targetWorkOrderId?:string|null; calendarId?:string|null; resourceBaselineId?:string|null; status:string; revision:number; targetWorkOrder?:{woNumber:string;status:string}|null; calendar?:{code:string;name:string;timeZone:string}|null; resourceBaseline?:{code:string;name:string}|null }
export interface ResourceOperationDraftRow extends PlanControlDraftRow { exception:{id:string;code:string;title:string;status:string;causeEvidence:string;ownerName:string}; resourceBaseline?:{id:string;code:string;name:string;resourceKind:string;effectiveFrom:string|null;effectiveTo:string|null;isActive:boolean;workCenter?:{code:string;name:string}|null;machine?:{machineCode:string;name:string}|null;operator?:{employeeNo:string;name:string}|null}|null; calendar?:{id:string;code:string;name:string;timeZone:string;validFrom:string|null;validTo:string|null;isActive:boolean}|null; targetWorkOrder?:{id:string;woNumber:string;status:string;plannedStart:string;plannedEnd:string;item:{itemCode:string;name:string;unit:string}}|null }
export interface PlanExceptionOptions { users:{id:string;username:string;name:string}[]; productionOrders:{id:string;erpOrderNo:string;status:string;planQty:string;dueDate:string}[]; workOrders:{id:string;woNumber:string;status:string;productionOrderId?:string|null}[]; alerts:{id:string;alertType:string;severity:string;status:string;message:string}[]; calendars:{id:string;code:string;name:string;timeZone:string}[]; resources:{id:string;code:string;name:string;resourceKind:string}[] }
export const planExceptionApi = {
 options:()=>api.get<PlanExceptionOptions>('/plan-exceptions/options'),
 list:(status?:string)=>api.get<PlanExceptionRow[]>('/plan-exceptions',{status}),
 create:(body:unknown)=>api.post<PlanExceptionRow>('/plan-exceptions',body),
 update:(id:string,body:unknown)=>api.patch<PlanExceptionRow>('/plan-exceptions/'+id,body),
 drafts:(id:string)=>api.get<PlanControlDraftRow[]>('/plan-exceptions/'+id+'/drafts'),
 resourceOperations:(params?:{page?:number;limit?:number;resourceBaselineId?:string;calendarId?:string})=>api.get<{data:ResourceOperationDraftRow[];total:number;page:number;limit:number;scope:'RESOURCE_AND_SCHEDULE_DRAFT_REFERENCES_ONLY'}>('/plan-exceptions/resource-operations',params),
 addDraft:(id:string,body:unknown)=>api.post<PlanControlDraftRow>('/plan-exceptions/'+id+'/drafts',body),
 history:(kind:string,id:string)=>api.get<unknown[]>('/plan-exceptions/'+kind+'/'+id+'/history'),
}


export interface ForecastDraftModel {id:string;code:string;name:string;description?:string|null;status:string;revision:number;_count?:{snapshots:number}}
export interface ForecastDraftOptionsItem {id:string;itemCode:string;name:string;unit:string}
export type ForecastDraftOptions=ForecastDraftOptionsItem[]
export interface ForecastDraftSnapshot {id:string;code:string;modelId:string;itemId:string;targetYear:number;targetWeek:number;quantity:string;unit:string;asOfAt:string;sourceNote:string;status:string;revision:number;item:{itemCode:string;name:string;unit:string}}
export const forecastDraftApi={
 options:()=>api.get<ForecastDraftOptions>('/forecast-model-drafts/options'),
 list:()=>api.get<ForecastDraftModel[]>('/forecast-model-drafts'),
 create:(body:unknown)=>api.post<ForecastDraftModel>('/forecast-model-drafts',body),
 snapshots:(modelId:string)=>api.get<ForecastDraftSnapshot[]>('/forecast-model-drafts/'+modelId+'/snapshots'),
 addSnapshot:(modelId:string,body:unknown)=>api.post<ForecastDraftSnapshot>('/forecast-model-drafts/'+modelId+'/snapshots',body),
 withdraw:(id:string,revision:number)=>api.post<ForecastDraftSnapshot>('/forecast-model-drafts/snapshots/'+id+'/withdraw',{revision}),
}

// ── 플레이북 진도 (로그인 계정에 저장) ───────────────────────
export const playbookApi = {
  load: () => request<{ progress: Record<string, number[]> }>('/me/playbook-progress').then(r => r.progress),
  save: (cases: Record<string, number[]>) => request('/me/playbook-progress', { method: 'PATCH', body: JSON.stringify({ cases }) }),
}
