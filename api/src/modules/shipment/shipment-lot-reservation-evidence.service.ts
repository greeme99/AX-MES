import { createHash } from 'node:crypto'
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '@/prisma/prisma.service'

const EVENT_TYPE = 'com.ax.erp.shipment-lot-reservation.created.v1'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const MAX_DECIMAL = new Prisma.Decimal('999999999999.999')

function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return '{' + Object.keys(object).sort().map(key => JSON.stringify(key) + ':' + stable(object[key])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}
function record(value: unknown, field: string): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException(field + ' object가 필요합니다.')
  return value as Record<string, any>
}
function text(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() || value.length > max) {
    throw new BadRequestException(field + ' 값이 올바르지 않습니다.')
  }
  return value
}
function uuid(value: unknown, field: string): string {
  const result = text(value, field, 36)
  if (!UUID.test(result)) throw new BadRequestException(field + '는 UUID여야 합니다.')
  return result.toLowerCase()
}
function decimal(value: unknown, field: string): Prisma.Decimal {
  if (typeof value !== 'string') throw new BadRequestException(field + '는 Decimal 문자열이어야 합니다.')
  let result: Prisma.Decimal
  try { result = new Prisma.Decimal(value) } catch { throw new BadRequestException(field + ' 수량이 올바르지 않습니다.') }
  if (!result.isFinite() || result.lte(0) || result.decimalPlaces() > 3 || result.gt(MAX_DECIMAL)) {
    throw new BadRequestException(field + ' 수량은 소수 3자리까지의 양수여야 합니다.')
  }
  return result
}

type Allocation = {
  allocationId: string; lotId: string; lotNo: string; allocationOrder: number; reservedQty: string
}
type Evidence = {
  id: string; source: string; type: string; time: string; specversion: '1.0'; datacontenttype: 'application/json'
  data: {
    shipmentInstructionId: string; shipmentInstructionVersion: number; shipmentInstructionLineId: string
    reservationId: string; requestId: string; itemId: string; companyCode: string; warehouseId: string
    mesShipmentId?: string
    warehouseCode: string; uom: string; requestedQty: string; allocations: Allocation[]
  }
}
type Normalized = { event: Evidence; rawEnvelope: Prisma.InputJsonValue; hash: string; quantityMismatch: boolean }

/** A durable source-evidence inbox only; never writes Shipment, stock, local reservation or dispatch state. */
@Injectable()
export class ShipmentLotReservationEvidenceService {
  constructor(private readonly prisma: PrismaService) {}

  private normalize(input: unknown): Normalized {
    const raw = record(input, 'CloudEvent')
    if (raw.specversion !== '1.0' || raw.type !== EVENT_TYPE || raw.datacontenttype !== 'application/json') {
      throw new BadRequestException('지원하지 않는 ERP LOT 예약 이벤트 계약입니다.')
    }
    const id = uuid(raw.id, 'eventId')
    const source = text(raw.source, 'source', 200)
    if (source !== '/domains/erp') throw new BadRequestException('ERP reservation source가 아닙니다.')
    if (typeof raw.time !== 'string' || !Number.isFinite(Date.parse(raw.time))) throw new BadRequestException('CloudEvent time이 올바르지 않습니다.')
    const data = record(raw.data, 'data')
    const shipmentInstructionId = uuid(data.shipmentInstructionId, 'shipmentInstructionId')
    if (!Number.isSafeInteger(data.shipmentInstructionVersion) || data.shipmentInstructionVersion < 1) {
      throw new BadRequestException('shipmentInstructionVersion은 양의 정수여야 합니다.')
    }
    const shipmentInstructionLineId = uuid(data.shipmentInstructionLineId, 'shipmentInstructionLineId')
    const reservationId = uuid(data.reservationId, 'reservationId')
    const requestId = uuid(data.requestId, 'requestId')
    const mesShipmentId = data.mesShipmentId === undefined ? undefined : text(data.mesShipmentId, 'mesShipmentId', 200)
    const itemId = uuid(data.itemId, 'itemId')
    const companyCode = text(data.companyCode, 'companyCode', 80)
    const warehouseId = uuid(data.warehouseId, 'warehouseId')
    const warehouseCode = text(data.warehouseCode, 'warehouseCode', 80)
    const uom = text(data.uom, 'uom', 32)
    const requestedQty = decimal(data.requestedQty, 'requestedQty')
    if (!Array.isArray(data.allocations) || data.allocations.length < 1 || data.allocations.length > 500) {
      throw new BadRequestException('LOT allocations는 1~500개여야 합니다.')
    }
    const allocationIds = new Set<string>()
    const lotIds = new Set<string>()
    const lotNos = new Set<string>()
    const allocationOrders = new Set<number>()
    const allocations = data.allocations.map((value: unknown, index: number): Allocation => {
      const allocation = record(value, 'allocation')
      const allocationId = uuid(allocation.allocationId, 'allocationId')
      const lotId = uuid(allocation.lotId, 'lotId')
      const lotNo = text(allocation.lotNo, 'lotNo', 120)
      const allocationOrder = allocation.allocationOrder
      if (!Number.isSafeInteger(allocationOrder) || allocationOrder < 1) throw new BadRequestException('allocationOrder가 올바르지 않습니다.')
      const reservedQty = decimal(allocation.reservedQty, 'reservedQty').toFixed(3)
      if (allocationIds.has(allocationId) || lotIds.has(lotId) || lotNos.has(lotNo) || allocationOrders.has(allocationOrder)) {
        throw new BadRequestException('allocation/LOT 식별자는 중복될 수 없습니다.')
      }
      allocationIds.add(allocationId)
      lotIds.add(lotId)
      lotNos.add(lotNo)
      allocationOrders.add(allocationOrder)
      if (allocationOrder !== index + 1) throw new BadRequestException('allocationOrder는 1부터 연속된 순서여야 합니다.')
      return { allocationId, lotId, lotNo, allocationOrder, reservedQty }
    })
    const sum = allocations.reduce((total, allocation) => total.plus(allocation.reservedQty), new Prisma.Decimal(0))
    const event: Evidence = {
      specversion: '1.0', id, source, type: EVENT_TYPE, time: raw.time, datacontenttype: 'application/json',
      data: {
        shipmentInstructionId, shipmentInstructionVersion: data.shipmentInstructionVersion, shipmentInstructionLineId,
        reservationId, requestId, itemId, companyCode, warehouseId, warehouseCode, uom,
        ...(mesShipmentId ? { mesShipmentId } : {}),
        requestedQty: requestedQty.toFixed(3), allocations,
      },
    }
    return {
      event,
      rawEnvelope: raw as Prisma.InputJsonValue,
      hash: createHash('sha256').update(stable(raw)).digest('hex'),
      quantityMismatch: !sum.eq(requestedQty),
    }
  }

  private async assess(tx: Prisma.TransactionClient, value: Normalized) {
    const { data } = value.event
    if (value.quantityMismatch) {
      return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'ALLOCATION_SUM_DIFFERS_FROM_RESERVATION' }
    }
    const correlation = await tx.erpShipmentInstructionCorrelation.findUnique({
      where: {
        erpShipmentInstructionId_version: {
          erpShipmentInstructionId: data.shipmentInstructionId,
          version: data.shipmentInstructionVersion,
        },
      },
      include: { lines: { where: { erpLineId: data.shipmentInstructionLineId } } },
    })
    if (!correlation) return { status: 'PENDING', pendingReason: 'ERP_INSTRUCTION_VERSION_NOT_RECEIVED' }
    if (correlation.companyCode !== data.companyCode || correlation.warehouseCode !== data.warehouseCode) {
      return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'INSTRUCTION_COMPANY_OR_WAREHOUSE_CODE_MISMATCH' }
    }
    const line = correlation.lines[0]
    if (!line) return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'INSTRUCTION_LINE_NOT_FOUND_IN_VERSION' }
    if (line.erpItemId !== data.itemId || line.uom.trim().toUpperCase() !== data.uom.trim().toUpperCase()) {
      return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'INSTRUCTION_ITEM_OR_UOM_MISMATCH' }
    }
    if (new Prisma.Decimal(data.requestedQty).gt(line.quantity)) {
      return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'RESERVATION_EXCEEDS_INSTRUCTION_LINE_QTY' }
    }
    if (!data.mesShipmentId) return { status: 'PENDING', pendingReason: 'MES_SHIPMENT_ID_NOT_RECEIVED' }
    const link = await tx.erpShipmentLineLink.findUnique({ where: { erpLineId: data.shipmentInstructionLineId } })
    if (!link) return { status: 'PENDING', pendingReason: 'MES_SHIPMENT_LINK_NOT_CREATED' }
    if (link.shipmentId !== data.mesShipmentId || link.erpShipmentInstructionId !== data.shipmentInstructionId ||
        link.erpItemId !== data.itemId || link.companyCode !== data.companyCode ||
        link.warehouseCode !== data.warehouseCode || link.uom.trim().toUpperCase() !== data.uom.trim().toUpperCase() ||
        new Prisma.Decimal(data.requestedQty).gt(link.quantity)) {
      return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'MES_SHIPMENT_LINK_MISMATCH' }
    }
    const item = await tx.item.findFirst({ where: { mdmItemId: data.itemId, isActive: true }, select: { id: true, unit: true } })
    if (!item) return { status: 'PENDING', pendingReason: 'MES_MDM_ITEM_UUID_PROJECTION_NOT_FOUND' }
    if (item.unit.trim().toUpperCase() !== data.uom.trim().toUpperCase()) {
      return { status: 'RECONCILIATION_REQUIRED', pendingReason: 'MES_MDM_ITEM_UOM_MISMATCH' }
    }
    // The WMS canonical warehouse UUID projection and physical dispatch are still absent.
    return { status: 'PENDING', pendingReason: 'WMS_WAREHOUSE_UUID_PROJECTION_UNCONFIRMED' }
  }

  async ingest(input: unknown) {
    const value = this.normalize(input)
    const data = value.event.data
    return this.prisma.$transaction(async tx => {
      await tx.$queryRawUnsafe(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))::text AS locked',
        'erp-reservation-event:' + value.event.id,
      )
      await tx.$queryRawUnsafe(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))::text AS locked',
        'erp-reservation-id:' + data.reservationId,
      )
      const byEvent = await tx.erpShipmentLotReservationEvidence.findUnique({ where: { eventId: value.event.id } })
      if (byEvent) {
        if (byEvent.payloadHash !== value.hash) throw new ConflictException('동일 ERP event ID에 다른 reservation evidence payload가 도착했습니다.')
        return { outcome: 'duplicate' as const, inboxId: byEvent.id, status: byEvent.status, reason: byEvent.pendingReason }
      }
      const byReservation = await tx.erpShipmentLotReservationEvidence.findUnique({ where: { erpReservationId: data.reservationId } })
      if (byReservation) {
        if (byReservation.payloadHash !== value.hash) throw new ConflictException('동일 ERP reservation UUID에 다른 payload가 도착했습니다.')
        return { outcome: 'duplicate' as const, inboxId: byReservation.id, status: byReservation.status, reason: byReservation.pendingReason }
      }
      const assessment = await this.assess(tx, value)
      const row = await tx.erpShipmentLotReservationEvidence.create({
        data: {
          eventId: value.event.id,
          erpReservationId: data.reservationId,
          mesShipmentId: data.mesShipmentId ?? null,
          erpShipmentInstructionId: data.shipmentInstructionId,
          shipmentInstructionVersion: data.shipmentInstructionVersion,
          erpShipmentInstructionLineId: data.shipmentInstructionLineId,
          erpItemId: data.itemId,
          companyCode: data.companyCode,
          erpWarehouseId: data.warehouseId,
          warehouseCode: data.warehouseCode,
          uom: data.uom,
          requestedQty: new Prisma.Decimal(data.requestedQty),
          payloadHash: value.hash,
          envelope: value.rawEnvelope,
          status: assessment.status,
          pendingReason: assessment.pendingReason,
        },
      })
      return {
        outcome: 'recorded' as const, inboxId: row.id, eventId: row.eventId, reservationId: row.erpReservationId,
        status: row.status, reason: row.pendingReason, instructionVersion: row.shipmentInstructionVersion,
      }
    })
  }

  async reconcilePendingForInstruction(instructionId: string) {
    const id = uuid(instructionId, 'shipmentInstructionId')
    const rows = await this.prisma.erpShipmentLotReservationEvidence.findMany({
      where: { erpShipmentInstructionId: id, status: 'PENDING' },
    })
    for (const row of rows) {
      const value = this.normalize(row.envelope)
      const assessment = await this.prisma.$transaction(tx => this.assess(tx, value))
      await this.prisma.erpShipmentLotReservationEvidence.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data: { status: assessment.status, pendingReason: assessment.pendingReason },
      })
    }
  }
}
