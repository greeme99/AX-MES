import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'

@Injectable()
export class BomService {
  constructor(private readonly prisma: PrismaService) {}

  // ── BOM 목록 ─────────────────────────────────────────────────
  async listBoms(params: {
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
      where.parentItem = {
        OR: [
          { itemCode: { contains: q, mode: 'insensitive' } },
          { name:     { contains: q, mode: 'insensitive' } },
        ],
      }
    }
    if (itemType) where.parentItem = { ...where.parentItem, itemType }

    const [data, total] = await Promise.all([
      this.prisma.bom.findMany({
        where,
        include: {
          parentItem: { select: { itemCode: true, name: true, itemType: true, unit: true } },
          _count: { select: { lines: true } },
        },
        orderBy: [{ parentItem: { itemCode: 'asc' } }, { version: 'desc' }],
        skip:  (page - 1) * limit,
        take:  limit,
      }),
      this.prisma.bom.count({ where }),
    ])

    return { data, total, page, limit }
  }

  // ── BOM 상세 (라인 포함) ──────────────────────────────────────
  async getBom(id: string) {
    const bom = await this.prisma.bom.findUnique({
      where: { id },
      include: {
        parentItem: { select: { itemCode: true, name: true, itemType: true, unit: true } },
        lines: {
          include: {
            componentItem: {
              select: { itemCode: true, name: true, itemType: true, unit: true },
            },
          },
          orderBy: { sequence: 'asc' },
        },
      },
    })
    if (!bom) throw new NotFoundException(`BOM not found: ${id}`)
    return bom
  }

  // ── 품목의 최신 활성 BOM ──────────────────────────────────────
  async getBomByItem(itemId: string) {
    const bom = await this.prisma.bom.findFirst({
      where: { parentItemId: itemId, isActive: true },
      include: {
        parentItem: { select: { itemCode: true, name: true, itemType: true, unit: true } },
        lines: {
          include: {
            componentItem: { select: { itemCode: true, name: true, itemType: true, unit: true } },
          },
          orderBy: { sequence: 'asc' },
        },
      },
      orderBy: { version: 'desc' },
    })
    if (!bom) throw new NotFoundException(`BOM not found for item: ${itemId}`)
    return bom
  }

  // ── BOM 생성 ──────────────────────────────────────────────────
  async createBom(dto: {
    parentItemId: string
    version?: string
    note?: string
    lines?: Array<{
      sequence: number
      componentItemId: string
      quantity: number
      scrapRate?: number
      note?: string
    }>
  }) {
    const { parentItemId, version = '1', note, lines = [] } = dto

    // 중복 버전 체크
    const existing = await this.prisma.bom.findUnique({
      where: { parentItemId_version: { parentItemId, version } },
    })
    if (existing) throw new BadRequestException(`BOM version ${version} already exists for this item`)

    return this.prisma.bom.create({
      data: {
        parentItemId,
        version,
        note,
        isActive: true,
        lines: {
          create: lines.map(l => ({
            sequence:        l.sequence,
            componentItemId: l.componentItemId,
            quantity:        l.quantity,
            scrapRate:       l.scrapRate ?? 0,
            note:            l.note,
          })),
        },
      },
      include: {
        parentItem: { select: { itemCode: true, name: true } },
        lines: {
          include: {
            componentItem: { select: { itemCode: true, name: true, unit: true } },
          },
          orderBy: { sequence: 'asc' },
        },
      },
    })
  }

  // ── BOM 라인 일괄 교체 (설계 변경) ───────────────────────────
  async updateBomLines(id: string, lines: Array<{
    sequence: number
    componentItemId: string
    quantity: number
    scrapRate?: number
    note?: string
  }>) {
    await this.prisma.$transaction(async tx => {
      // A scanned material issue cites this BOM ID. Replacing its lines would
      // silently rewrite the historical basis of that evidence.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`
      const bom = await tx.bom.findUnique({ where: { id } })
      if (!bom) throw new NotFoundException(`BOM not found: ${id}`)
      const [verified, used] = await Promise.all([
        tx.materialScanProof.count({ where: { bomId: id } }),
        tx.materialScanEvidence.count({ where: { bomId: id } }),
      ])
      if (verified || used) throw new ConflictException('자재 스캔에 사용된 BOM은 수정할 수 없습니다. 새 버전을 등록하세요.')
      await tx.bomLine.deleteMany({ where: { bomId: id } })
      await tx.bomLine.createMany({
        data: lines.map(l => ({
          bomId:           id,
          sequence:        l.sequence,
          componentItemId: l.componentItemId,
          quantity:        l.quantity,
          scrapRate:       l.scrapRate ?? 0,
          note:            l.note,
        })),
      })
    })

    return this.getBom(id)
  }

  // ── BOM 비활성화 ──────────────────────────────────────────────
  async deactivateBom(id: string) {
    const bom = await this.prisma.bom.findUnique({ where: { id } })
    if (!bom) throw new NotFoundException(`BOM not found: ${id}`)
    return this.prisma.bom.update({ where: { id }, data: { isActive: false } })
  }

  // ── BOM 요약 ──────────────────────────────────────────────────
  async getSummary() {
    const [total, active, totalLines] = await Promise.all([
      this.prisma.bom.count(),
      this.prisma.bom.count({ where: { isActive: true } }),
      this.prisma.bomLine.count(),
    ])
    return { total, active, inactive: total - active, totalLines }
  }
}
