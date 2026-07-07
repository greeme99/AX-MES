// 감사로그 서비스 — 변경 이력 적재/조회 (MES_DB_ERD TB_AUDIT_LOG)
import { Injectable, Logger } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'

export interface AuditEntry {
  actorId?: string
  actorName?: string
  actionType: string   // CREATE / UPDATE / DELETE / LOGIN
  targetType: string
  targetId?: string
  method: string
  path: string
  afterJson?: unknown
  ipAddress?: string
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name)

  constructor(private readonly prisma: PrismaService) {}

  // 적재 실패가 본 요청을 막지 않도록 fire-and-forget
  record(entry: AuditEntry): void {
    this.prisma.auditLog
      .create({
        data: {
          actorId: entry.actorId,
          actorName: entry.actorName,
          actionType: entry.actionType,
          targetType: entry.targetType,
          targetId: entry.targetId,
          method: entry.method,
          path: entry.path,
          afterJson: entry.afterJson === undefined ? Prisma.JsonNull : (entry.afterJson as Prisma.InputJsonValue),
          ipAddress: entry.ipAddress,
        },
      })
      .catch((err) => this.logger.warn(`감사로그 적재 실패: ${err.message}`))
  }

  async findAll(opts?: { targetType?: string; actorId?: string; page?: number; limit?: number }) {
    const page = opts?.page ?? 1
    const limit = opts?.limit ?? 50
    const where = {
      targetType: opts?.targetType || undefined,
      actorId: opts?.actorId || undefined,
    }
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ])
    return { data, total, page, limit }
  }

  async getSummary() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const [total, last24h, byAction] = await Promise.all([
      this.prisma.auditLog.count(),
      this.prisma.auditLog.count({ where: { createdAt: { gte: since24h } } }),
      this.prisma.auditLog.groupBy({ by: ['actionType'], _count: true }),
    ])
    return {
      total,
      last24h,
      byAction: byAction.map((b) => ({ actionType: b.actionType, count: b._count })),
    }
  }
}
