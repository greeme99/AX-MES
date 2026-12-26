import { createHash } from 'node:crypto'
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '@/prisma/prisma.service'

const EVENT_TYPE = 'com.ax.erp.shipment-instruction.issued.v1'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
type IssuedEnvelope = {
  specversion: '1.0'; id: string; source: string; type: string; time: string
  datacontenttype: 'application/json'
  data: {
    shipmentInstructionId: string; shipmentInstructionNo: string; version: number
    companyCode: string; warehouseCode: string; salesOrderId: string; requestedShipAt: string
    lines: Array<{ lineId: string; salesOrderLineId: string; itemId: string; quantity: string; uom: string; lotPolicy?: 'NONE'|'FIFO'|'FEFO' }>
    customer?: { erpCustomerId: string; mdmPartnerId: string; customerCode: string; customerName: string }
  }
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return '{' + Object.keys(object).sort().map(key => JSON.stringify(key) + ':' + stable(object[key])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}
function requiredText(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() || value.length > max) {
    throw new BadRequestException('출하지시 ' + field + ' 값이 올바르지 않습니다.')
  }
  return value
}
function uuid(value: unknown, field: string): string {
  const text = requiredText(value, field, 36)
  if (!UUID.test(text)) throw new BadRequestException('출하지시 ' + field + '는 UUID여야 합니다.')
  return text.toLowerCase()
}

/**
 * Stores only the authenticated ERP source instruction and its exact version/line keys.
 * A verified customer and MDM item allow MES to create one local Shipment per ERP line.
 * LOT allocation, WMS warehouse UUID, inventory movement and dispatch remain separate.
 */
@Injectable()
export class ShipmentInstructionCorrelationService {
  constructor(private readonly prisma: PrismaService) {}

  private normalize(value: unknown): { event: IssuedEnvelope; hash: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('CloudEvent 형식이 필요합니다.')
    const input = value as Record<string, any>
    if (input.specversion !== '1.0' || input.type !== EVENT_TYPE || input.datacontenttype !== 'application/json') {
      throw new BadRequestException('지원하지 않는 ERP 출하지시 이벤트 계약입니다.')
    }
    const eventId = requiredText(input.id, 'eventId', 200)
    const source = requiredText(input.source, 'source', 200)
    if (!(source === '/domains/erp' || source.startsWith('/domains/erp/'))) throw new BadRequestException('ERP 출하지시 source가 아닙니다.')
    if (typeof input.time !== 'string' || !Number.isFinite(Date.parse(input.time))) throw new BadRequestException('CloudEvent time이 올바르지 않습니다.')
    const raw = input.data
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadRequestException('출하지시 data가 필요합니다.')
    const instructionId = uuid(raw.shipmentInstructionId, 'shipmentInstructionId')
    const salesOrderId = uuid(raw.salesOrderId, 'salesOrderId')
    const number = requiredText(raw.shipmentInstructionNo, 'shipmentInstructionNo', 120)
    if (!Number.isSafeInteger(raw.version) || raw.version < 1) throw new BadRequestException('출하지시 version은 양의 정수여야 합니다.')
    const companyCode = requiredText(raw.companyCode, 'companyCode', 80)
    const warehouseCode = requiredText(raw.warehouseCode, 'warehouseCode', 80)
    const customer = raw.customer === undefined ? undefined : (() => {
      if (!raw.customer || typeof raw.customer !== 'object' || Array.isArray(raw.customer)) throw new BadRequestException('ERP 고객 증거 형식이 올바르지 않습니다.')
      return {
        erpCustomerId: uuid(raw.customer.erpCustomerId, 'erpCustomerId'),
        mdmPartnerId: uuid(raw.customer.mdmPartnerId, 'mdmPartnerId'),
        customerCode: requiredText(raw.customer.customerCode, 'customerCode', 80),
        customerName: requiredText(raw.customer.customerName, 'customerName', 200),
      }
    })()
    if (typeof raw.requestedShipAt !== 'string' || !Number.isFinite(Date.parse(raw.requestedShipAt))) throw new BadRequestException('요청 출하일시가 올바르지 않습니다.')
    if (!Array.isArray(raw.lines) || raw.lines.length < 1 || raw.lines.length > 500) throw new BadRequestException('출하지시 라인은 1~500개여야 합니다.')
    const seen = new Set<string>()
    const lines = raw.lines.map((line: any) => {
      if (!line || typeof line !== 'object' || Array.isArray(line)) throw new BadRequestException('출하지시 라인 형식이 올바르지 않습니다.')
      const lineId = uuid(line.lineId, 'lineId')
      if (seen.has(lineId)) throw new BadRequestException('출하지시 라인 UUID가 중복되었습니다.')
      seen.add(lineId)
      const salesOrderLineId = uuid(line.salesOrderLineId, 'salesOrderLineId')
      const itemId = uuid(line.itemId, 'itemId')
      const uom = requiredText(line.uom, 'UOM', 32)
      if (typeof line.quantity !== 'string') throw new BadRequestException('수량은 Decimal 문자열이어야 합니다.')
      let quantity: Prisma.Decimal
      try { quantity = new Prisma.Decimal(line.quantity) } catch { throw new BadRequestException('출하지시 수량이 올바르지 않습니다.') }
      if (!quantity.isFinite() || quantity.lte(0) || quantity.decimalPlaces() > 3 || quantity.greaterThan('999999999999.999')) {
        throw new BadRequestException('출하지시 수량은 소수 3자리까지의 양수여야 합니다.')
      }
      const lotPolicy = line.lotPolicy
      if (lotPolicy !== undefined && !['NONE', 'FIFO', 'FEFO'].includes(lotPolicy)) throw new BadRequestException('출하지시 LOT 정책 값이 올바르지 않습니다.')
      return { lineId, salesOrderLineId, itemId, quantity: quantity.toFixed(3), uom, ...(lotPolicy ? { lotPolicy } : {}) }
    })
    const event: IssuedEnvelope = {
      specversion: '1.0', id: eventId, source, type: EVENT_TYPE, time: input.time, datacontenttype: 'application/json',
      data: { shipmentInstructionId: instructionId, shipmentInstructionNo: number, version: raw.version, companyCode, warehouseCode, salesOrderId, requestedShipAt: raw.requestedShipAt, lines, ...(customer ? { customer } : {}) },
    }
    const hash = createHash('sha256').update(stable({ type: event.type, source: event.source, data: event.data })).digest('hex')
    return { event, hash }
  }

  private async linkShipments(tx: Prisma.TransactionClient, event: IssuedEnvelope) {
    const data = event.data
    if (!data.customer) return { linkStatus: 'PENDING' as const, shipmentLinks: [] }
    const itemIds = [...new Set(data.lines.map(line => line.itemId))]
    const items = await tx.item.findMany({ where: { mdmItemId: { in: itemIds }, isActive: true }, select: { id: true, mdmItemId: true, unit: true } })
    const byMdmId = new Map(items.map(item => [item.mdmItemId, item]))
    if (data.lines.some(line => !byMdmId.has(line.itemId))) return { linkStatus: 'PENDING' as const, shipmentLinks: [] }
    if (data.lines.some(line => byMdmId.get(line.itemId)!.unit.trim().toUpperCase() !== line.uom.trim().toUpperCase())) {
      throw new ConflictException('MES MDM 품목 단위가 ERP 출하지시와 다릅니다.')
    }
    const shipmentLinks: Array<{ lineId: string; shipmentId: string }> = []
    for (const line of data.lines) {
      const existing = await tx.erpShipmentLineLink.findUnique({ where: { erpLineId: line.lineId } })
      if (existing) {
        if (existing.erpShipmentInstructionId !== data.shipmentInstructionId || existing.erpCustomerId !== data.customer.erpCustomerId ||
            existing.mdmPartnerId !== data.customer.mdmPartnerId || existing.erpItemId !== line.itemId ||
            existing.companyCode !== data.companyCode || existing.warehouseCode !== data.warehouseCode ||
            existing.uom !== line.uom || !existing.quantity.eq(line.quantity)) {
          throw new ConflictException('ERP 출하지시 라인이 이미 다른 MES Shipment에 연결되었습니다.')
        }
        shipmentLinks.push({ lineId: line.lineId, shipmentId: existing.shipmentId })
        continue
      }
      const shipment = await tx.shipment.create({ data: {
        shipmentId: 'SHP-ERP-' + line.lineId, shipDate: new Date(data.requestedShipAt),
        customer: data.customer.customerName, orderId: data.salesOrderId,
        itemId: byMdmId.get(line.itemId)!.id, plannedQty: line.quantity,
      } })
      await tx.erpShipmentLineLink.create({ data: {
        erpLineId: line.lineId, erpShipmentInstructionId: data.shipmentInstructionId,
        erpSalesOrderId: data.salesOrderId, erpCustomerId: data.customer.erpCustomerId,
        mdmPartnerId: data.customer.mdmPartnerId, erpItemId: line.itemId,
        companyCode: data.companyCode, warehouseCode: data.warehouseCode, uom: line.uom,
        quantity: line.quantity, shipmentId: shipment.id,
      } })
      shipmentLinks.push({ lineId: line.lineId, shipmentId: shipment.id })
    }
    return { linkStatus: 'LINKED' as const, shipmentLinks }
  }

  async ingest(input: unknown) {
    const { event, hash } = this.normalize(input)
    const data = event.data
    return this.prisma.$transaction(async tx => {
      await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))::text AS locked', 'erp-instruction:' + data.shipmentInstructionId)
      await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))::text AS locked', 'erp-instruction-event:' + event.id)
      const byEvent = await tx.erpShipmentInstructionCorrelation.findUnique({ where: { eventId: event.id } })
      if (byEvent) {
        if (byEvent.payloadHash !== hash) throw new ConflictException('동일 ERP event ID에 다른 출하지시 payload가 도착했습니다.')
        return { outcome: 'duplicate' as const, correlationId: byEvent.id, version: byEvent.version, ...await this.linkShipments(tx, event) }
      }
      const sameVersion = await tx.erpShipmentInstructionCorrelation.findUnique({
        where: { erpShipmentInstructionId_version: { erpShipmentInstructionId: data.shipmentInstructionId, version: data.version } },
      })
      if (sameVersion) {
        if (sameVersion.payloadHash !== hash) throw new ConflictException('동일 출하지시 version에 변경된 payload가 도착했습니다.')
        return { outcome: 'duplicate' as const, correlationId: sameVersion.id, version: sameVersion.version, ...await this.linkShipments(tx, event) }
      }
      const latest = await tx.erpShipmentInstructionCorrelation.findFirst({
        where: { erpShipmentInstructionId: data.shipmentInstructionId }, orderBy: { version: 'desc' }, select: { version: true },
      })
      if (latest && data.version < latest.version) return { outcome: 'stale' as const, version: latest.version }
      const created = await tx.erpShipmentInstructionCorrelation.create({
        data: {
          erpShipmentInstructionId: data.shipmentInstructionId,
          shipmentInstructionNo: data.shipmentInstructionNo, eventId: event.id, version: data.version,
          companyCode: data.companyCode, warehouseCode: data.warehouseCode, salesOrderId: data.salesOrderId,
          requestedShipAt: new Date(data.requestedShipAt), payloadHash: hash,
          lines: { create: data.lines.map(line => ({
            erpLineId: line.lineId, erpSalesOrderLineId: line.salesOrderLineId, erpItemId: line.itemId,
            quantity: line.quantity, uom: line.uom, lotPolicy: line.lotPolicy ?? null,
          })) },
        },
        include: { lines: true },
      })
      return { outcome: 'created' as const, correlationId: created.id, version: created.version, lineCount: created.lines.length, ...await this.linkShipments(tx, event) }
    })
  }
}
