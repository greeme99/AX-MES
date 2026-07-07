import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'

@Injectable()
export class RoutingService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Routing 목록 ─────────────────────────────────────────────
  async listRoutings(params: {
    q?: string
    itemType?: string
    activeOnly?: boolean
    page?: number
    limit?: number
  }) {
    const { q, itemType, activeOnly = true, page = 1, limit = 50 } = params

    const where: any = {}
    if (activeOnly) where.isActive = true
    if (q) {
      where.item = {
        OR: [
          { itemCode: { contains: q, mode: 'insensitive' } },
          { name:     { contains: q, mode: 'insensitive' } },
        ],
      }
    }
    if (itemType) where.item = { ...where.item, itemType }

    const [data, total] = await Promise.all([
      this.prisma.routing.findMany({
        where,
        include: {
          item: { select: { itemCode: true, name: true, itemType: true, unit: true } },
          _count: { select: { steps: true } },
        },
        orderBy: [{ item: { itemCode: 'asc' } }, { version: 'desc' }],
        skip:  (page - 1) * limit,
        take:  limit,
      }),
      this.prisma.routing.count({ where }),
    ])

    return { data, total, page, limit }
  }

  // ── Routing 상세 (Steps 포함) ─────────────────────────────────
  async getRouting(id: string) {
    const routing = await this.prisma.routing.findUnique({
      where: { id },
      include: {
        item: { select: { itemCode: true, name: true, itemType: true, unit: true } },
        steps: {
          include: {
            workCenter: { select: { code: true, name: true } },
          },
          orderBy: { sequence: 'asc' },
        },
      },
    })
    if (!routing) throw new NotFoundException(`Routing not found: ${id}`)
    return routing
  }

  // ── 품목의 최신 활성 Routing ──────────────────────────────────
  async getRoutingByItem(itemId: string) {
    const routing = await this.prisma.routing.findFirst({
      where: { itemId, isActive: true },
      include: {
        item: { select: { itemCode: true, name: true, itemType: true, unit: true } },
        steps: {
          include: { workCenter: { select: { code: true, name: true } } },
          orderBy: { sequence: 'asc' },
        },
      },
      orderBy: { version: 'desc' },
    })
    if (!routing) throw new NotFoundException(`Routing not found for item: ${itemId}`)
    return routing
  }

  // ── Routing 생성 ──────────────────────────────────────────────
  async createRouting(dto: {
    itemId: string
    version?: string
    note?: string
    steps?: Array<{
      sequence: number
      operationCode: string
      operationName: string
      workCenterId: string
      standardTimeMin?: number
      setupTimeMin?: number
      isInspection?: boolean
      note?: string
    }>
  }) {
    const { itemId, version = '1', note, steps = [] } = dto

    const existing = await this.prisma.routing.findUnique({
      where: { itemId_version: { itemId, version } },
    })
    if (existing) throw new BadRequestException(`Routing version ${version} already exists for this item`)

    return this.prisma.routing.create({
      data: {
        itemId,
        version,
        note,
        isActive: true,
        steps: {
          create: steps.map(s => ({
            sequence:       s.sequence,
            operationCode:  s.operationCode,
            operationName:  s.operationName,
            workCenterId:   s.workCenterId,
            standardTimeMin: s.standardTimeMin ?? 0,
            setupTimeMin:    s.setupTimeMin    ?? 0,
            isInspection:    s.isInspection    ?? false,
            note:            s.note,
          })),
        },
      },
      include: {
        item:  { select: { itemCode: true, name: true } },
        steps: {
          include: { workCenter: { select: { code: true, name: true } } },
          orderBy: { sequence: 'asc' },
        },
      },
    })
  }

  // ── Routing Steps 일괄 교체 (공정 변경) ─────────────────────
  async updateSteps(id: string, steps: Array<{
    sequence: number
    operationCode: string
    operationName: string
    workCenterId: string
    standardTimeMin?: number
    setupTimeMin?: number
    isInspection?: boolean
    note?: string
  }>) {
    const routing = await this.prisma.routing.findUnique({ where: { id } })
    if (!routing) throw new NotFoundException(`Routing not found: ${id}`)

    await this.prisma.routingStep.deleteMany({ where: { routingId: id } })
    await this.prisma.routingStep.createMany({
      data: steps.map(s => ({
        routingId:       id,
        sequence:        s.sequence,
        operationCode:   s.operationCode,
        operationName:   s.operationName,
        workCenterId:    s.workCenterId,
        standardTimeMin: s.standardTimeMin ?? 0,
        setupTimeMin:    s.setupTimeMin    ?? 0,
        isInspection:    s.isInspection    ?? false,
        note:            s.note,
      })),
    })

    return this.getRouting(id)
  }

  // ── Routing 비활성화 ──────────────────────────────────────────
  async deactivateRouting(id: string) {
    const routing = await this.prisma.routing.findUnique({ where: { id } })
    if (!routing) throw new NotFoundException(`Routing not found: ${id}`)
    return this.prisma.routing.update({ where: { id }, data: { isActive: false } })
  }

  // ── 요약 ──────────────────────────────────────────────────────
  async getSummary() {
    const [total, active, totalSteps, inspectionSteps] = await Promise.all([
      this.prisma.routing.count(),
      this.prisma.routing.count({ where: { isActive: true } }),
      this.prisma.routingStep.count(),
      this.prisma.routingStep.count({ where: { isInspection: true } }),
    ])
    const avgSteps = active > 0
      ? Math.round((totalSteps / active) * 10) / 10
      : 0
    return { total, active, inactive: total - active, totalSteps, avgSteps, inspectionSteps }
  }
}
