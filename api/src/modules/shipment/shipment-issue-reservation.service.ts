import { createHash, randomUUID } from 'node:crypto'
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, ShipmentIssueReservationStatus } from '@prisma/client'
import { PrismaService } from '@/prisma/prisma.service'

type ReserveInput = {
  requestId: string
  allocationId: string
  erpShipmentLineId: string
  itemId: string
  lotNo: string
  quantity: string | number
  uom: string
}
type InternalActor = { type: 'SERVICE' | 'SYSTEM'; id: string }
type ReservationWithAllocation = {
  id: string
  requestId: string
  reservationToken: string
  allocationId: string
  status: ShipmentIssueReservationStatus
  leaseExpiresAt: Date
  issueReference: string | null
  resolutionEvidenceRef: string | null
  allocation: { id: string; shipmentId: string; lotNo: string }
}
const LEASE_MS = 120_000
const BLOCKING = [
  ShipmentIssueReservationStatus.RESERVED,
  ShipmentIssueReservationStatus.DISPATCH_STARTED,
  ShipmentIssueReservationStatus.RECONCILIATION_REQUIRED,
]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

@Injectable()
export class ShipmentIssueReservationService {
  constructor(private readonly prisma: PrismaService) {}

  private quantity(value: string | number) {
    let quantity: Prisma.Decimal
    try { quantity = new Prisma.Decimal(value) } catch { throw new BadRequestException('출고 예약 수량이 올바르지 않습니다.') }
    if (!quantity.isFinite() || quantity.lte(0) || quantity.decimalPlaces() > 3) {
      throw new BadRequestException('출고 예약 수량은 소수 3자리까지의 양수여야 합니다.')
    }
    return quantity
  }

  private async lockAllocation(tx: Prisma.TransactionClient, allocationId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string; shipmentId: string }>>`
      SELECT a."id", a."shipmentId"
      FROM "ShipmentLineAllocation" a
      JOIN "Shipment" s ON s."id" = a."shipmentId"
      WHERE a."id" = ${allocationId}
      FOR UPDATE OF s, a
    `
    return rows[0] || null
  }

  private async history(tx: Prisma.TransactionClient, reservationId: string, action: string, actor: InternalActor, details?: Prisma.InputJsonValue) {
    await tx.shipmentIssueReservationHistory.create({
      data: { reservationId, action, actorType: actor.type, actorId: actor.id, ...(details ? { details } : {}) },
    })
  }

  async reserve(input: ReserveInput, actor: InternalActor) {
    if (!actor?.id?.trim()) throw new BadRequestException('출고 예약 actor 식별자가 필요합니다.')
    const requestId = input.requestId.toLowerCase()
    const normalizedInput = {
      ...input,
      requestId,
      erpShipmentLineId: input.erpShipmentLineId.toLowerCase(),
      itemId: typeof input.itemId === 'string' ? input.itemId.trim() : '',
      lotNo: typeof input.lotNo === 'string' ? input.lotNo.trim() : '',
      uom: typeof input.uom === 'string' ? input.uom.trim() : '',
    }
    if (!UUID.test(requestId) || !UUID.test(normalizedInput.erpShipmentLineId)) throw new BadRequestException('요청 및 ERP 출하 라인 ID는 UUID여야 합니다.')
    const quantity = this.quantity(input.quantity)
    if (!normalizedInput.itemId || !normalizedInput.lotNo || !normalizedInput.uom) throw new BadRequestException('품목, LOT, UOM이 필요합니다.')
    let expiredLeaseRecorded = false
    const result = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${requestId}, 0))::text AS locked`
      const locked = await this.lockAllocation(tx, normalizedInput.allocationId)
      if (!locked) throw new NotFoundException('ERP 출하 라인 LOT 배정을 찾을 수 없습니다.')
      const allocation = await tx.shipmentLineAllocation.findUnique({ where: { id: normalizedInput.allocationId } })
      const shipment = await tx.shipment.findUnique({ where: { id: locked.shipmentId } })
      if (!allocation || !shipment) throw new NotFoundException('출하 배정을 찾을 수 없습니다.')
      const itemRows = await tx.$queryRaw<Array<{ id: string; mdmItemId: string | null; unit: string; isActive: boolean }>>`
        SELECT "id", "mdmItemId", "unit", "isActive"
        FROM "Item" WHERE "id" = ${allocation.itemId} FOR SHARE
      `
      const item = itemRows[0]
      if (
        !item ||
        !item.isActive ||
        !item.mdmItemId ||
        !allocation.erpItemId ||
        item.mdmItemId.toLowerCase() !== allocation.erpItemId.toLowerCase() ||
        !UUID.test(allocation.erpItemId) ||
        !allocation.erpReservationId ||
        !allocation.erpLotAllocationId ||
        !allocation.erpLotId ||
        !allocation.erpWarehouseCode?.trim() ||
        !allocation.erpLotReservedQty ||
        !allocation.erpLotReservedQty.equals(allocation.allocatedQty)
      ) throw new ConflictException('인증된 ERP 예약/LOT 배정 증거가 누락되었거나 MES MDM 품목·수량과 다릅니다.')
      if (item.unit.trim().toUpperCase() !== allocation.uom.trim().toUpperCase()) {
        throw new ConflictException('ERP MDM 기본 UOM과 MES 품목 UOM이 일치하지 않습니다.')
      }
      const canonical = JSON.stringify({
        allocationId: normalizedInput.allocationId,
        erpShipmentLineId: normalizedInput.erpShipmentLineId,
        erpReservationId: allocation.erpReservationId.toLowerCase(),
        erpLotAllocationId: allocation.erpLotAllocationId.toLowerCase(),
        erpLotId: allocation.erpLotId.toLowerCase(),
        erpItemId: allocation.erpItemId.toLowerCase(),
        erpWarehouseCode: allocation.erpWarehouseCode.trim(),
        erpLotReservedQty: allocation.erpLotReservedQty.toFixed(3),
        itemId: normalizedInput.itemId,
        lotNo: normalizedInput.lotNo,
        quantity: quantity.toFixed(3),
        uom: normalizedInput.uom,
      })
      const requestPayloadHash = createHash('sha256').update(canonical).digest('hex')
      const replay = await tx.shipmentIssueReservation.findUnique({ where: { requestId } })
      if (replay) {
        if (replay.requestPayloadHash !== requestPayloadHash) throw new ConflictException('동일 요청 ID에 다른 ERP 예약 증거 또는 출고 payload가 사용되었습니다.')
        return replay
      }
      if (
        allocation.erpShipmentLineId.toLowerCase() !== normalizedInput.erpShipmentLineId ||
        allocation.itemId !== normalizedInput.itemId ||
        allocation.lotNo !== normalizedInput.lotNo ||
        allocation.uom.trim().toUpperCase() !== normalizedInput.uom.toUpperCase() ||
        item.id !== normalizedInput.itemId ||
        shipment.itemId !== normalizedInput.itemId ||
        shipment.lotId !== normalizedInput.lotNo
      ) throw new ConflictException('ERP 라인, canonical MDM 품목, UOM, LOT 배정이 정확히 일치하지 않습니다.')
      if (shipment.status === 'COMPLETED' || shipment.status === 'CANCELLED') throw new ConflictException('완료 또는 취소 출하는 예약할 수 없습니다.')
      if (quantity.gt(allocation.allocatedQty)) throw new ConflictException('예약 수량이 ERP LOT 배정 수량을 초과합니다.')
      const hold = await tx.shipmentHold.findFirst({
        where: { shipmentId: shipment.id, lotNo: allocation.lotNo, status: 'ACTIVE' },
      })
      if (hold) throw new ConflictException('활성 품질 HOLD가 있어 출고 예약을 거부했습니다.')
      const blocking = await tx.shipmentIssueReservation.findFirst({
        where: { allocationId: allocation.id, status: { in: BLOCKING } },
      })
      if (blocking) {
        if (blocking.status === ShipmentIssueReservationStatus.RESERVED && blocking.leaseExpiresAt <= new Date()) {
          await tx.shipmentIssueReservation.update({
            where: { id: blocking.id },
            data: { status: ShipmentIssueReservationStatus.RECONCILIATION_REQUIRED },
          })
          await this.history(tx, blocking.id, 'LEASE_EXPIRED_UNKNOWN_OUTCOME', { type: 'SYSTEM', id: 'lease-monitor' })
          expiredLeaseRecorded = true
          return null
        }
        throw new ConflictException('기존 출고 예약이 착수되었거나 대사 대기 중입니다.')
      }
      const aggregate = await tx.shipmentIssueReservation.aggregate({
        where: { allocationId: allocation.id, status: ShipmentIssueReservationStatus.COMMITTED },
        _sum: { quantity: true },
      })
      const committed = aggregate._sum.quantity || new Prisma.Decimal(0)
      if (committed.plus(quantity).gt(allocation.allocatedQty)) throw new ConflictException('확정 출고 누계가 ERP LOT 배정 수량을 초과합니다.')
      const reservation = await tx.shipmentIssueReservation.create({
        data: {
          allocationId: allocation.id,
          requestId,
          requestPayloadHash,
          reservationToken: randomUUID(),
          quantity,
          uom: normalizedInput.uom,
          status: ShipmentIssueReservationStatus.RESERVED,
          leaseExpiresAt: new Date(Date.now() + LEASE_MS),
        },
      })
      await this.history(tx, reservation.id, 'RESERVED', { type: 'SERVICE', id: 'internal-reservation' }, { requestId })
      return reservation
    })
    if (expiredLeaseRecorded || !result) throw new ConflictException('예약 임대가 만료되어 결과 대사가 필요합니다.')
    return result
  }

  async beginDispatch(requestId: string, reservationToken: string, actor: InternalActor) {
    if (!actor?.id?.trim()) throw new BadRequestException('출고 시작 actor 식별자가 필요합니다.')
    let blocked = false
    const result = await this.transitionWithAllocationLock(requestId, reservationToken, async (tx, reservation) => {
      if (reservation.status === ShipmentIssueReservationStatus.DISPATCH_STARTED) {
        if (reservation.leaseExpiresAt <= new Date()) {
          const updated = await tx.shipmentIssueReservation.update({
            where: { id: reservation.id },
            data: { status: ShipmentIssueReservationStatus.RECONCILIATION_REQUIRED },
          })
          await this.history(tx, updated.id, 'DISPATCH_START_RETRY_AFTER_LEASE_EXPIRED', { type: 'SYSTEM', id: 'lease-monitor' })
          blocked = true
          return updated
        }
        return reservation
      }
      if (reservation.status !== ShipmentIssueReservationStatus.RESERVED) throw new ConflictException('예약이 출고 시작 상태가 아니거나 취소/대사 상태입니다.')
      if (reservation.leaseExpiresAt <= new Date()) {
        const updated = await tx.shipmentIssueReservation.update({
          where: { id: reservation.id }, data: { status: ShipmentIssueReservationStatus.RECONCILIATION_REQUIRED },
        })
        await this.history(tx, updated.id, 'LEASE_EXPIRED_UNKNOWN_OUTCOME', { type: 'SYSTEM', id: 'lease-monitor' })
        blocked = true
        return updated
      }
      const hold = await tx.shipmentHold.findFirst({
        where: { shipmentId: reservation.allocation.shipmentId, lotNo: reservation.allocation.lotNo, status: 'ACTIVE' },
      })
      if (hold) {
        const updated = await tx.shipmentIssueReservation.update({
          where: { id: reservation.id },
          data: { status: ShipmentIssueReservationStatus.CANCELLED, cancelledAt: new Date(), cancellationReason: 'ACTIVE_HOLD_BEFORE_DISPATCH', resolutionEvidenceRef: 'HOLD:' + hold.id },
        })
        await this.history(tx, updated.id, 'CANCELLED_BY_ACTIVE_HOLD', { type: 'SYSTEM', id: 'lease-monitor' }, { holdId: hold.id })
        blocked = true
        return updated
      }
      const updated = await tx.shipmentIssueReservation.update({
        where: { id: reservation.id },
        data: { status: ShipmentIssueReservationStatus.DISPATCH_STARTED, dispatchStartedAt: new Date() },
      })
      await this.history(tx, updated.id, 'DISPATCH_STARTED', actor)
      return updated
    })
    if (blocked) throw new ConflictException('출고 시작 직전에 활성 HOLD 또는 만료가 확인되어 차단했습니다.')
    return result
  }

  async confirm(requestId: string, reservationToken: string, issueReference: string, actor: InternalActor) {
    if (!actor?.id?.trim()) throw new BadRequestException('출고 확정 actor 식별자가 필요합니다.')
    if (!issueReference?.trim()) throw new BadRequestException('ERP 출고 참조가 필요합니다.')
    return this.transitionWithAllocationLock(requestId, reservationToken, async (tx, reservation) => {
      if (reservation.status === ShipmentIssueReservationStatus.COMMITTED) {
        if (reservation.issueReference !== issueReference) throw new ConflictException('확정된 요청 ID에 다른 ERP 출고 참조가 전달되었습니다.')
        return reservation
      }
      if (reservation.status !== ShipmentIssueReservationStatus.DISPATCH_STARTED && reservation.status !== ShipmentIssueReservationStatus.RECONCILIATION_REQUIRED) {
        throw new ConflictException('출고 시작 또는 대사 상태만 확정할 수 있습니다.')
      }
      const updated = await tx.shipmentIssueReservation.update({
        where: { id: reservation.id },
        data: { status: ShipmentIssueReservationStatus.COMMITTED, issueReference, committedAt: new Date() },
      })
      await this.history(tx, updated.id, 'COMMITTED', actor, { issueReference })
      return updated
    })
  }

  async cancel(requestId: string, reservationToken: string, noIssueEvidenceRef: string, actor: InternalActor) {
    if (!actor?.id?.trim()) throw new BadRequestException('예약 취소 actor 식별자가 필요합니다.')
    if (!noIssueEvidenceRef?.trim()) throw new BadRequestException('실물 미이동 및 ERP 미반영 증거 참조가 필요합니다.')
    return this.transitionWithAllocationLock(requestId, reservationToken, async (tx, reservation) => {
      if (reservation.status === ShipmentIssueReservationStatus.CANCELLED || reservation.status === ShipmentIssueReservationStatus.EXPIRED) {
        if (reservation.resolutionEvidenceRef !== noIssueEvidenceRef) throw new ConflictException('취소 재시도 증거가 기존 결과와 다릅니다.')
        return reservation
      }
      if (reservation.status === ShipmentIssueReservationStatus.COMMITTED) throw new ConflictException('확정된 출고를 취소할 수 없습니다.')
      const expired = reservation.leaseExpiresAt <= new Date()
      const updated = await tx.shipmentIssueReservation.update({
        where: { id: reservation.id },
        data: {
          status: expired ? ShipmentIssueReservationStatus.EXPIRED : ShipmentIssueReservationStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: 'POSITIVE_NO_ISSUE_EVIDENCE',
          cancelledBySub: actor.id,
          resolutionEvidenceRef: noIssueEvidenceRef,
        },
      })
      await this.history(tx, updated.id, expired ? 'EXPIRED_WITH_NO_ISSUE_EVIDENCE' : 'CANCELLED_WITH_NO_ISSUE_EVIDENCE', actor, { evidenceRef: noIssueEvidenceRef })
      return updated
    })
  }

  private async transitionWithAllocationLock<T>(
    requestId: string,
    reservationToken: string,
    transition: (tx: Prisma.TransactionClient, reservation: ReservationWithAllocation) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async tx => {
      const reservation = await tx.shipmentIssueReservation.findUnique({
        where: { requestId },
        include: { allocation: { select: { id: true, shipmentId: true, lotNo: true } } },
      })
      if (!reservation || reservation.reservationToken !== reservationToken) throw new NotFoundException('예약을 찾을 수 없거나 token이 올바르지 않습니다.')
      const locked = await this.lockAllocation(tx, reservation.allocationId)
      if (!locked) throw new NotFoundException('출고 LOT 배정을 찾을 수 없습니다.')
      const current = await tx.shipmentIssueReservation.findUnique({
        where: { id: reservation.id },
        include: { allocation: { select: { id: true, shipmentId: true, lotNo: true } } },
      })
      if (!current || current.reservationToken !== reservationToken) throw new NotFoundException('예약을 찾을 수 없습니다.')
      return transition(tx, current)
    })
  }
}
