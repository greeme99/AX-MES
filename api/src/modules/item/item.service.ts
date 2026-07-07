import { Injectable, ConflictException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult } from '@/common/response/paged-result'
import { CreateItemDto } from './dto/create-item.dto'
import { UpdateItemDto } from './dto/update-item.dto'
import { QueryItemDto } from './dto/query-item.dto'
import type { Item, Prisma } from '@prisma/client'

@Injectable()
export class ItemService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 목록 조회 (페이지네이션 + 필터) ────────────
  async findAll(query: QueryItemDto): Promise<PagedResult<Item>> {
    const { page, limit, skip, search, itemType, isActive } = query

    const where: Prisma.ItemWhereInput = {
      ...(itemType  !== undefined && { itemType }),
      ...(isActive  !== undefined && { isActive }),
      ...(search && {
        OR: [
          { itemCode: { contains: search, mode: 'insensitive' } },
          { name:     { contains: search, mode: 'insensitive' } },
          { nameEn:   { contains: search, mode: 'insensitive' } },
        ],
      }),
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.item.findMany({
        where,
        skip,
        take: limit,
        orderBy: { itemCode: 'asc' },
      }),
      this.prisma.item.count({ where }),
    ])

    return new PagedResult(data, total, page, limit)
  }

  // ── 단건 조회 ───────────────────────────────
  async findOne(id: string): Promise<Item> {
    const item = await this.prisma.item.findUnique({
      where: { id },
      include: {
        bomHeaders: {
          where: { isActive: true },
          include: { lines: { include: { componentItem: true }, orderBy: { sequence: 'asc' } } },
        },
        routings: { where: { isActive: true } },
      },
    })
    if (!item) throw new MesNotFoundException('Item', id)
    return item
  }

  // ── 코드로 조회 ─────────────────────────────
  async findByCode(itemCode: string): Promise<Item> {
    const item = await this.prisma.item.findUnique({ where: { itemCode } })
    if (!item) throw new MesNotFoundException('Item', itemCode)
    return item
  }

  // ── 생성 ────────────────────────────────────
  async create(dto: CreateItemDto): Promise<Item> {
    const exists = await this.prisma.item.findUnique({ where: { itemCode: dto.itemCode } })
    if (exists) throw new ConflictException(`품목코드 [${dto.itemCode}] 가 이미 존재합니다.`)

    return this.prisma.item.create({
      data: {
        ...dto,
        unit:     dto.unit     ?? 'EA',
        revision: dto.revision ?? 'A',
      },
    })
  }

  // ── 수정 ────────────────────────────────────
  async update(id: string, dto: UpdateItemDto): Promise<Item> {
    await this.findOne(id)   // 존재 확인

    return this.prisma.item.update({
      where: { id },
      data: dto,
    })
  }

  // ── 소프트 삭제 (비활성화) ───────────────────
  async remove(id: string): Promise<Item> {
    await this.findOne(id)

    // WorkOrder 연결 여부 검사 (연결된 미결 WO가 있으면 삭제 불가)
    const activeWo = await this.prisma.workOrder.count({
      where: {
        itemId: id,
        status: { in: ['PLANNED', 'RELEASED', 'IN_PROGRESS'] },
      },
    })
    if (activeWo > 0) {
      throw new ConflictException(`진행 중인 작업지시(${activeWo}건)가 있어 비활성화할 수 없습니다.`)
    }

    return this.prisma.item.update({
      where: { id },
      data: { isActive: false },
    })
  }
}
