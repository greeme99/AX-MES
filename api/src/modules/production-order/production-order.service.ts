// 생산오더 서비스 — ERP 오더 ↔ WO 1:N, 상태머신, 오더 기반 WO 생성 (명세서 v2 BE-02)
import { Injectable, BadRequestException, NotFoundException, ConflictException, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { Prisma } from '@prisma/client'
import { serializable } from '../../common/db/serializable'
import { WorkOrderService } from '../work-order/work-order.service'
import { ChangePoStatusDto, CreateWoFromPoDto, PoStatus } from './dto/production-order.dto'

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
    const where = {
      status: (opts?.status as PoStatus) || undefined,
      dueDate: opts?.dueFrom || opts?.dueTo
        ? {
            ...(opts?.dueFrom ? { gte: new Date(opts.dueFrom) } : {}),
            ...(opts?.dueTo ? { lte: new Date(opts.dueTo) } : {}),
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
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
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
        where: { dueDate: { lt: new Date() }, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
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
    const po = await this.prisma.productionOrder.findUnique({ where: { id } })
    if (!po) throw new NotFoundException(`ProductionOrder ${id} not found`)

    const allowed = PO_TRANSITIONS[po.status as PoStatus] ?? []
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(`상태 전이 불가: ${po.status} → ${dto.status} (허용: ${allowed.join(', ') || '없음'})`)
    }

    const changed = await this.prisma.productionOrder.updateMany({
      where: { id, status: po.status }, data: { status: dto.status },
    })
    if (changed.count !== 1) throw new ConflictException('생산오더 상태가 변경되었습니다. 다시 조회하세요.')
    const updated = await this.prisma.productionOrder.findUniqueOrThrow({ where: { id }, include: PO_INCLUDE })
    this.logger.log(`PO ${po.erpOrderNo}: ${po.status} → ${dto.status}${dto.reason ? ` (${dto.reason})` : ''}`)
    return this._format(updated)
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
      await this.workOrderService.createInTransaction(tx, {
        itemId: po.itemId, plannedQty: qty.toNumber(),
        plannedStart: (dto.plannedStart ? new Date(dto.plannedStart) : new Date()).toISOString(),
        plannedEnd: (dto.plannedEnd ? new Date(dto.plannedEnd) : po.dueDate).toISOString(),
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
    const completedQty = po.workOrders.filter(w => w.status !== 'CANCELLED').reduce((acc, w) => acc + Number(w.completedQty), 0)
    return {
      id: po.id,
      erpOrderNo: po.erpOrderNo,
      itemId: po.item.id,
      itemCode: po.item.itemCode,
      itemName: po.item.name,
      unit: po.item.unit,
      planQty,
      completedQty,
      progressRate: planQty > 0 ? Math.round((completedQty / planQty) * 1000) / 10 : 0,
      dueDate: po.dueDate,
      isOverdue: po.dueDate < new Date() && !['COMPLETED', 'CANCELLED'].includes(po.status),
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
