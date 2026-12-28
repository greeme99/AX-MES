import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { Prisma } from '@prisma/client'
import { PagedResult } from '../../common/response/paged-result'
import { CreateMaterialInputDto } from './dto/create-material-input.dto'
import { UpdateMaterialInputDto } from './dto/update-material-input.dto'

const MATERIAL_SELECT = {
  id: true,
  lotNo: true,
  plannedQty: true,
  actualQty: true,
  inputAt: true,
  operatorId: true,
  workOrderId: true,
  material: {
    select: {
      id: true,
      itemCode: true,
      name: true,
      unit: true,
    },
  },
  workOrder: {
    select: {
      id: true,
      woNumber: true,
      status: true,
      item: { select: { itemCode: true, name: true } },
    },
  },
} as const

// Material quantities use Decimal(15,6). Reject out-of-scale values before
// PostgreSQL silently rounds a positive planned quantity to zero.
function materialQuantity(value: unknown, positive = false): Prisma.Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BadRequestException('유효한 자재 수량을 입력하세요.')
  }
  const q = new Prisma.Decimal(value)
  if (q.lt(0) || (positive && q.lte(0)) || q.decimalPlaces() > 6 || q.gt('999999999.999999')) {
    throw new BadRequestException('자재 수량은 계획 양수/실투입 0 이상, 소수점 이하 최대 6자리 및 허용 범위여야 합니다.')
  }
  return q
}

@Injectable()
export class MaterialInputService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 목록 조회 ─────────────────────────────────────────────────
  async findAll(workOrderId?: string) {
    const inputs = await this.prisma.materialInput.findMany({
      where: workOrderId ? { workOrderId } : undefined,
      select: MATERIAL_SELECT,
      orderBy: [{ workOrderId: 'asc' }, { inputAt: 'asc' }],
    })
    return inputs.map(this._format)
  }

  // ── 단건 조회 ─────────────────────────────────────────────────
  async findOne(id: string) {
    const input = await this.prisma.materialInput.findUnique({
      where: { id },
      select: MATERIAL_SELECT,
    })
    if (!input) throw new NotFoundException(`MaterialInput ${id} not found`)
    return this._format(input)
  }

  // Current MES input records only: exact item + LOT, actual quantity > 0.
  // This is not an immutable genealogy or a warehouse LOT allocation.
  async traceLot(itemId: string, lotNo: string, page = 1, limit = 50) {
    const item = itemId?.trim()
    const lot = lotNo?.trim()
    if (!item || item.length > 128 || !lot || lot.length > 128) {
      throw new BadRequestException('품목 ID와 정확한 자재 LOT 번호가 필요합니다.')
    }
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 || !Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException('page는 양의 정수, limit은 1~50이어야 합니다.')
    }
    const where: Prisma.MaterialInputWhereInput = { materialId: item, lotNo: lot, actualQty: { gt: 0 } }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.materialInput.findMany({ where, select: MATERIAL_SELECT, orderBy: [{ workOrderId: 'asc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
      this.prisma.materialInput.count({ where }),
    ])
    return new PagedResult(rows.map(row => this._format(row)), total, page, limit)
  }

  // Advisory comparison only: WorkOrder has no frozen BOM/version reference.
  // Never treat this as a release, kitting, quality or inventory gate.
  async bomReference(workOrderId: string) {
    if (!workOrderId?.trim() || workOrderId.length > 128) throw new BadRequestException('작업지시 ID가 필요합니다.')
    const wo = await this.prisma.workOrder.findUnique({ where: { id: workOrderId }, select: { id: true, woNumber: true, itemId: true } })
    if (!wo) throw new NotFoundException(`WorkOrder ${workOrderId} not found`)
    const asOf = new Date()
    const candidates = await this.prisma.bom.findMany({
      where: { parentItemId: wo.itemId, isActive: true, effectiveFrom: { lte: asOf }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: asOf } }] },
      select: { id: true, version: true, effectiveFrom: true, effectiveTo: true, lines: { select: { componentItemId: true, componentItem: { select: { id: true, itemCode: true, name: true, unit: true } } } } },
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'asc' }], take: 2,
    })
    const base = { workOrderId: wo.id, woNumber: wo.woNumber, asOf, basis: 'CURRENT_EFFECTIVE_BOM_REFERENCE' as const }
    if (candidates.length !== 1) return { ...base, status: candidates.length ? 'AMBIGUOUS_REFERENCE' as const : 'NO_REFERENCE' as const, reference: null, recorded: [], notInReference: [], notRecorded: [] }

    const bom = candidates[0]
    const grouped = await this.prisma.materialInput.groupBy({ by: ['materialId'], where: { workOrderId, actualQty: { gt: 0 } }, _count: { _all: true } })
    const recordedIds = grouped.map(row => row.materialId)
    const recordedItems = await this.prisma.item.findMany({ where: { id: { in: recordedIds } }, select: { id: true, itemCode: true, name: true, unit: true } })
    const names = new Map(recordedItems.map(item => [item.id, item]))
    const expected = new Map(bom.lines.map(line => [line.componentItemId, line.componentItem]))
    const recorded = grouped.map(row => ({ ...(names.get(row.materialId) ?? { id: row.materialId, itemCode: row.materialId, name: '', unit: '' }), recordCount: row._count._all }))
      .sort((a, b) => a.itemCode.localeCompare(b.itemCode))
    return {
      ...base, status: 'COMPARABLE' as const,
      reference: { id: bom.id, version: bom.version, effectiveFrom: bom.effectiveFrom, effectiveTo: bom.effectiveTo },
      recorded,
      notInReference: recorded.filter(row => !expected.has(row.id)),
      notRecorded: [...expected.values()].filter(item => !recordedIds.includes(item.id)).sort((a, b) => a.itemCode.localeCompare(b.itemCode)),
    }
  }

  // ── WO별 Full-kitting 달성률 ──────────────────────────────────
  async getKittingStatus(workOrderId: string) {
    const inputs = await this.prisma.materialInput.findMany({
      where: { workOrderId },
      select: {
        plannedQty: true,
        actualQty: true,
        material: { select: { itemCode: true, name: true, unit: true } },
      },
    })

    if (inputs.length === 0) {
      return { workOrderId, total: 0, kitted: 0, rate: 0, items: [] }
    }

    const items = inputs.map((i) => {
      const planned = Number(i.plannedQty)
      const actual  = Number(i.actualQty)
      const isKitted = planned > 0 && actual >= planned
      return {
        itemCode: i.material.itemCode,
        itemName: i.material.name,
        unit: i.material.unit,
        plannedQty: planned,
        actualQty: actual,
        isKitted,
        rate: planned > 0 ? Math.min(100, Math.round((actual / planned) * 100)) : 0,
      }
    })

    const total  = items.length
    const kitted = items.filter((i) => i.isKitted).length
    const rate   = Math.round((kitted / total) * 100)

    return { workOrderId, total, kitted, rate, items }
  }

  // ── 생성 ─────────────────────────────────────────────────────
  async create(dto: CreateMaterialInputDto) {
    const plannedQty = materialQuantity(dto.plannedQty, true)
    const actualQty = materialQuantity(dto.actualQty === undefined ? 0 : dto.actualQty)
    // WO 존재 확인
    const wo = await this.prisma.workOrder.findUnique({ where: { id: dto.workOrderId }, select: { id: true } })
    if (!wo) throw new NotFoundException(`WorkOrder ${dto.workOrderId} not found`)

    // 자재 존재 확인
    const item = await this.prisma.item.findUnique({ where: { id: dto.materialId }, select: { id: true } })
    if (!item) throw new NotFoundException(`Item ${dto.materialId} not found`)

    const input = await this.prisma.materialInput.create({
      data: {
        workOrderId: dto.workOrderId,
        materialId:  dto.materialId,
        lotNo:       dto.lotNo,
        plannedQty,
        actualQty,
        inputAt:     actualQty.gt(0) ? new Date() : null,
        operatorId:  dto.operatorId,
      },
      select: MATERIAL_SELECT,
    })
    return this._format(input)
  }

  // ── 수정 (실투입량 업데이트) ──────────────────────────────────
  async update(id: string, dto: UpdateMaterialInputDto) {
    const actualQty = dto.actualQty === undefined ? undefined : materialQuantity(dto.actualQty)
    await this.findOne(id) // 존재 확인
    const input = await this.prisma.materialInput.update({
      where: { id },
      data: {
        ...(actualQty !== undefined && { actualQty, inputAt: actualQty.gt(0) ? new Date() : null }),
        ...(dto.lotNo     !== undefined && { lotNo: dto.lotNo }),
        ...(dto.operatorId !== undefined && { operatorId: dto.operatorId }),
      },
      select: MATERIAL_SELECT,
    })
    return this._format(input)
  }

  // ── 삭제 ─────────────────────────────────────────────────────
  async remove(id: string) {
    await this.findOne(id)
    await this.prisma.materialInput.delete({ where: { id } })
    return { id }
  }

  // ── 내부 포맷터 ───────────────────────────────────────────────
  private _format(input: any) {
    const planned = Number(input.plannedQty)
    const actual  = Number(input.actualQty)
    return {
      id:          input.id,
      workOrderId: input.workOrderId,
      lotNo:       input.lotNo,
      plannedQty:  planned,
      actualQty:   actual,
      inputAt:     input.inputAt,
      operatorId:  input.operatorId,
      isKitted:    planned > 0 && actual >= planned,
      kittingRate: planned > 0 ? Math.min(100, Math.round((actual / planned) * 100)) : 0,
      material:    input.material,
      workOrder:   input.workOrder,
    }
  }
}
