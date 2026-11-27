// PP/MRP MPS 갱신 이벤트(com.ax.ppmrp.mps.updated.v1)를 소비해 MES 작업지시(PLANNED)를 생성한다.
import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'

export const PPMRP_MPS_UPDATED = 'com.ax.ppmrp.mps.updated.v1'

export interface MpsUpdatedPayload {
  mpsId: string
  itemId: string
  itemCode?: string
  periodWeek: string
  quantity: string
  updatedAt: string
}

export interface MpsUpdatedEvent {
  specversion: '1.0'
  id: string
  source: string
  type: string
  time: string
  datacontenttype?: string
  data: MpsUpdatedPayload
}

@Injectable()
export class PpmrpMpsConsumer {
  private readonly logger = new Logger(PpmrpMpsConsumer.name)

  constructor(private readonly prisma: PrismaService) {}

  async consume(event: MpsUpdatedEvent) {
    const p = event.data
    const qty = Math.max(1, Math.round(Number(p.quantity)))

    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id } })
      if (seen) return { status: 'DUPLICATE' as const }

      const item = await tx.item.findFirst({
        where: {
          OR: [
            { id: p.itemId },
            ...(p.itemCode ? [{ itemCode: p.itemCode }] : []),
            { itemCode: p.itemId },
          ],
        },
      })
      if (!item) {
        return { status: 'UNMAPPED' as const, reason: 'ITEM' as const, key: p.itemCode ?? p.itemId }
      }

      await tx.mesInboxEvent.create({ data: { eventId: event.id, type: event.type } })

      const routing = await tx.routing.findFirst({
        where: { itemId: item.id },
        orderBy: { createdAt: 'desc' },
      })

      if (!routing) {
        await tx.alert.create({
          data: {
            alertType: 'SCHEDULE',
            severity: 'WARNING',
            sourceType: 'Item',
            sourceId: item.id,
            message: `MPS 수신(${p.mpsId}, ${p.periodWeek}, ${qty}EA): 품목 ${item.itemCode}에 활성 Routing이 없어 작업지시를 자동 생성하지 못했습니다.`,
          },
        })
        return { status: 'ALERTED_NO_ROUTING' as const, itemId: item.id, mpsId: p.mpsId }
      }

      const now = new Date()
      const end = new Date(now.getTime() + 24 * 60 * 60 * 1000)
      const woNumber = `WO-MPS-${Date.now().toString().slice(-8)}`
      const wo = await tx.workOrder.create({
        data: {
          woNumber,
          itemId: item.id,
          routingId: routing.id,
          plannedQty: qty,
          plannedStart: now,
          plannedEnd: end,
          status: 'PLANNED',
        },
      })

      this.logger.log(`MPS 수신 → 작업지시 자동 생성 woNumber=${wo.woNumber} item=${item.itemCode} qty=${qty}`)
      return {
        status: 'APPLIED' as const,
        workOrderId: wo.id,
        woNumber: wo.woNumber,
        itemId: item.id,
        plannedQty: qty,
      }
    })
  }
}
