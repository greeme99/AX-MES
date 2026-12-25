import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { CODE_MASTER_DOMAINS, CreateCodeMasterDto, UpdateCodeMasterDto } from './code-master.dto'
type Actor = { id: string; name: string }
const date = (value?: string | null) => value == null ? null : new Date(value)
@Injectable()
export class CodeMasterService {
  constructor(private readonly prisma: PrismaService) {}
  private domain(key: string) { if (!CODE_MASTER_DOMAINS.includes(key as typeof CODE_MASTER_DOMAINS[number])) throw new BadRequestException('지원하지 않는 코드 도메인입니다.') }
  private dates(from?: string | null, to?: string | null) { if (from && to && new Date(to).getTime() < new Date(from).getTime()) throw new BadRequestException('종료일은 시작일보다 빠를 수 없습니다.') }
  list(domainKey?: string, includeInactive = false) { if (domainKey) this.domain(domainKey); return this.prisma.codeMasterEntry.findMany({ where: { ...(domainKey ? { domainKey } : {}), ...(includeInactive ? {} : { isActive: true }) }, orderBy: [{ domainKey: 'asc' }, { sortOrder: 'asc' }, { code: 'asc' }] }) }
  async get(id: string) { const row = await this.prisma.codeMasterEntry.findUnique({ where: { id } }); if (!row) throw new NotFoundException('코드 항목을 찾을 수 없습니다.'); return row }
  async history(id: string) { await this.get(id); return this.prisma.codeMasterHistory.findMany({ where: { entryId: id }, orderBy: { createdAt: 'asc' } }) }
  async create(dto: CreateCodeMasterDto, actor: Actor) {
    this.domain(dto.domainKey); this.dates(dto.effectiveFrom, dto.effectiveTo)
    try { return await this.prisma.$transaction(async tx => {
      const row = await tx.codeMasterEntry.create({ data: { domainKey: dto.domainKey, code: dto.code, name: dto.name.trim(), description: dto.description?.trim() || null, sortOrder: dto.sortOrder ?? 0, effectiveFrom: date(dto.effectiveFrom), effectiveTo: date(dto.effectiveTo), createdById: actor.id, createdByName: actor.name, updatedById: actor.id, updatedByName: actor.name } })
      await tx.codeMasterHistory.create({ data: { entryId: row.id, action: 'CREATE', revision: row.revision, actorId: actor.id, actorName: actor.name, afterJson: row as unknown as Prisma.InputJsonValue } }); return row
    }) } catch (e) { if ((e as {code?:string}).code === 'P2002') throw new ConflictException('도메인 내 코드가 이미 존재합니다.'); throw e }
  }
  async update(id: string, dto: UpdateCodeMasterDto, actor: Actor) {
    const before = await this.get(id); this.dates(dto.effectiveFrom === undefined ? before.effectiveFrom?.toISOString() : dto.effectiveFrom, dto.effectiveTo === undefined ? before.effectiveTo?.toISOString() : dto.effectiveTo)
    return this.prisma.$transaction(async tx => {
      const changed = await tx.codeMasterEntry.updateMany({ where: { id, revision: dto.revision }, data: { ...(dto.name !== undefined ? { name: dto.name.trim() } : {}), ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}), ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}), ...(dto.effectiveFrom !== undefined ? { effectiveFrom: date(dto.effectiveFrom) } : {}), ...(dto.effectiveTo !== undefined ? { effectiveTo: date(dto.effectiveTo) } : {}), revision: { increment: 1 }, updatedById: actor.id, updatedByName: actor.name } })
      if (!changed.count) throw new ConflictException('코드가 변경되었습니다. 새로고침 후 다시 시도하세요.')
      const after = await tx.codeMasterEntry.findUniqueOrThrow({ where: { id } }); await tx.codeMasterHistory.create({ data: { entryId: id, action: 'UPDATE', revision: after.revision, actorId: actor.id, actorName: actor.name, beforeJson: before as unknown as Prisma.InputJsonValue, afterJson: after as unknown as Prisma.InputJsonValue } }); return after
    })
  }
  async setActive(id: string, revision: number, isActive: boolean, actor: Actor) {
    return this.prisma.$transaction(async tx => {
      const before = await tx.codeMasterEntry.findUnique({ where: { id } }); if (!before) throw new NotFoundException('코드 항목을 찾을 수 없습니다.')
      const changed = await tx.codeMasterEntry.updateMany({ where: { id, revision }, data: { isActive, revision: { increment: 1 }, updatedById: actor.id, updatedByName: actor.name } }); if (!changed.count) throw new ConflictException('코드가 변경되었습니다. 새로고침 후 다시 시도하세요.')
      const after = await tx.codeMasterEntry.findUniqueOrThrow({ where: { id } }); await tx.codeMasterHistory.create({ data: { entryId: id, action: isActive ? 'ACTIVATE' : 'DEACTIVATE', revision: after.revision, actorId: actor.id, actorName: actor.name, beforeJson: before as unknown as Prisma.InputJsonValue, afterJson: after as unknown as Prisma.InputJsonValue } }); return after
    })
  }
}
