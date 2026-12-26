import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, ShipmentStatus } from '@prisma/client'
import { PrismaService } from '@/prisma/prisma.service'

type Actor = { id: string; name: string; role: string }
@Injectable()
export class ShipmentHoldService {
  constructor(private readonly prisma: PrismaService) {}
  list(shipmentId: string) {
    return this.prisma.shipmentHold.findMany({ where: { shipmentId }, orderBy: { createdAt: 'desc' } })
  }
  async create(shipmentId: string, input: { workOrderId: string; inspectionId: string; reason: string }, actor: Actor) {
    if (!input.reason?.trim() || input.reason.trim().length < 5) throw new BadRequestException('HOLD 사유는 5자 이상 입력하세요.')
    try {
      return await this.prisma.$transaction(async tx => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Shipment" WHERE "id" = ${shipmentId} FOR UPDATE`
        if (!locked.length) throw new NotFoundException('출하 계획을 찾을 수 없습니다.')
        const [shipment, workOrder, inspection] = await Promise.all([
          tx.shipment.findUnique({ where: { id: shipmentId } }),
          tx.workOrder.findUnique({ where: { id: input.workOrderId } }),
          tx.inspection.findUnique({ where: { id: input.inspectionId }, include: { operation: true } }),
        ])
        if (!shipment) throw new NotFoundException('출하 계획을 찾을 수 없습니다.')
        if (shipment.status === ShipmentStatus.COMPLETED || shipment.status === ShipmentStatus.CANCELLED) throw new ConflictException('완료 또는 취소된 출하에는 HOLD를 추가할 수 없습니다.')
        if (!workOrder || !inspection) throw new NotFoundException('작업지시 또는 검사를 찾을 수 없습니다.')
        if (!shipment.lotId || !workOrder.lotNo || shipment.lotId !== workOrder.lotNo || shipment.itemId !== workOrder.itemId) {
          throw new ConflictException('출하와 작업지시의 품목·LOT 키가 정확히 일치하지 않습니다.')
        }
        if (inspection.inspectionType !== 'OUTGOING' || inspection.operation.workOrderId !== workOrder.id) {
          throw new ConflictException('선택 검사는 동일 작업지시의 출하검사가 아닙니다.')
        }
        const allocations = await tx.shipmentLineAllocation.findMany({ where: { shipmentId, lotNo: shipment.lotId } })
        const startedReservationIds: string[] = []
        for (const allocation of allocations) {
          const pending = await tx.shipmentIssueReservation.findMany({
            where: {
              allocationId: allocation.id,
              status: { in: ['RESERVED', 'DISPATCH_STARTED', 'RECONCILIATION_REQUIRED'] },
            },
          })
          for (const reservation of pending) {
            if (reservation.status === 'RESERVED' && reservation.leaseExpiresAt <= new Date()) {
              await tx.shipmentIssueReservation.update({
                where: { id: reservation.id },
                data: { status: 'RECONCILIATION_REQUIRED' },
              })
              await tx.shipmentIssueReservationHistory.create({
                data: { reservationId: reservation.id, action: 'LEASE_EXPIRED_UNKNOWN_OUTCOME', actorType: 'SYSTEM' },
              })
              startedReservationIds.push(reservation.id)
            } else if (reservation.status === 'RESERVED') {
              // Policy A: a quality HOLD wins until dispatch-start. The later begin call
              // must see CANCELLED and fail; this transition and HOLD insert share the lock.
              await tx.shipmentIssueReservation.update({
                where: { id: reservation.id },
                data: {
                  status: 'CANCELLED',
                  cancelledAt: new Date(),
                  cancellationReason: 'QUALITY_HOLD_BEFORE_DISPATCH',
                  cancelledBySub: actor.id,
                  resolutionEvidenceRef: 'HOLD:' + shipmentId,
                },
              })
              await tx.shipmentIssueReservationHistory.create({
                data: {
                  reservationId: reservation.id,
                  action: 'CANCELLED_BY_QUALITY_HOLD',
                  actorType: 'USER',
                  actorId: actor.id,
                  details: { shipmentId, holdReasonRecorded: true },
                },
              })
            } else if (reservation.status === 'DISPATCH_STARTED') {
              // HOLD won after handoff: preserve it and mark the in-flight outcome ambiguous.
              // A later begin retry must not reuse the prior dispatch authorization.
              await tx.shipmentIssueReservation.update({
                where: { id: reservation.id },
                data: { status: 'RECONCILIATION_REQUIRED' },
              })
              await tx.shipmentIssueReservationHistory.create({
                data: { reservationId: reservation.id, action: 'HOLD_CREATED_AFTER_DISPATCH_START', actorType: 'USER', actorId: actor.id },
              })
              startedReservationIds.push(reservation.id)
            } else {
              // An unknown outcome stays blocking and the new quality HOLD is retained.
              startedReservationIds.push(reservation.id)
            }
          }
        }
        const activeKey = [shipment.id, workOrder.id, inspection.id].join(':')
        const created = await tx.shipmentHold.create({ data: {
          shipmentId: shipment.id, workOrderId: workOrder.id, inspectionId: inspection.id,
          lotNo: shipment.lotId, activeKey, reason: input.reason.trim(),
          createdBySub: actor.id, createdByName: actor.name, createdByRole: actor.role,
        } })
        for (const reservationId of startedReservationIds) {
          await tx.shipmentIssueReservationHistory.create({
            data: {
              reservationId,
              action: 'HOLD_CREATED_DURING_OR_AFTER_DISPATCH_START',
              actorType: 'USER',
              actorId: actor.id,
              details: { holdId: created.id, shipmentId },
            },
          })
        }
        return created
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('동일 키의 활성 HOLD가 이미 있습니다.')
      throw error
    }
  }
  async release(shipmentId: string, holdId: string, reason: string, actor: Actor) {
    if (!['ADMIN', 'MANAGER'].includes(actor.role)) throw new ForbiddenException('관리자 또는 품질관리 책임자만 HOLD를 해제할 수 있습니다.')
    if (!reason?.trim() || reason.trim().length < 5) throw new BadRequestException('해제 사유는 5자 이상 입력하세요.')
    const hold = await this.prisma.shipmentHold.findUnique({ where: { id: holdId } })
    if (!hold || hold.shipmentId !== shipmentId) throw new NotFoundException('HOLD 기록을 찾을 수 없습니다.')
    if (hold.createdBySub === actor.id) throw new ForbiddenException('등록자는 본인이 등록한 HOLD를 해제할 수 없습니다.')
    if (hold.status !== 'ACTIVE' || !hold.activeKey) throw new ConflictException('이미 해제된 HOLD입니다.')
    const changed = await this.prisma.shipmentHold.updateMany({
      where: { id: holdId, status: 'ACTIVE', activeKey: hold.activeKey },
      data: { status: 'RELEASED', activeKey: null, releasedBySub: actor.id, releasedByName: actor.name, releasedByRole: actor.role, releaseReason: reason.trim(), releasedAt: new Date() },
    })
    if (changed.count !== 1) throw new ConflictException('HOLD 상태가 다른 사용자에 의해 변경되었습니다. 새로고침하세요.')
    return this.prisma.shipmentHold.findUnique({ where: { id: holdId } })
  }
}
