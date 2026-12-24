// PP/MRP MPS 갱신 이벤트(com.ax.ppmrp.mps.updated.v1)를 소비해 MES 작업지시(PLANNED)를 생성한다.
import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { createHash } from 'node:crypto'
import { serializable } from '../../common/db/serializable'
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
    if (process.env.MPS_AUTO_CREATE_ENABLED !== 'true') {
      throw new ConflictException('MPS 자동 생성은 계획 SoR·기존 작업지시 대사 후 활성화하십시오.')
    }
    if (event.source !== '/domains/ppmrp' || event.specversion !== '1.0' ||
        !this.nonempty(event.id) || !this.nonempty(p?.mpsId) || !this.nonempty(p?.itemId) ||
        (p.itemCode !== undefined && !this.nonempty(p.itemCode)) ||
        typeof p.quantity !== 'string' || !/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,3})?$/.test(p.quantity) ||
        !this.nonempty(p.updatedAt) || !Number.isFinite(Date.parse(p.updatedAt))) {
      throw new BadRequestException('유효한 MPS ID·품목·수량·갱신 시각이 필요합니다.')
    }
    const qty = new Prisma.Decimal(p.quantity)
    if (qty.lte(0)) throw new BadRequestException('MPS 수량은 양수여야 합니다.')
    const start = this.weekStart(p.periodWeek)
    const end = new Date(start.getTime() + 7 * 86_400_000 - 1)

    return serializable(this.prisma, async tx => {
      // Resolve the PP/MRP identity including MDM ID. Conflicting supplied identities are never guessed.
      const candidates = await tx.item.findMany({ where: { isActive: true, OR: [
        { id: p.itemId }, { mdmItemId: p.itemId }, { itemCode: p.itemId },
      ] } })
      if (candidates.length !== 1 || (p.itemCode && candidates[0].itemCode !== p.itemCode)) {
        throw new ConflictException('MPS 품목 ID/코드 매핑이 누락되었거나 일치하지 않습니다.')
      }
      const item = candidates[0]
      const existing = await tx.workOrder.findUnique({ where: { mpsId: p.mpsId } })
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id } })
      if (existing) {
        if (existing.itemId !== item.id || !existing.plannedQty.equals(qty) ||
            existing.plannedStart.getTime() !== start.getTime() || existing.status === 'CANCELLED') {
          throw new ConflictException('기존 MPS 계획 변경은 대사/승인 필요; 새 작업지시를 생성하지 않습니다.')
        }
        if (!seen) await tx.mesInboxEvent.create({ data: { eventId: event.id, type: event.type } })
        return { status: seen ? 'DUPLICATE' : 'DUPLICATE_PLAN', workOrderId: existing.id }
      }
      if (seen) throw new ConflictException('이미 수신한 Event ID와 MPS 작업지시 매핑이 일치하지 않습니다.')
      const routing = await tx.routing.findFirst({
        where: { itemId: item.id, isActive: true, steps: { some: {} } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      })
      if (!routing) throw new ConflictException('활성 Routing이 없습니다. 기준정보 보완 후 같은 이벤트를 재전송하십시오.')

      const suffix = createHash('sha256').update(p.mpsId).digest('hex').slice(0,24)
      const wo = await tx.workOrder.create({ data: {
        woNumber: `WO-MPS-${suffix}`, mpsId: p.mpsId, lotNo: `LOT-MPS-${suffix}`,
        itemId: item.id, routingId: routing.id, plannedQty: qty,
        plannedStart: start, plannedEnd: end, status: 'PLANNED',
      } })
      await tx.mesInboxEvent.create({ data: { eventId: event.id, type: event.type } })
      this.logger.log(`MPS 수신 → 작업지시 생성 woNumber=${wo.woNumber} item=${item.itemCode}`)
      return { status: 'APPLIED' as const, workOrderId: wo.id, woNumber: wo.woNumber, itemId:item.id, plannedQty:qty.toString() }
    }, true)
  }

  private nonempty(value: unknown): value is string {
    return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 200
  }

  /** Explicit ISO week only. PP/MRP's monthly cycle fallback cannot be guessed as a week. */
  private weekStart(value: unknown): Date {
    if (typeof value === 'string') {
      const m = /^(\d{4})-W(\d{2})$/.exec(value)
      if (m) {
        const year = Number(m[1]), week = Number(m[2])
        if (year >= 1970 && year <= 9998 && week >= 1 && week <= 53) {
          const d = new Date(Date.UTC(year,0,4))
          d.setUTCDate(d.getUTCDate() - ((d.getUTCDay()+6)%7) + (week-1)*7)
          const thursday = new Date(d.getTime()+3*86_400_000)
          if (thursday.getUTCFullYear() === year) return d
        }
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const d = new Date(value+'T00:00:00Z')
        if (Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value && d.getUTCDay() === 1) return d
      }
    }
    throw new BadRequestException('periodWeek는 유효한 YYYY-Www 또는 월요일 YYYY-MM-DD여야 합니다.')
  }
}
