import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { createHash, randomBytes } from 'node:crypto'
import { PrismaService } from '../../prisma/prisma.service'
import { VerifyMaterialScanDto } from './dto/verify-material-scan.dto'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type WmsLot = { id: string; companyCode: string; warehouseId: string; itemId: string; lotNo: string; expiresAt: string | null }
type WmsStock = { warehouseId: string; itemId: string; lotNo: string; uom: string; available: string | number }
type Evidence = { workOrderId: string; materialId: string; inputId?: string; actualQty: Prisma.Decimal; lotNo?: string | null }

@Injectable()
export class MaterialScanGateService {
  constructor(private readonly prisma: PrismaService) {}

  required() { return process.env.MES_MATERIAL_SCAN_GATE === 'required' }
  status() { return { required: this.required(), labelFormat: 'AX1|MAT|P01|WMS_LOT_UUID', source: 'WMS_LOT_AND_STOCK_READ' } }

  private configuration() {
    const base = process.env.WMS_API_URL?.trim()
    const token = process.env.WMS_BEARER_TOKEN?.trim()
    const warehouseId = process.env.WMS_WAREHOUSE_ID?.trim()
    const companyCode = process.env.WMS_COMPANY_CODE?.trim()
    const plantCode = process.env.MES_PILOT_PLANT_CODE?.trim() ?? 'P01'
    if (!base || !token || !warehouseId || !uuid.test(warehouseId) || !companyCode || !/^[A-Z0-9_-]{2,20}$/.test(plantCode)) {
      throw new ServiceUnavailableException('WMS LOT 검증 설정이 완전하지 않아 실투입을 차단합니다.')
    }
    let url: URL
    try { url = new URL(base) } catch { throw new ServiceUnavailableException('WMS 주소 설정이 잘못됐습니다.') }
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(process.env.NODE_ENV === 'test' && url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)))) {
      throw new ServiceUnavailableException('WMS 주소는 허용된 HTTPS 원천이어야 합니다.')
    }
    return { url, token, warehouseId, companyCode, plantCode }
  }

  private async readWms<T>(url: URL, token: string): Promise<T[]> {
    try {
      const response = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) })
      if (!response.ok) throw new ServiceUnavailableException('WMS 원천 조회가 실패해 실투입을 차단합니다.')
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || (body as { success?: unknown }).success !== true || !Array.isArray((body as { data?: unknown }).data)) {
        throw new ServiceUnavailableException('WMS 응답 형식이 잘못돼 실투입을 차단합니다.')
      }
      return (body as { data: T[] }).data
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error
      throw new ServiceUnavailableException('WMS 원천에 연결할 수 없어 실투입을 차단합니다.')
    }
  }

  private async currentBom(db: Prisma.TransactionClient | PrismaService, workOrderId: string, materialId: string) {
    const wo = await db.workOrder.findUnique({ where: { id: workOrderId }, select: { id: true, itemId: true, status: true } })
    if (!wo) throw new NotFoundException('작업지시를 찾을 수 없습니다.')
    if (!['RELEASED', 'IN_PROGRESS'].includes(wo.status)) throw new ConflictException('실투입 가능한 작업지시 상태가 아닙니다.')
    const now = new Date()
    const boms = await db.bom.findMany({ where: { parentItemId: wo.itemId, isActive: true, effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, select: { id: true, lines: { select: { componentItemId: true } } }, take: 2 })
    if (boms.length !== 1) throw new ConflictException('현재 유효한 BOM이 정확히 하나가 아니어서 실투입을 차단합니다.')
    if (!boms[0].lines.some(line => line.componentItemId === materialId)) throw new ConflictException('스캔 자재가 현재 BOM 구성품과 일치하지 않습니다.')
    return boms[0].id
  }

  async verify(dto: VerifyMaterialScanDto, actorSub: string) {
    if (!this.required()) throw new ConflictException('자재 스캔 게이트가 활성화되지 않았습니다.')
    const config = this.configuration()
    const parts = dto.label.trim().split('|')
    if (parts.length !== 4 || parts[0] !== 'AX1' || parts[1] !== 'MAT' || parts[2] !== config.plantCode || !uuid.test(parts[3])) {
      throw new BadRequestException('자재 라벨 타입·사업장·WMS LOT ID를 확인하세요.')
    }
    const qty = new Prisma.Decimal(dto.actualQty)
    if (!Number.isFinite(dto.actualQty) || qty.lte(0) || qty.decimalPlaces() > 6 || qty.gt('999999999.999999')) throw new BadRequestException('실투입량은 허용 범위의 양수여야 합니다.')
    const item = await this.prisma.item.findUnique({ where: { id: dto.materialId }, select: { mdmItemId: true, isActive: true, unit: true } })
    if (!item?.isActive || !item.mdmItemId || !uuid.test(item.mdmItemId)) throw new ConflictException('자재의 활성 MDM 품목 ID가 필요합니다.')
    const bomId = await this.currentBom(this.prisma, dto.workOrderId, dto.materialId)
    if (dto.inputId) {
      const input = await this.prisma.materialInput.findUnique({ where: { id: dto.inputId }, select: { workOrderId: true, materialId: true } })
      if (!input || input.workOrderId !== dto.workOrderId || input.materialId !== dto.materialId) throw new BadRequestException('수정 대상 자재투입이 작업지시·품목과 일치하지 않습니다.')
    }
    const lotsUrl = new URL('/api/v1/lots', config.url)
    lotsUrl.searchParams.set('warehouseId', config.warehouseId)
    lotsUrl.searchParams.set('itemId', item.mdmItemId)
    const lots = await this.readWms<WmsLot>(lotsUrl, config.token)
    const lot = lots.find(row => row.id === parts[3])
    if (!lot || lot.companyCode !== config.companyCode || lot.warehouseId !== config.warehouseId || lot.itemId !== item.mdmItemId || !lot.lotNo?.trim()) {
      throw new ConflictException('WMS 원천 LOT가 사업장·창고·품목과 일치하지 않습니다.')
    }
    if (lot.expiresAt) {
      const expiry = new Date(lot.expiresAt)
      if (!Number.isFinite(expiry.getTime())) throw new ServiceUnavailableException('WMS LOT 유효기간 형식이 잘못됐습니다.')
      if (expiry <= new Date()) throw new ConflictException('유효기간이 지난 자재 LOT입니다.')
    }
    const stockUrl = new URL('/api/v1/stock', config.url)
    stockUrl.searchParams.set('warehouseId', config.warehouseId)
    stockUrl.searchParams.set('itemId', item.mdmItemId)
    const stocks = await this.readWms<WmsStock>(stockUrl, config.token)
    let available = new Prisma.Decimal(0)
    for (const row of stocks) {
      if (row.warehouseId !== config.warehouseId || row.itemId !== item.mdmItemId || row.lotNo !== lot.lotNo) continue
      if (row.uom !== item.unit) throw new ConflictException('WMS 자재 단위가 MES 품목 단위와 다릅니다.')
      try { available = available.add(new Prisma.Decimal(row.available)) }
      catch { throw new ServiceUnavailableException('WMS 가용 수량 형식이 잘못됐습니다.') }
    }
    if (available.lt(qty)) throw new ConflictException('WMS 조회 시점의 LOT 가용 수량이 부족합니다.')
    const proof = randomBytes(32).toString('base64url')
    await this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${bomId}))`
      if (await this.currentBom(tx, dto.workOrderId, dto.materialId) !== bomId) {
        throw new ConflictException('BOM 기준이 바뀌었습니다. 자재를 다시 스캔하세요.')
      }
      await tx.materialScanProof.create({ data: {
        tokenHash: createHash('sha256').update(proof).digest('hex'), actorSub, workOrderId: dto.workOrderId,
        materialId: dto.materialId, inputId: dto.inputId, bomId, warehouseId: config.warehouseId,
        wmsLotId: lot.id, lotNo: lot.lotNo, actualQty: qty, expiresAt: new Date(Date.now() + 60_000),
      } })
    })
    return { proof, expiresInSeconds: 60, workOrderId: dto.workOrderId, materialId: dto.materialId,
      inputId: dto.inputId ?? null, wmsLotId: lot.id, lotNo: lot.lotNo, bomId, availableAtCheck: available.toString(),
      basis: 'WMS_READ_ONLY_SNAPSHOT' as const }
  }

  async claim(tx: Prisma.TransactionClient, token: string | undefined, actorSub: string, expected: Evidence) {
    if (!token) throw new BadRequestException('자재 LOT 스캔 증명이 필요합니다.')
    const config = this.configuration()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    const proof = await tx.materialScanProof.findUnique({ where: { tokenHash } })
    if (!proof || proof.actorSub !== actorSub || proof.workOrderId !== expected.workOrderId ||
      proof.materialId !== expected.materialId || (proof.inputId ?? null) !== (expected.inputId ?? null) ||
      !proof.actualQty.eq(expected.actualQty) || proof.warehouseId !== config.warehouseId ||
      (expected.lotNo && proof.lotNo !== expected.lotNo)) {
      throw new BadRequestException('스캔 증명이 저장 대상·수량·LOT와 일치하지 않습니다.')
    }
    const bomId = await this.currentBom(tx, expected.workOrderId, expected.materialId)
    if (bomId !== proof.bomId) throw new ConflictException('BOM 기준이 바뀌었습니다. 자재를 다시 스캔하세요.')
    const claimed = await tx.materialScanProof.updateMany({ where: { tokenHash, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } })
    if (claimed.count !== 1) throw new ConflictException('스캔 증명이 만료되었거나 이미 사용됐습니다.')
    return proof
  }
}
