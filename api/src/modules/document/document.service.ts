import {
  Injectable, NotFoundException, BadRequestException,
} from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateDocumentDto, UpdateDocumentDto, QueryDocumentDto } from './document.dto'

@Injectable()
export class DocumentService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── 문서 번호 자동 생성 (DOC-YYYY-NNNN) ──────────────────
  private async nextDocNumber(): Promise<string> {
    const year  = new Date().getFullYear()
    const prefix = `DOC-${year}-`
    const last  = await this.prisma.document.findFirst({
      where:   { docNumber: { startsWith: prefix } },
      orderBy: { docNumber: 'desc' },
    })
    const seq = last
      ? Number(last.docNumber.split('-')[2]) + 1
      : 1
    return `${prefix}${String(seq).padStart(4, '0')}`
  }

  // ─── 목록 조회 ────────────────────────────────────────────
  async findAll(query: QueryDocumentDto) {
    const page  = Number(query.page  ?? 1)
    const limit = Number(query.limit ?? 20)
    const skip  = (page - 1) * limit

    const where: any = {}
    if (query.type)         where.type         = query.type
    if (query.status)       where.status       = query.status
    if (query.workCenterId) where.workCenterId = query.workCenterId
    if (query.itemId)       where.itemId       = query.itemId
    if (query.q)            where.title        = { contains: query.q, mode: 'insensitive' }

    const [docs, total] = await Promise.all([
      this.prisma.document.findMany({
        where, skip, take: limit,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.document.count({ where }),
    ])

    return { data: docs, total, page, limit }
  }

  // ─── 단건 조회 ───────────────────────────────────────────
  async findOne(id: string) {
    const doc = await this.prisma.document.findUnique({ where: { id } })
    if (!doc) throw new NotFoundException(`Document ${id} 없음`)
    return doc
  }

  // ─── 등록 ────────────────────────────────────────────────
  async create(dto: CreateDocumentDto) {
    if (dto.status === 'APPROVED') {
      throw new BadRequestException('문서는 승인 절차를 통해서만 APPROVED 상태가 될 수 있습니다')
    }
    const docNumber = await this.nextDocNumber()
    return this.prisma.document.create({
      data: {
        docNumber,
        title:       dto.title,
        type:        dto.type as any,
        status:      (dto.status as any) ?? 'DRAFT',
        version:     dto.version ?? '1.0',
        description: dto.description,
        workCenterId: dto.workCenterId,
        itemId:       dto.itemId,
        machineId:    dto.machineId,
        authorId:     dto.authorId,
        effectiveAt:  dto.effectiveAt ? new Date(dto.effectiveAt) : undefined,
        expiresAt:    dto.expiresAt   ? new Date(dto.expiresAt)   : undefined,
      },
    })
  }

  // ─── 파일 첨부 업데이트 ──────────────────────────────────
  async attachFile(
    id: string,
    file: { originalname: string; size: number; mimetype: string; path: string },
  ) {
    const doc = await this.findOne(id)
    return this.prisma.document.update({
      where: { id: doc.id },
      data: {
        fileName:     file.originalname,
        fileSize:     file.size,
        fileMimeType: file.mimetype,
        fileUrl:      `/uploads/documents/${file.path.split('/').pop()}`,
        revision:     { increment: 1 },
      },
    })
  }

  // ─── 수정 ────────────────────────────────────────────────
  async update(id: string, dto: UpdateDocumentDto) {
    const current = await this.findOne(id)
    if (dto.status === 'APPROVED' || dto.approvedById !== undefined || dto.approvedAt !== undefined) {
      throw new BadRequestException('승인 상태와 승인자 정보는 검토 승인 절차로만 변경할 수 있습니다')
    }
    if (current.status === 'APPROVED' && dto.status && dto.status !== 'OBSOLETE') {
      throw new BadRequestException('승인 문서는 폐기 처리만 가능합니다')
    }
    return this.prisma.document.update({
      where: { id },
      data: {
        ...dto,
        status:      dto.status      as any,
        approvedAt:  dto.approvedAt  ? new Date(dto.approvedAt)  : undefined,
        effectiveAt: dto.effectiveAt ? new Date(dto.effectiveAt) : undefined,
        expiresAt:   dto.expiresAt   ? new Date(dto.expiresAt)   : undefined,
      },
    })
  }

  // ─── 삭제 (OBSOLETE 처리) ────────────────────────────────
  async obsolete(id: string) {
    await this.findOne(id)
    return this.prisma.document.update({
      where: { id },
      data:  { status: 'OBSOLETE' },
    })
  }

  // ─── 승인 ────────────────────────────────────────────────
  async approve(id: string, approvedById: string) {
    const current = await this.findOne(id)
    if (current.status !== 'REVIEW') {
      throw new BadRequestException(`문서 승인 불가: REVIEW 상태에서만 승인할 수 있습니다. 현재 상태: ${current.status}`)
    }
    if (!approvedById?.trim()) {
      throw new BadRequestException('승인자 정보가 필요합니다')
    }
    return this.prisma.document.update({
      where: { id },
      data: {
        status:      'APPROVED',
        approvedById,
        approvedAt:  new Date(),
      },
    })
  }

  // ─── 요약 (타입별 카운트) ────────────────────────────────
  async summary() {
    const [total, byStatus] = await Promise.all([
      this.prisma.document.count(),
      this.prisma.document.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ])
    const statusMap = Object.fromEntries(
      byStatus.map(r => [r.status, r._count._all])
    )
    return {
      total,
      draft:    statusMap['DRAFT']    ?? 0,
      review:   statusMap['REVIEW']   ?? 0,
      approved: statusMap['APPROVED'] ?? 0,
      obsolete: statusMap['OBSOLETE'] ?? 0,
    }
  }
}
