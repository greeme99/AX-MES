import { Injectable } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'

// ShipmentStatus enum 미러 (prisma generate 전 빌드를 위해 로컬 정의)
type ShipmentStatus = 'PLANNED' | 'IN_PROGRESS' | 'PARTIAL' | 'COMPLETED' | 'CANCELLED'

export interface ShipmentSummary {
  total:       number
  planned:     number
  inProgress:  number
  partial:     number
  completed:   number
  cancelled:   number
  todayShipped: number
  planAchieveRate: number   // 오늘 기준 계획 달성률 %
}

@Injectable()
export class ShipmentService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 출하 목록 ────────────────────────────────────────────────
  async listShipments(params: {
    status?:   ShipmentStatus
    customer?: string
    dateFrom?: string
    dateTo?:   string
    page?:     number
    limit?:    number
  }) {
    const { status, customer, dateFrom, dateTo, page = 1, limit = 50 } = params

    const where: any = {}
    if (status)   where.status   = status
    if (customer) where.customer = { contains: customer, mode: 'insensitive' }
    if (dateFrom || dateTo) {
      where.shipDate = {}
      if (dateFrom) where.shipDate.gte = new Date(dateFrom)
      if (dateTo)   where.shipDate.lte = new Date(dateTo + 'T23:59:59')
    }

    const [data, total] = await Promise.all([
      this.prisma.shipment.findMany({
        where,
        include: { item: { select: { itemCode: true, name: true, unit: true } } },
        orderBy: { shipDate: 'desc' },
        skip:  (page - 1) * limit,
        take:  limit,
      }),
      this.prisma.shipment.count({ where }),
    ])

    return { data, total, page, limit }
  }

  // ── 오늘 출하 현황 (당일출하 모수) ──────────────────────────
  async getTodaySummary(): Promise<ShipmentSummary> {
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0)
    const todayEnd   = new Date(); todayEnd.setHours(23, 59, 59, 999)

    const [all, todayRows] = await Promise.all([
      this.prisma.shipment.groupBy({ by: ['status'], _count: { id: true } }),
      this.prisma.shipment.findMany({
        where: { shipDate: { gte: todayStart, lte: todayEnd } },
        select: { status: true, plannedQty: true, shippedQty: true },
      }),
    ])

    const countMap = Object.fromEntries(
      (all as Array<{ status: string; _count: { id: number } }>).map(g => [g.status, g._count.id])
    )
    const total = Object.values(countMap).reduce((s: number, v: number) => s + v, 0)

    const todayPlanned = (todayRows as Array<{ plannedQty: unknown; shippedQty: unknown }>)
      .reduce((s: number, r) => s + Number(r.plannedQty), 0)
    const todayShipped = (todayRows as Array<{ plannedQty: unknown; shippedQty: unknown }>)
      .reduce((s: number, r) => s + Number(r.shippedQty), 0)
    const planAchieveRate = todayPlanned > 0
      ? Math.round((todayShipped / todayPlanned) * 1000) / 10
      : 0

    return {
      total,
      planned:    countMap['PLANNED']    ?? 0,
      inProgress: countMap['IN_PROGRESS'] ?? 0,
      partial:    countMap['PARTIAL']    ?? 0,
      completed:  countMap['COMPLETED']  ?? 0,
      cancelled:  countMap['CANCELLED']  ?? 0,
      todayShipped: Math.round(todayShipped),
      planAchieveRate,
    }
  }

  // ── 모델별 출하 실적 집계 ────────────────────────────────────
  async getShipmentByItem() {
    const rows = await this.prisma.shipment.findMany({
      include: { item: { select: { itemCode: true, name: true } } },
      orderBy: { shipDate: 'desc' },
    })

    const map = new Map<string, {
      itemCode: string; itemName: string
      plannedQty: number; shippedQty: number; count: number
      byCustomer: Record<string, number>
    }>()

    for (const r of rows) {
      const key = r.item.itemCode
      if (!map.has(key)) map.set(key, {
        itemCode: r.item.itemCode, itemName: r.item.name,
        plannedQty: 0, shippedQty: 0, count: 0, byCustomer: {},
      })
      const agg = map.get(key)!
      agg.plannedQty += Number(r.plannedQty)
      agg.shippedQty += Number(r.shippedQty)
      agg.count++
      agg.byCustomer[r.customer] = (agg.byCustomer[r.customer] ?? 0) + Number(r.shippedQty)
    }

    return Array.from(map.values())
      .map(a => ({
        ...a,
        achieveRate: a.plannedQty > 0
          ? Math.round((a.shippedQty / a.plannedQty) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.shippedQty - a.shippedQty)
  }

  // ── 이동지시 목록 ────────────────────────────────────────────
  async listMoves(params: {
    status?:   string
    moveType?: string
    dateFrom?: string
    dateTo?:   string
    page?:     number
    limit?:    number
  }) {
    const { status, moveType, dateFrom, dateTo, page = 1, limit = 50 } = params

    const where: any = {}
    if (status)   where.status   = status
    if (moveType) where.moveType = { contains: moveType, mode: 'insensitive' }
    if (dateFrom || dateTo) {
      where.moveDate = {}
      if (dateFrom) where.moveDate.gte = new Date(dateFrom)
      if (dateTo)   where.moveDate.lte = new Date(dateTo + 'T23:59:59')
    }

    const [data, total] = await Promise.all([
      this.prisma.logisticsMove.findMany({
        where,
        include: { item: { select: { itemCode: true, name: true, unit: true } } },
        orderBy: { moveDate: 'desc' },
        skip:  (page - 1) * limit,
        take:  limit,
      }),
      this.prisma.logisticsMove.count({ where }),
    ])

    return { data, total, page, limit }
  }

  // ── 이동지시 현황 요약 ───────────────────────────────────────
  async getMoveSummary() {
    const [total, completed, automation] = await Promise.all([
      this.prisma.logisticsMove.count(),
      this.prisma.logisticsMove.count({ where: { status: 'Completed' } }),
      this.prisma.logisticsMove.count({ where: { automationFlag: true } }),
    ])
    const completionRate = total > 0 ? Math.round((completed / total) * 1000) / 10 : 0
    const autoRate       = total > 0 ? Math.round((automation / total) * 1000) / 10 : 0

    return { total, completed, automation, completionRate, autoRate }
  }
}
