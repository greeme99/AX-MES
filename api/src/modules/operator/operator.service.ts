import { Injectable, ConflictException, BadRequestException, ForbiddenException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult } from '@/common/response/paged-result'
import { CreateOperatorDto } from './dto/create-operator.dto'
import { UpdateOperatorDto } from './dto/update-operator.dto'
import type { Operator, Prisma } from '@prisma/client'
import { randomBytes, createHash } from 'node:crypto'
import { hashPassword, verifyPassword } from '../auth/password'
import { serializable } from '../../common/db/serializable'

export interface OperatorQuery {
  page?:       number
  limit?:      number
  search?:     string
  department?: string
  isActive?:   boolean
}

@Injectable()
export class OperatorService {
  constructor(private readonly prisma: PrismaService) {}

  async resetBadgePin(id: string, temporaryPin: string) {
    const operator = await this.findOne(id)
    if (!operator.isActive) throw new BadRequestException('비활성 작업자입니다.')
    const pinHash = await hashPassword(temporaryPin)
    await this.prisma.$transaction(async tx => {
      await tx.operatorBadgeCredential.upsert({
        where: { operatorId: id }, create: { operatorId: id, pinHash },
        update: { pinHash, mustChange: true, failedAttempts: 0, lockedUntil: null },
      })
      await tx.operatorBadgeProof.deleteMany({ where: { operatorId: id, consumedAt: null } })
    })
    return { operatorId: id, mustChange: true }
  }

  private async checkBadge(employeeNo: string, pin: string, allowTemporary: boolean) {
    const operator = await this.prisma.operator.findUnique({ where: { employeeNo }, include: { badgeCredential: true } })
    const credential = operator?.badgeCredential
    // 401은 포털이 로그인 만료로 처리해 로그아웃시킨다. 배지 PIN 오류는 400.
    const invalid = new BadRequestException('사번 또는 PIN을 확인하세요.')
    if (!operator?.isActive || !credential) throw invalid
    if (credential.lockedUntil && credential.lockedUntil > new Date()) {
      throw new ForbiddenException('PIN이 잠겼습니다. 관리자에게 문의하세요.')
    }
    if (!(await verifyPassword(pin, credential.pinHash)).valid) {
      const changed = await this.prisma.operatorBadgeCredential.updateMany({
        where: { operatorId: operator.id, pinHash: credential.pinHash }, data: { failedAttempts: { increment: 1 } },
      })
      if (changed.count) {
        const current = await this.prisma.operatorBadgeCredential.findUnique({ where: { operatorId: operator.id } })
        if (current && current.pinHash === credential.pinHash && current.failedAttempts >= 5) {
          await this.prisma.operatorBadgeCredential.updateMany({
            where: { operatorId: operator.id, pinHash: credential.pinHash,
              OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }] },
            data: { lockedUntil: new Date(Date.now() + 15 * 60_000) },
          })
        }
      }
      throw invalid
    }
    if (credential.mustChange && !allowTemporary) throw new ForbiddenException('임시 PIN을 먼저 변경하세요.')
    const current = await this.prisma.operatorBadgeCredential.updateMany({
      where: { operatorId: operator.id, pinHash: credential.pinHash }, data: { failedAttempts: 0, lockedUntil: null },
    })
    if (current.count !== 1) throw invalid
    return operator
  }

  async changeBadgePin(employeeNo: string, currentPin: string, newPin: string) {
    if (currentPin === newPin) throw new BadRequestException('새 PIN은 현재 PIN과 달라야 합니다.')
    const operator = await this.checkBadge(employeeNo, currentPin, true)
    const pinHash = await hashPassword(newPin)
    await this.prisma.$transaction(async tx => {
      const changed = await tx.operatorBadgeCredential.updateMany({
        where: { operatorId: operator.id, pinHash: operator.badgeCredential!.pinHash },
        data: { pinHash, mustChange: false, failedAttempts: 0, lockedUntil: null },
      })
      if (changed.count !== 1) throw new ConflictException('PIN이 이미 변경되었습니다. 다시 시도하세요.')
      await tx.operatorBadgeProof.deleteMany({ where: { operatorId: operator.id, consumedAt: null } })
    })
    return { operatorId: operator.id, mustChange: false }
  }

  async verifyBadge(employeeNo: string, pin: string, operationId: string, actorSub: string) {
    const operator = await this.checkBadge(employeeNo, pin, false)
    const operation = await this.prisma.operation.findUnique({ where: { id: operationId }, select: { status: true } })
    if (!operation || operation.status !== 'IN_PROGRESS') throw new BadRequestException('진행 중인 공정을 다시 선택하세요.')
    const proof = randomBytes(32).toString('base64url')
    await this.prisma.operatorBadgeProof.create({ data: {
      tokenHash: createHash('sha256').update(proof).digest('hex'), operatorId: operator.id,
      credentialHash: createHash('sha256').update(operator.badgeCredential!.pinHash).digest('hex'),
      operationId, actorSub, expiresAt: new Date(Date.now() + 2 * 60_000),
    } })
    return { proof, expiresInSeconds: 120, operator: { id: operator.id, employeeNo: operator.employeeNo, name: operator.name } }
  }

  async findAll(query: OperatorQuery): Promise<PagedResult<Operator>> {
    const page  = Number(query.page  ?? 1)
    const limit = Number(query.limit ?? 20)
    const skip  = (page - 1) * limit

    const where: Prisma.OperatorWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.department ? { department: { contains: query.department, mode: 'insensitive' } } : {}),
      ...(query.search
        ? {
            OR: [
              { employeeNo: { contains: query.search, mode: 'insensitive' } },
              { name:       { contains: query.search, mode: 'insensitive' } },
              { department: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.operator.findMany({
        where,
        skip,
        take: limit,
        orderBy: { employeeNo: 'asc' },
      }),
      this.prisma.operator.count({ where }),
    ])

    return new PagedResult(data, total, page, limit)
  }

  async findOne(id: string): Promise<Operator> {
    const op = await this.prisma.operator.findUnique({ where: { id } })
    if (!op) throw new MesNotFoundException('Operator', id)
    return op
  }

  async create(dto: CreateOperatorDto): Promise<Operator> {
    const exists = await this.prisma.operator.findUnique({ where: { employeeNo: dto.employeeNo } })
    if (exists) throw new ConflictException(`사번 [${dto.employeeNo}] 가 이미 존재합니다.`)

    return this.prisma.operator.create({
      data: {
        ...dto,
        skills: dto.skills ?? [],
      },
    })
  }

  async update(id: string, dto: UpdateOperatorDto): Promise<Operator> {
    await this.findOne(id)
    return this.prisma.operator.update({ where: { id }, data: dto })
  }

  async remove(id: string): Promise<Operator> {
    await this.findOne(id)
    return this.prisma.operator.update({ where: { id }, data: { isActive: false } })
  }
}
