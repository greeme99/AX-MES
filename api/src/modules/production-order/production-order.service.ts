// 생산오더 서비스 — ERP 오더 ↔ WO 1:N, 상태머신, 오더 기반 WO 생성 (명세서 v2 BE-02)
import { Injectable, BadRequestException, NotFoundException, ConflictException, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { Prisma } from '@prisma/client'
import { serializable } from '../../common/db/serializable'
import { WorkOrderService } from '../work-order/work-order.service'
import { ChangePoStatusDto, CreateWoFromPoDto, PoStatus, PO_STATUSES } from './dto/production-order.dto'

// 상태머신: RECEIVED → PLANNED → RELEASED → IN_PROGRESS → COMPLETED
// CANCELLED은 IN_PROGRESS 이전 상태에서만 허용
const PO_TRANSITIONS: Record<PoStatus, PoStatus[]> = {
  RECEIVED:    ['PLANNED', 'CANCELLED'],
  PLANNED:     ['RELEASED', 'CANCELLED'],
  RELEASED:    ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED:   [],
  CANCELLED:   [],
}

const PO_INCLUDE = {
  item: { select: { id: true, itemCode: true, name: true, unit: true } },
  workOrders: {
    select: { id: true, woNumber: true, status: true, plannedQty: true, completedQty: true },
    orderBy: { createdAt: 'asc' as const },
  },
} as const


function dueDay(value: string): Date {
  const d = new Date(value + 'T00:00:00.000Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('납기일은 유효한 YYYY-MM-DD 형식이어야 합니다.')
  }
  return d
}
function nextDay(d: Date) { return new Date(d.getTime() + 86400000) }
function todayDueDay() {
  const d = new Date()
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}

@Injectable()
export class ProductionOrderService {
  private readonly logger = new Logger(ProductionOrderService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly workOrderService: WorkOrderService,
  ) {}

  // ── 목록 (WO 진척 포함) ────────────────────────────────────
  async findAll(opts?: { status?: string; q?: string; dueFrom?: string; dueTo?: string; page?: number; limit?: number }) {
    const page = opts?.page ?? 1
    const limit = opts?.limit ?? 50
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('page는 양의 정수, limit은 1~100이어야 합니다.')
    }
    if (opts?.status && !PO_STATUSES.includes(opts.status as PoStatus)) throw new BadRequestException('잘못된 생산오더 상태입니다.')
    const from = opts?.dueFrom ? dueDay(opts.dueFrom) : undefined
    const to = opts?.dueTo ? dueDay(opts.dueTo) : undefined
    if (from && to && from > to) throw new BadRequestException('납기 시작일은 종료일 이하여야 합니다.')
    const where = {
      status: (opts?.status as PoStatus) || undefined,
      dueDate: opts?.dueFrom || opts?.dueTo
        ? {
            ...(from ? { gte: from } : {}),
            ...(to ? { lt: nextDay(to) } : {}),
          }
        : undefined,
      ...(opts?.q
        ? {
            OR: [
              { erpOrderNo: { contains: opts.q, mode: 'insensitive' as const } },
              { customer: { contains: opts.q, mode: 'insensitive' as const } },
              { item: { itemCode: { contains: opts.q, mode: 'insensitive' as const } } },
              { item: { name: { contains: opts.q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    }
    const [rows, total] = await Promise.all([
      this.prisma.productionOrder.findMany({
        where,
        include: PO_INCLUDE,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.productionOrder.count({ where }),
    ])
    return { data: rows.map((r) => this._format(r)), total, page, limit }
  }

  // ── 단건 ─────────────────────────────────────────────────
  async findOne(id: string) {
    const po = await this.prisma.productionOrder.findUnique({ where: { id }, include: PO_INCLUDE })
    if (!po) throw new NotFoundException(`ProductionOrder ${id} not found`)
    return this._format(po)
  }

  // ── KPI 요약 ─────────────────────────────────────────────
  async getSummary() {
    const [byStatus, overdue, total] = await Promise.all([
      this.prisma.productionOrder.groupBy({ by: ['status'], _count: true }),
      this.prisma.productionOrder.count({
        where: { dueDate: { lt: todayDueDay() }, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      }),
      this.prisma.productionOrder.count(),
    ])
    return {
      total,
      overdue,
      byStatus: byStatus.map((b) => ({ status: b.status, count: b._count })),
    }
  }

  // ── 상태 변경 (상태머신) ───────────────────────────────────
  async changeStatus(id: string, dto: ChangePoStatusDto) {
    const result = await serializable(this.prisma, async tx => {
      const po = await tx.productionOrder.findUnique({ where: { id }, include: PO_INCLUDE })
      if (!po) throw new NotFoundException(`ProductionOrder ${id} not found`)
      const allowed = PO_TRANSITIONS[po.status as PoStatus] ?? []
      if (!allowed.includes(dto.status)) {
        throw new BadRequestException(`상태 전이 불가: ${po.status} → ${dto.status} (허용: ${allowed.join(', ') || '없음'})`)
      }
      const linked = po.workOrders.filter(w => w.status !== 'CANCELLED')
      if (dto.status === 'CANCELLED' && linked.length) {
        throw new BadRequestException('연결된 작업지시가 남아 있어 취소할 수 없습니다.')
      }
      if (dto.status === 'COMPLETED' && (!linked.length || linked.some(w => w.status !== 'COMPLETED') ||
          linked.reduce((sum, w) => sum.plus(w.plannedQty), new Prisma.Decimal(0)).lt(po.planQty))) {
        throw new BadRequestException('계획수량을 모두 배분하고 연결 작업지시를 완료한 후 완료 처리하세요.')
      }
      const changed = await tx.productionOrder.updateMany({
        where: { id, status: po.status }, data: { status: dto.status },
      })
      if (changed.count !== 1) throw new ConflictException('생산오더 상태가 변경되었습니다. 다시 조회하세요.')
      return { previous: po.status, order: this._format(await tx.productionOrder.findUniqueOrThrow({ where: { id }, include: PO_INCLUDE })) }
    })
    this.logger.log(`PO ${result.order.erpOrderNo}: ${result.previous} → ${dto.status}${dto.reason ? ` (${dto.reason})` : ''}`)
    return result.order
  }

  // ── 오더에서 WO 생성·연결 ──────────────────────────────────
  async createWorkOrder(id: string, dto: CreateWoFromPoDto) {
    return serializable(this.prisma, async tx => {
      const po = await tx.productionOrder.findUnique({
        where: { id },
        include: { workOrders: { select: { plannedQty: true, status: true } } },
      })
      if (!po) throw new NotFoundException(`ProductionOrder ${id} not found`)
      if (po.status === 'CANCELLED' || po.status === 'COMPLETED') {
        throw new BadRequestException(`${po.status} 상태의 오더에는 WO를 생성할 수 없습니다.`)
      }
      const allocated = po.workOrders
        .filter(w => w.status !== 'CANCELLED')
        .reduce((sum, w) => sum.plus(w.plannedQty), new Prisma.Decimal(0))
      const remaining = po.planQty.minus(allocated)
      const qty = dto.qty == null ? remaining : new Prisma.Decimal(dto.qty)
      if (!qty.isFinite() || qty.lte(0) || qty.gt(remaining) || qty.decimalPlaces() > 3) {
        throw new BadRequestException(`지시 수량은 양수이며 잔량 ${remaining.toString()} 이하여야 합니다(최대 소수 3자리).`)
      }
      const start = dto.plannedStart ? new Date(dto.plannedStart) : new Date()
      const defaultEnd = po.dueDate.getUTCHours() === 0 && po.dueDate.getUTCMinutes() === 0 && po.dueDate.getUTCSeconds() === 0
        ? new Date(po.dueDate.getUTCFullYear(), po.dueDate.getUTCMonth(), po.dueDate.getUTCDate(), 23, 59, 59, 999) : po.dueDate
      const end = dto.plannedEnd ? new Date(dto.plannedEnd) : defaultEnd
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
        throw new BadRequestException('계획 종료일시는 시작일시 이후여야 합니다. 납기 지연 오더는 계획일시를 지정하세요.')
      }
      await this.workOrderService.createInTransaction(tx, {
        itemId: po.itemId, plannedQty: qty.toNumber(),
        plannedStart: start.toISOString(),
        plannedEnd: end.toISOString(),
        priority: dto.priority ?? (po.priorityCode === 'HIGH' ? 2 : po.priorityCode === 'LOW' ? 7 : 5),
        note: `ERP ${po.erpOrderNo}에서 생성`,
      }, po.id)
      if (po.status === 'RELEASED') {
        await tx.productionOrder.update({ where: { id }, data: { status: 'IN_PROGRESS' } })
      }
      return this._format(await tx.productionOrder.findUniqueOrThrow({ where: { id }, include: PO_INCLUDE }))
    }, true)
  }

  // ── 응답 포맷 (WO 진척 계산) ───────────────────────────────
  private _format(po: {
    id: string; erpOrderNo: string; planQty: unknown; dueDate: Date; priorityCode: string
    status: string; lineCode: string | null; customer: string | null; sourceSystem: string | null
    syncedAt: Date; createdAt: Date; updatedAt: Date
    item: { id: string; itemCode: string; name: string; unit: string }
    workOrders: { id: string; woNumber: string; status: string; plannedQty: unknown; completedQty: unknown }[]
  }) {
    const planQty = Number(po.planQty)
    const active = po.workOrders.filter(w => w.status !== 'CANCELLED')
    const allocated = active.reduce((sum, w) => sum.plus(String(w.plannedQty)), new Prisma.Decimal(0))
    const completedQty = active.reduce((sum, w) => sum.plus(String(w.completedQty)), new Prisma.Decimal(0)).toNumber()
    return {
      id: po.id,
      erpOrderNo: po.erpOrderNo,
      itemId: po.item.id,
      itemCode: po.item.itemCode,
      itemName: po.item.name,
      unit: po.item.unit,
      planQty,
      completedQty,
      allocatedQty: allocated.toNumber(),
      remainingQty: Prisma.Decimal.max(0, new Prisma.Decimal(String(po.planQty)).minus(allocated)).toNumber(),
      progressRate: planQty > 0 ? Math.round((completedQty / planQty) * 1000) / 10 : 0,
      dueDate: po.dueDate,
      isOverdue: po.dueDate < todayDueDay() && !['COMPLETED', 'CANCELLED'].includes(po.status),
      priorityCode: po.priorityCode,
      status: po.status,
      lineCode: po.lineCode,
      customer: po.customer,
      sourceSystem: po.sourceSystem,
      syncedAt: po.syncedAt,
      workOrders: po.workOrders.map((w) => ({
        id: w.id, woNumber: w.woNumber, status: w.status,
        plannedQty: Number(w.plannedQty), completedQty: Number(w.completedQty),
      })),
    }
  }
}
