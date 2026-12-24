import { Injectable, BadRequestException } from '@nestjs/common'
import { Prisma, ShipmentStatus } from '@prisma/client'
import { PrismaService } from '@/prisma/prisma.service'

const MOVE_STATUS: Record<string, string[]> = {
  PENDING: ['PENDING', 'Requested', 'Planned'],
  ASSIGNED: ['Assigned'],
  IN_TRANSIT: ['IN_TRANSIT', 'InTransit', 'In Transit'],
  DELAYED: ['Delayed'],
  COMPLETED: ['Completed'],
  CANCELLED: ['Cancelled', 'Canceled'],
}
const MOVE_TYPE: Record<string, string[]> = {
  INBOUND: ['INBOUND', '완제품입고'],
  OUTBOUND: ['OUTBOUND', '자재불출'],
  INTERNAL: ['INTERNAL'],
  WIP_TRANSFER: ['WIP_TRANSFER', 'WIP이동'],
  PICKING: ['PICKING', '출하피킹'],
}
const PROCESSING = ['PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELAYED']
const INOUT = ['INBOUND', 'OUTBOUND']

function canonical(value: string, map: Record<string, string[]>): string {
  const lower = value.toLowerCase()
  return Object.keys(map).find(key => key.toLowerCase() === lower ||
    map[key].some(alias => alias.toLowerCase() === lower)) ?? value
}
function aliases(value: string, map: Record<string, string[]>): string[] {
  const key = canonical(value, map)
  return Object.prototype.hasOwnProperty.call(map, key) ? [key, ...map[key]] : [value]
}
function filtersFor(keys: string[], map: Record<string, string[]>) {
  return { in: keys.flatMap(key => aliases(key, map)), mode: 'insensitive' as const }
}
function pagination(rawPage?: string, rawLimit?: string) {
  const integer = (raw: string | undefined, fallback: number) => {
    if (raw === undefined) return fallback
    if (typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 1) {
      throw new BadRequestException('페이지와 조회 건수는 양의 정수여야 합니다.')
    }
    return Number(raw)
  }
  const page = integer(rawPage, 1), limit = integer(rawLimit, 50)
  if (limit > 100 || (page - 1) * limit > 2147483647) throw new BadRequestException('조회 범위를 확인하세요(페이지당 최대 100건).')
  return { page, limit, skip: (page - 1) * limit }
}
function localDate(value: string): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('날짜는 YYYY-MM-DD 형식이어야 합니다.')
  const [y,m,d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) throw new BadRequestException('유효한 날짜를 입력하세요.')
  return date
}
function dateRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  if (from === undefined && to === undefined) return undefined
  const gte = from === undefined ? undefined : localDate(from)
  const lt = to === undefined ? undefined : localDate(to)
  if (gte && lt && gte > lt) throw new BadRequestException('시작일은 종료일 이전이어야 합니다.')
  if (lt) lt.setDate(lt.getDate() + 1)
  return { ...(gte && { gte }), ...(lt && { lt }) }
}
function contains(value: string) {
  return { contains: value, mode: 'insensitive' as const }
}
function rate(shipped: Prisma.Decimal, planned: Prisma.Decimal) {
  return planned.gt(0) ? shipped.div(planned).times(100).toDecimalPlaces(1).toNumber() : 0
}
function accum() {
  return { planned: new Prisma.Decimal(0), shipped: new Prisma.Decimal(0) }
}
interface ListParams {
  status?: string; dateFrom?: string; dateTo?: string; page?: string; limit?: string; q?: string; scope?: string
}
@Injectable()
export class ShipmentService {
  constructor(private readonly prisma: PrismaService) {}

  async listShipments(params: ListParams & { customer?: string }) {
    const { status, customer, dateFrom, dateTo, q, scope } = params
    const { page, limit, skip } = pagination(params.page, params.limit)
    if (status && !Object.values(ShipmentStatus).includes(status as ShipmentStatus)) throw new BadRequestException('유효하지 않은 출하 상태입니다.')
    if (scope && !['plan', 'result', 'pallet'].includes(scope)) throw new BadRequestException('유효하지 않은 출하 조회 범위입니다.')
    const and: Prisma.ShipmentWhereInput[] = []
    if (status) and.push({ status: status as ShipmentStatus })
    if (scope === 'plan') and.push({ status: { in: ['PLANNED','IN_PROGRESS','PARTIAL'] } })
    if (scope === 'result') and.push({ status: { in: ['PARTIAL','COMPLETED'] } })
    if (scope === 'pallet') and.push({ palletId: { not: null } }, { palletId: { not: '' } })
    if (q) and.push({ OR: [
      { shipmentId: contains(q) }, { customer: contains(q) }, { palletId: contains(q) }, { lotId: contains(q) },
      { item: { OR: [{ itemCode: contains(q) }, { name: contains(q) }] } },
    ] })
    const where: Prisma.ShipmentWhereInput = { ...(and.length && { AND: and }), ...(customer && { customer: contains(customer) }), shipDate: dateRange(dateFrom,dateTo) }
    const [data, total] = await Promise.all([
      this.prisma.shipment.findMany({ where, include: { item: { select: { itemCode: true, name: true, unit: true } } }, orderBy: [{ shipDate: 'desc' }, { shipmentId: 'asc' }], skip, take: limit }),
      this.prisma.shipment.count({ where }),
    ])
    return { data: data.map(r => ({ ...r, plannedQty: Number(r.plannedQty), shippedQty: Number(r.shippedQty), progressRate: r.progressRate === null ? null : Number(r.progressRate) })), total, page, limit }
  }

  async getTodaySummary() {
    const todayStart = new Date(); todayStart.setHours(0,0,0,0)
    const tomorrow = new Date(todayStart); tomorrow.setDate(tomorrow.getDate()+1)
    const businessDate = [todayStart.getFullYear(), String(todayStart.getMonth()+1).padStart(2,'0'), String(todayStart.getDate()).padStart(2,'0')].join('-')
    const [all, todayRows] = await Promise.all([
      this.prisma.shipment.groupBy({ by: ['status'], _count: { id: true } }),
      this.prisma.shipment.findMany({ where: { shipDate: { gte: todayStart, lt: tomorrow } }, select: { plannedQty: true, shippedQty: true, item: { select: { unit: true } } } }),
    ])
    const countMap = Object.fromEntries(all.map(g => [g.status, g._count.id]))
    const totals = accum()
    const byUnit = new Map<string, ReturnType<typeof accum>>()
    for (const row of todayRows) {
      totals.planned = totals.planned.plus(row.plannedQty); totals.shipped = totals.shipped.plus(row.shippedQty)
      const group = byUnit.get(row.item.unit) ?? accum()
      group.planned = group.planned.plus(row.plannedQty); group.shipped = group.shipped.plus(row.shippedQty)
      byUnit.set(row.item.unit, group)
    }
    return {
      total: Object.values(countMap).reduce((sum,n) => sum+n,0),
      planned: countMap.PLANNED ?? 0, inProgress: countMap.IN_PROGRESS ?? 0,
      partial: countMap.PARTIAL ?? 0, completed: countMap.COMPLETED ?? 0, cancelled: countMap.CANCELLED ?? 0,
      businessDate, todayCount: todayRows.length, todayPlanned: totals.planned.toNumber(), todayShipped: totals.shipped.toNumber(),
      // Retained legacy overall ratio. Do not present unlike units as a meaningful combined KPI.
      planAchieveRate: rate(totals.shipped,totals.planned),
      todayByUnit: Array.from(byUnit, ([unit,g]) => ({ unit, plannedQty:g.planned.toNumber(), shippedQty:g.shipped.toNumber(), planAchieveRate:rate(g.shipped,g.planned) })),
    }
  }

  async getShipmentByItem() {
    const rows = await this.prisma.shipment.findMany({ include: { item: { select: { itemCode: true, name: true, unit: true } } } })
    const map = new Map<string, { itemCode: string; itemName: string; unit: string; planned: Prisma.Decimal; shipped: Prisma.Decimal; count: number; byCustomer: Map<string, Prisma.Decimal> }>()
    for (const r of rows) {
      const key = r.item.itemCode
      if (!map.has(key)) map.set(key, { itemCode: key, itemName: r.item.name, unit:r.item.unit, ...accum(), count:0, byCustomer: new Map() })
      const a = map.get(key)!
      a.planned = a.planned.plus(r.plannedQty); a.shipped = a.shipped.plus(r.shippedQty); a.count++
      a.byCustomer.set(r.customer, (a.byCustomer.get(r.customer) ?? new Prisma.Decimal(0)).plus(r.shippedQty))
    }
    return Array.from(map.values(), a => ({
      itemCode:a.itemCode, itemName:a.itemName, unit:a.unit, plannedQty:a.planned.toNumber(), shippedQty:a.shipped.toNumber(),
      count:a.count, achieveRate:rate(a.shipped,a.planned),
      byCustomer:Object.fromEntries(Array.from(a.byCustomer, ([name,qty]) => [name,qty.toNumber()])),
    })).sort((a,b) => b.shippedQty-a.shippedQty)
  }

  async listMoves(params: ListParams & { moveType?: string }) {
    const { status, moveType, dateFrom, dateTo, q, scope } = params
    const { page, limit, skip } = pagination(params.page,params.limit)
    if (scope && !['processing','inout','history'].includes(scope)) throw new BadRequestException('유효하지 않은 이동지시 조회 범위입니다.')
    const and: Prisma.LogisticsMoveWhereInput[] = []
    if (status) and.push({ status: filtersFor([status],MOVE_STATUS) })
    if (moveType) and.push({ moveType: Object.prototype.hasOwnProperty.call(MOVE_TYPE,canonical(moveType,MOVE_TYPE)) ? filtersFor([moveType],MOVE_TYPE) : contains(moveType) })
    if (scope === 'processing') and.push({ status: filtersFor(PROCESSING,MOVE_STATUS) })
    if (scope === 'inout') and.push({ moveType: filtersFor(INOUT,MOVE_TYPE) })
    if (q) and.push({ OR:[{ moveId:contains(q) }, { sourceLocation:contains(q) }, { targetLocation:contains(q) }, { lotId:contains(q) }, { item:{ OR:[{ itemCode:contains(q) },{ name:contains(q) }] } }] })
    const where: Prisma.LogisticsMoveWhereInput = { ...(and.length && { AND: and }), moveDate:dateRange(dateFrom,dateTo) }
    const [data,total] = await Promise.all([
      this.prisma.logisticsMove.findMany({where,include:{item:{select:{itemCode:true,name:true,unit:true}}},orderBy:[{moveDate:'desc'},{moveId:'asc'}],skip,take:limit}),
      this.prisma.logisticsMove.count({where}),
    ])
    return { data:data.map(r => ({ ...r, qty:Number(r.qty), sourceStatus:r.status, sourceMoveType:r.moveType, status:canonical(r.status,MOVE_STATUS), moveType:canonical(r.moveType,MOVE_TYPE) })), total,page,limit }
  }

  async getMoveSummary() {
    const [total,completed,automation] = await Promise.all([
      this.prisma.logisticsMove.count(),
      this.prisma.logisticsMove.count({where:{status:filtersFor(['COMPLETED'],MOVE_STATUS)}}),
      this.prisma.logisticsMove.count({where:{automationFlag:true}}),
    ])
    return { total,completed,automation,completionRate:total?Math.round(completed/total*1000)/10:0,autoRate:total?Math.round(automation/total*1000)/10:0 }
  }
}
