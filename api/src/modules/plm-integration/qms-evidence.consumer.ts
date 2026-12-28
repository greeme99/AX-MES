import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { createHash } from 'crypto'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'

export const QMS_INSPECTION_COMPLETED = 'com.ax.qms.inspection.completed.v1'
export const QMS_SPECIFICATION_WITHDRAWN = 'com.ax.qms.inspection-specification.withdrawn.v1'

type Envelope = { specversion: string; id: string; source: string; type: string; time: string; datacontenttype: string; data: Record<string, unknown> }
const field = (data: Record<string, unknown>, key: string): string => {
  const value = data[key]
  if (typeof value !== 'string' || !value.trim()) throw new BadRequestException(`QMS ${key} 증거가 필요합니다`)
  return value
}
const canonical = (value: unknown): unknown => Array.isArray(value)
  ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]))
    : value

@Injectable()
export class QmsEvidenceConsumer {
  constructor(private readonly prisma: PrismaService) {}

  async consume(event: Envelope) {
    if (event?.specversion !== '1.0' || !event.id || event.source !== '/domains/qms' ||
        typeof event.time !== 'string' || !Number.isFinite(Date.parse(event.time)) || event.datacontenttype !== 'application/json' ||
        ![QMS_INSPECTION_COMPLETED, QMS_SPECIFICATION_WITHDRAWN].includes(event.type) ||
        !event.data || typeof event.data !== 'object') throw new BadRequestException('QMS CloudEvent 계약이 올바르지 않습니다')
    const d = event.data
    const specificationId = field(d, 'specificationId')
    field(d, 'companyCode')
    if (event.type === QMS_INSPECTION_COMPLETED) {
      for (const key of ['inspectionLotId', 'mesProductionResultId', 'mesWorkOrderId', 'mesLotId', 'specificationRevision']) field(d, key)
      if (!['PASS', 'FAIL', 'CONDITIONAL_ACCEPT'].includes(field(d, 'decision'))) throw new BadRequestException('QMS 판정 코드가 올바르지 않습니다')
    }
    const payloadHash = createHash('sha256').update(JSON.stringify(canonical(event))).digest('hex')
    try {
      return await this.prisma.$transaction(async tx => {
        // Serialize completion and withdrawal for the same specification, including out-of-order delivery.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${specificationId}))`
        const existing = await tx.qmsEvidenceInbox.findUnique({ where: { eventId: event.id } })
        if (existing) {
          if (existing.payloadHash !== payloadHash) throw new ConflictException('같은 QMS event ID의 내용이 다릅니다')
          return { status: existing.status, replay: true }
        }
        let status = 'WITHDRAWN_REVIEW_REQUIRED'
        if (event.type === QMS_INSPECTION_COMPLETED) {
          const result = await tx.productionResult.findUnique({ where: { id: field(d, 'mesProductionResultId') },
            include: { operation: { include: { workOrder: { include: { productionLot: true } } } } } })
          const matches = !!result && result.operation.workOrder.id === d.mesWorkOrderId && result.productionLotId === d.mesLotId &&
            result.operation.workOrder.productionLot?.id === d.mesLotId
          const withdrawn = await tx.qmsEvidenceInbox.count({ where: { eventType: QMS_SPECIFICATION_WITHDRAWN, specificationId } })
          status = !matches ? 'PENDING_RECONCILIATION' : withdrawn ? 'WITHDRAWN_REVIEW_REQUIRED' : 'CORRELATED_PENDING_POLICY'
        }
        await tx.qmsEvidenceInbox.create({ data: { eventId: event.id, eventType: event.type, payloadHash,
          payload: event as unknown as Prisma.InputJsonValue, inspectionLotId: event.type === QMS_INSPECTION_COMPLETED ? field(d, 'inspectionLotId') : null,
          productionResultId: event.type === QMS_INSPECTION_COMPLETED ? field(d, 'mesProductionResultId') : null,
          specificationId, status } })
        if (event.type === QMS_SPECIFICATION_WITHDRAWN) {
          await tx.qmsEvidenceInbox.updateMany({ where: { eventType: QMS_INSPECTION_COMPLETED, specificationId },
            data: { status: 'WITHDRAWN_REVIEW_REQUIRED' } })
        }
        // Durable receipt ACK is not a quality release or stock movement.
        return { status, replay: false }
      })
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
      const concurrent = await this.prisma.qmsEvidenceInbox.findUnique({ where: { eventId: event.id } })
      if (!concurrent || concurrent.payloadHash !== payloadHash) throw new ConflictException('QMS event ID 또는 검사 ID가 충돌합니다')
      return { status: concurrent.status, replay: true }
    }
  }
}
