// PLM 설계 Revision 확정을 MES 현장에 반영한다 (Wave 3 W3-1, 06 ADR-017·020).
// 설계 원본은 PLM이 소유한다. MES는 확정된 Revision을 캐시하고 진행 중 작업지시에 영향을 통지한다.
import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'

export const PLM_REVISION_RELEASED = 'com.ax.plm.revision.released.v1'

/** @ax/event-schema PlmRevisionReleasedPayload v0.7.0과 동일해야 한다. */
export interface PlmRevisionReleasedPayload {
  productId: string
  productCode: string
  revisionId: string
  revisionCode: string
  status: 'RELEASED'
  effectiveFrom: string
  effectiveTo?: string
  supersedesRevisionId?: string
  changeId?: string
  drawingNo?: string
  companyCode: string
}

export interface PlmRevisionReleasedEvent {
  specversion: '1.0'
  id: string
  source: string
  type: string
  time: string
  datacontenttype: 'application/json'
  data: PlmRevisionReleasedPayload
}

export type ConsumeOutcome =
  | { status: 'APPLIED'; itemId: string; revision: string; impactedWorkOrders: number }
  | { status: 'DUPLICATE' }
  | { status: 'UNMAPPED'; reason: 'ITEM'; key: string }

/** 설계변경 영향 판정 대상. 이미 끝난 작업지시는 통지하지 않는다. */
const OPEN_WO_STATUSES = ['PLANNED', 'RELEASED', 'IN_PROGRESS', 'ON_HOLD']

@Injectable()
export class PlmRevisionConsumer {
  private readonly logger = new Logger(PlmRevisionConsumer.name)

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Revision 확정을 소비한다.
   * 멱등성은 Inbox PK로 보장하고, 품목 갱신과 알림 생성을 한 트랜잭션으로 묶는다.
   */
  async consume(event: PlmRevisionReleasedEvent): Promise<ConsumeOutcome> {
    const p = event.data

    return this.prisma.$transaction(async (tx) => {
      const seen = await tx.mesInboxEvent.findUnique({ where: { eventId: event.id } })
      if (seen) return { status: 'DUPLICATE' as const }

      // PLM productCode ↔ MES itemCode 로 대사한다. 코드 체계가 다르면 매핑 보정이 선행돼야 한다.
      const item = await tx.item.findUnique({ where: { itemCode: p.productCode } })
      if (!item) {
        // 재전송해도 해결되지 않으므로 Inbox를 남기지 않는다. 품목 등록 후 재처리가 가능해야 한다.
        return { status: 'UNMAPPED' as const, reason: 'ITEM' as const, key: p.productCode }
      }

      await tx.mesInboxEvent.create({ data: { eventId: event.id, type: event.type } })

      await tx.item.update({
        where: { id: item.id },
        data: {
          revision: p.revisionCode,
          drawingNo: p.drawingNo ?? item.drawingNo,
        },
      })

      // 진행 중 작업지시에 설계변경 영향을 통지한다. 실행 중단 여부는 현장이 판단한다.
      const openWorkOrders = await tx.workOrder.findMany({
        where: { itemId: item.id, status: { in: OPEN_WO_STATUSES as never } },
        select: { id: true, woNumber: true, status: true },
      })

      for (const wo of openWorkOrders) {
        await tx.alert.create({
          data: {
            alertType: 'SCHEDULE',
            severity: wo.status === 'IN_PROGRESS' ? 'CRITICAL' : 'WARNING',
            sourceType: 'WorkOrder',
            sourceId: wo.id,
            message:
              `설계변경 통지. 품목 ${p.productCode} Revision ${p.revisionCode} 확정(적용일 ${p.effectiveFrom}). ` +
              `작업지시 ${wo.woNumber}(${wo.status})의 도면·BOM 재확인이 필요하다.`,
          },
        })
      }

      this.logger.log(
        `PLM Revision 반영. item=${p.productCode} rev=${p.revisionCode} 영향 WO=${openWorkOrders.length}건`,
      )

      return {
        status: 'APPLIED' as const,
        itemId: item.id,
        revision: p.revisionCode,
        impactedWorkOrders: openWorkOrders.length,
      }
    })
  }
}
