// 재고/WIP 서비스 — 재고 조회, 입출고 트랜잭션, 부족 감지 알람 (MES_개발명세서_v2 BE-05)
import { Injectable, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { PagedResult } from '../../common/response/paged-result'
import { PrismaService } from '../../prisma/prisma.service'
import { serializable } from '../../common/db/serializable'
import { AlarmService } from '../alarm/alarm.service'
import { CreateMovementDto, MovementTypeDto } from './dto/create-movement.dto'

const STOCK_SELECT = {
  id: true,
  locationCode: true,
  lotNo: true,
  qtyOnHand: true,
  qtyAllocated: true,
  safetyStock: true,
  unitCode: true,
  updatedAt: true,
  item: { select: { id: true, itemCode: true, name: true, itemType: true, unit: true } },
} as const

type StockRow = Prisma.InventoryStockGetPayload<{ select: typeof STOCK_SELECT }>

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alarmService: AlarmService,
  ) {}

  // ── 재고 목록 ─────────────────────────────────────────────
  async findStocks(opts?: { q?: string; itemId?: string; locationCode?: string; shortageOnly?: boolean; page?: number; limit?: number }) {
    const paginated = opts?.page !== undefined || opts?.limit !== undefined
    if (paginated && (opts?.page === undefined || opts?.limit === undefined || !Number.isSafeInteger(opts.page) || opts.page < 1 || opts.page > 1000000 || !Number.isInteger(opts.limit) || opts.limit < 1 || opts.limit > 100)) {
      throw new BadRequestException('page와 limit을 함께 지정해야 하며 page는 양의 정수, limit은 1~100이어야 합니다.')
    }
    if (paginated && opts?.shortageOnly) throw new BadRequestException('shortageOnly와 page 조회는 함께 사용할 수 없습니다.')
    const where: Prisma.InventoryStockWhereInput = {
      itemId: opts?.itemId || undefined,
      locationCode: opts?.locationCode || undefined,
      item: opts?.q
        ? { OR: [{ itemCode: { contains: opts.q.trim(), mode: 'insensitive' } }, { name: { contains: opts.q.trim(), mode: 'insensitive' } }] }
        : undefined,
    }
    const orderBy = [{ item: { itemCode: 'asc' as const } }, { locationCode: 'asc' as const }, { lotNo: 'asc' as const }, { id: 'asc' as const }]
    if (paginated) {
      const page = opts!.page!, limit = opts!.limit!
      const [stocks, total] = await this.prisma.$transaction([
        this.prisma.inventoryStock.findMany({ where, select: STOCK_SELECT, orderBy, skip: (page - 1) * limit, take: limit }),
        this.prisma.inventoryStock.count({ where }),
      ])
      return new PagedResult(stocks.map((s) => this._formatStock(s)), total, page, limit)
    }
    const stocks = await this.prisma.inventoryStock.findMany({ where, select: STOCK_SELECT, orderBy })
    const rows = stocks.map((s) => this._formatStock(s))
    return opts?.shortageOnly ? rows.filter((r) => r.isShortage) : rows
  }

  // ── WIP 현황 ─────────────────────────────────────────────
  async findWip(workOrderId?: string) {
    const wips = await this.prisma.wip.findMany({
      where: workOrderId ? { workOrderId } : undefined,
      select: {
        id: true,
        processCode: true,
        qtyWip: true,
        lineCode: true,
        updatedAt: true,
        workOrder: {
          select: {
            id: true, woNumber: true, status: true,
            item: { select: { itemCode: true, name: true } },
          },
        },
      },
      orderBy: [{ workOrder: { woNumber: 'asc' } }, { processCode: 'asc' }],
    })
    return wips.map((w) => ({
      id: w.id,
      processCode: w.processCode,
      qtyWip: Number(w.qtyWip),
      lineCode: w.lineCode,
      updatedAt: w.updatedAt,
      workOrderId: w.workOrder.id,
      woNumber: w.workOrder.woNumber,
      woStatus: w.workOrder.status,
      itemCode: w.workOrder.item.itemCode,
      itemName: w.workOrder.item.name,
    }))
  }

  // ── 입출고 이력 ───────────────────────────────────────────
  async findMovements(opts?: { stockId?: string; itemId?: string; limit?: number }) {
    const movements = await this.prisma.stockMovement.findMany({
      where: {
        stockId: opts?.stockId || undefined,
        stock: opts?.itemId ? { itemId: opts.itemId } : undefined,
      },
      select: {
        id: true, movementType: true, qty: true, referenceNo: true, note: true,
        createdBy: true, createdAt: true,
        stock: {
          select: {
            id: true, locationCode: true, lotNo: true,
            item: { select: { itemCode: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: opts?.limit ?? 100,
    })
    return movements.map((m) => ({
      id: m.id,
      movementType: m.movementType,
      qty: Number(m.qty),
      referenceNo: m.referenceNo,
      note: m.note,
      createdBy: m.createdBy,
      createdAt: m.createdAt,
      stockId: m.stock.id,
      locationCode: m.stock.locationCode,
      lotNo: m.stock.lotNo,
      itemCode: m.stock.item.itemCode,
      itemName: m.stock.item.name,
    }))
  }

  // ── 입출고 등록 (트랜잭션) ─────────────────────────────────
  async createMovement(dto: CreateMovementDto) {
    const item = await this.prisma.item.findUnique({ where: { id: dto.itemId } })
    if (!item) throw new NotFoundException(`Item ${dto.itemId} not found`)

    if (dto.movementType === MovementTypeDto.TRANSFER && !dto.targetLocationCode) {
      throw new BadRequestException('TRANSFER는 targetLocationCode가 필수입니다.')
    }

    if (dto.movementType === MovementTypeDto.TRANSFER && dto.targetLocationCode === dto.locationCode) {
      throw new BadRequestException('출발지와 목적지는 달라야 합니다.')
    }

    const qty = new Prisma.Decimal(dto.qty)
    const requestKey = dto.idempotencyKey?.trim()
    if (dto.idempotencyKey !== undefined && !requestKey) {
      throw new BadRequestException('idempotencyKey는 공백이 아닌 1~128자여야 합니다.')
    }
    const payloadHash = requestKey ? createHash('sha256').update(JSON.stringify({
      itemId: dto.itemId,
      locationCode: dto.locationCode,
      lotNo: dto.lotNo ?? null,
      movementType: dto.movementType,
      qty: qty.toString(),
      targetLocationCode: dto.targetLocationCode ?? null,
      referenceNo: dto.referenceNo ?? null,
      note: dto.note ?? null,
      createdBy: dto.createdBy ?? null,
    })).digest('hex') : null

    const result = await serializable(this.prisma, async (tx) => {
      if (requestKey) {
        const previous = await tx.inventoryMovementRequest.findUnique({ where: { idempotencyKey: requestKey } })
        if (previous) {
          if (previous.payloadHash !== payloadHash) {
            throw new ConflictException('idempotencyKey가 다른 입출고 요청에 이미 사용되었습니다.')
          }
          return { formatted: previous.response, replay: true as const }
        }
      }
      const source = await this._upsertStock(tx, dto.itemId, dto.locationCode, dto.lotNo, item.unit)

      const delta =
        dto.movementType === MovementTypeDto.RECEIPT ? qty
        : dto.movementType === MovementTypeDto.ADJUST ? qty
        : qty.negated() // ISSUE, TRANSFER (원천 차감)

      const newQty = source.qtyOnHand.plus(delta)
      if (newQty.isNegative()) {
        throw new BadRequestException(
          `재고 부족: ${item.itemCode} @ ${dto.locationCode} 현재고 ${Number(source.qtyOnHand)} < 출고요청 ${dto.qty}`,
        )
      }

      const updated = await tx.inventoryStock.update({
        where: { id: source.id },
        data: { qtyOnHand: newQty },
        select: STOCK_SELECT,
      })

      await tx.stockMovement.create({
        data: {
          stockId: source.id,
          movementType: dto.movementType,
          qty,
          referenceNo: dto.referenceNo,
          note: dto.note,
          createdBy: dto.createdBy,
        },
      })

      // TRANSFER: 목적지 위치 입고
      if (dto.movementType === MovementTypeDto.TRANSFER && dto.targetLocationCode) {
        const target = await this._upsertStock(tx, dto.itemId, dto.targetLocationCode, dto.lotNo, item.unit)
        await tx.inventoryStock.update({
          where: { id: target.id },
          data: { qtyOnHand: target.qtyOnHand.plus(qty) },
        })
        await tx.stockMovement.create({
          data: {
            stockId: target.id,
            movementType: 'RECEIPT',
            qty,
            referenceNo: dto.referenceNo,
            note: `TRANSFER from ${dto.locationCode}`,
            createdBy: dto.createdBy,
          },
        })
      }

      const formatted = this._formatStock(updated)
      if (requestKey) {
        await tx.inventoryMovementRequest.create({
          data: {
            idempotencyKey: requestKey,
            payloadHash: payloadHash!,
            response: JSON.parse(JSON.stringify(formatted)) as Prisma.InputJsonValue,
          },
        })
      }
      return { formatted, replay: false as const }
    }, true)

    // Retries return the original response and do not create another movement or alarm.
    if (result.replay) return result.formatted as any
    const formatted = result.formatted as any
    // 부족 감지 → 알람 (inventory.shortage.detected)
    if (formatted.isShortage) {
      await this.alarmService.create({
        severity: 'WARNING',
        category: 'INVENTORY',
        code: 'INVENTORY_SHORTAGE',
        title: '재고 부족',
        message: `${formatted.itemCode} @ ${formatted.locationCode} 현재고 ${formatted.qtyOnHand} < 안전재고 ${formatted.safetyStock}`,
        sourceId: formatted.id,
        sourceRef: formatted.itemCode,
      })
    }
    return formatted
  }

  // ── 재고 KPI 요약 ─────────────────────────────────────────
  async getSummary() {
    const [stocks, wipAgg, todayMoves] = await Promise.all([
      this.prisma.inventoryStock.findMany({ select: STOCK_SELECT }),
      this.prisma.wip.aggregate({ _sum: { qtyWip: true }, _count: true }),
      this.prisma.stockMovement.count({
        where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
      }),
    ])
    const rows = stocks.map((s) => this._formatStock(s))
    return {
      totalStockItems: rows.length,
      shortageCount: rows.filter((r) => r.isShortage).length,
      totalQtyOnHand: rows.reduce((acc, r) => acc + r.qtyOnHand, 0),
      totalWipQty: Number(wipAgg._sum.qtyWip ?? 0),
      wipCount: wipAgg._count,
      todayMovements: todayMoves,
    }
  }

  // ── 내부 유틸 ─────────────────────────────────────────────
  private async _upsertStock(
    tx: Prisma.TransactionClient,
    itemId: string,
    locationCode: string,
    lotNo: string | undefined,
    unit: string,
  ) {
    const existing = await tx.inventoryStock.findMany({
      where: { itemId, locationCode, lotNo: lotNo ?? null },
      take: 2,
    })
    // PostgreSQL's nullable unique key permits historical duplicate null-LOT rows.
    // Do not arbitrarily mutate one; reconciliation requires an operator decision.
    if (existing.length > 1) {
      throw new ConflictException('동일 품목·위치·LOT 재고가 중복되어 있습니다. 재고 정합성 확인 후 다시 시도하세요.')
    }
    if (existing.length === 1) return existing[0]
    return tx.inventoryStock.create({
      data: { itemId, locationCode, lotNo: lotNo ?? null, qtyOnHand: 0, qtyAllocated: 0, unitCode: unit },
    })
  }

  private _formatStock(s: StockRow) {
    const qtyOnHand = Number(s.qtyOnHand)
    const safetyStock = s.safetyStock !== null ? Number(s.safetyStock) : null
    return {
      id: s.id,
      itemId: s.item.id,
      itemCode: s.item.itemCode,
      itemName: s.item.name,
      itemType: s.item.itemType,
      locationCode: s.locationCode,
      lotNo: s.lotNo,
      qtyOnHand,
      qtyAllocated: Number(s.qtyAllocated),
      qtyAvailable: qtyOnHand - Number(s.qtyAllocated),
      safetyStock,
      isShortage: safetyStock !== null && qtyOnHand < safetyStock,
      unitCode: s.unitCode,
      updatedAt: s.updatedAt,
    }
  }
}
