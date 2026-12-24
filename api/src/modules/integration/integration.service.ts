// ERP 통합 서비스 — 수주/품목 동기화 스텁 (멱등 upsert, 실패 항목 리포트) (명세서 v2 BE-07)
import { Injectable, Logger } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { serializable } from '../../common/db/serializable'
import { PrismaService } from '../../prisma/prisma.service'
import { ErpOrdersSyncDto, ErpItemsSyncDto } from './dto/erp-sync.dto'

const VALID_ITEM_TYPES = ['PRODUCT', 'SEMI_PRODUCT', 'COMPONENT', 'RAW_MATERIAL'] as const
type ValidItemType = (typeof VALID_ITEM_TYPES)[number]

@Injectable()
export class IntegrationService {
  private readonly logger = new Logger(IntegrationService.name)

  constructor(private readonly prisma: PrismaService) {}

  // ── ERP 수주 동기화 (upsert by erpOrderNo — 멱등) ───────────
  async syncOrders(dto: ErpOrdersSyncDto) {
    let created = 0
    let updated = 0
    const skipped: { erpOrderNo: string; reason: string }[] = []

    for (const order of dto.orders) {
      const outcome = await serializable(this.prisma, async tx => {
        const item = await tx.item.findUnique({ where: { itemCode: order.productCode } })
        if (!item) return { reason: `품목 미존재: ${order.productCode}` }
        const existing = await tx.productionOrder.findUnique({
          where: { erpOrderNo: order.erpOrderNo },
          include: { workOrders: { select: { plannedQty: true, status: true } } },
        })
        if (existing) {
          if (existing.itemId !== item.id) return { reason: '기존 생산오더의 품목 변경은 허용되지 않습니다.' }
          const allocated = existing.workOrders.filter(w => w.status !== 'CANCELLED')
            .reduce((a, w) => a.plus(w.plannedQty), new Prisma.Decimal(0))
          if (allocated.gt(order.planQty)) return { reason: `계획수량은 기존 지시수량 ${allocated} 이상이어야 합니다.` }
          if (['COMPLETED', 'CANCELLED'].includes(existing.status) && !existing.planQty.eq(order.planQty)) {
            return { reason: '종결된 생산오더의 계획수량 변경은 허용되지 않습니다.' }
          }
          await tx.productionOrder.update({
            where: { id: existing.id },
            data: {
              planQty: order.planQty, dueDate: new Date(order.dueDate),
              priorityCode: order.priorityCode ?? existing.priorityCode,
              lineCode: order.lineCode ?? existing.lineCode,
              customer: order.customer ?? existing.customer, syncedAt: new Date(),
            },
          })
          return { updated: true }
        }
        await tx.productionOrder.create({
          data: {
            erpOrderNo: order.erpOrderNo, itemId: item.id, planQty: order.planQty,
            dueDate: new Date(order.dueDate), priorityCode: order.priorityCode ?? 'NORMAL',
            lineCode: order.lineCode, customer: order.customer, sourceSystem: 'ERP', status: 'RECEIVED',
          },
        })
        return { created: true }
      }, true)
      if (outcome.reason) skipped.push({ erpOrderNo: order.erpOrderNo, reason: outcome.reason })
      else if (outcome.created) created++
      else updated++
    }

    this.logger.log(`ERP 오더 동기화 [${dto.requestId}]: +${created} ~${updated} skip ${skipped.length}`)
    return { requestId: dto.requestId, received: dto.orders.length, created, updated, skipped }
  }

  // ── ERP 품목 동기화 (upsert by itemCode — 멱등) ─────────────
  async syncItems(dto: ErpItemsSyncDto) {
    let created = 0
    let updated = 0
    const skipped: { itemCode: string; reason: string }[] = []

    for (const it of dto.items) {
      const itemType = (it.itemType ?? 'PRODUCT') as ValidItemType
      if (!VALID_ITEM_TYPES.includes(itemType)) {
        skipped.push({ itemCode: it.itemCode, reason: `잘못된 itemType: ${it.itemType}` })
        continue
      }
      const existing = await this.prisma.item.findUnique({ where: { itemCode: it.itemCode } })
      if (existing) {
        await this.prisma.item.update({
          where: { itemCode: it.itemCode },
          data: { name: it.name, unit: it.unit ?? existing.unit },
        })
        updated++
      } else {
        await this.prisma.item.create({
          data: { itemCode: it.itemCode, name: it.name, itemType, unit: it.unit ?? 'EA' },
        })
        created++
      }
    }

    this.logger.log(`ERP 품목 동기화 [${dto.requestId}]: +${created} ~${updated} skip ${skipped.length}`)
    return { requestId: dto.requestId, received: dto.items.length, created, updated, skipped }
  }
}
