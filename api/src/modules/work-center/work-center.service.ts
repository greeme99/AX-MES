import { Injectable, ConflictException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult } from '@/common/response/paged-result'
import { PaginationDto } from '@/common/dto/pagination.dto'
import { CreateWorkCenterDto } from './dto/create-work-center.dto'
import { UpdateWorkCenterDto } from './dto/update-work-center.dto'
import type { WorkCenter, Prisma } from '@prisma/client'

@Injectable()
export class WorkCenterService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: PaginationDto): Promise<PagedResult<WorkCenter>> {
    const { page, limit, skip, search } = query

    const where: Prisma.WorkCenterWhereInput = search
      ? {
          OR: [
            { code: { contains: search, mode: 'insensitive' } },
            { name: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}

    const [data, total] = await this.prisma.$transaction([
      this.prisma.workCenter.findMany({
        where,
        skip,
        take: limit,
        orderBy: { code: 'asc' },
        include: {
          machines: {
            where: { isActive: true },
            orderBy: { machineCode: 'asc' },
          },
          _count: { select: { operations: true } },
        },
      }),
      this.prisma.workCenter.count({ where }),
    ])

    return new PagedResult(data, total, page, limit)
  }

  async findOne(id: string) {
    const wc = await this.prisma.workCenter.findUnique({
      where: { id },
      include: {
        machines: { orderBy: { machineCode: 'asc' } },
        _count:   { select: { operations: true, routingSteps: true } },
      },
    })
    if (!wc) throw new MesNotFoundException('WorkCenter', id)
    return wc
  }

  async create(dto: CreateWorkCenterDto): Promise<WorkCenter> {
    const exists = await this.prisma.workCenter.findUnique({ where: { code: dto.code } })
    if (exists) throw new ConflictException(`작업장 코드 [${dto.code}] 가 이미 존재합니다.`)

    return this.prisma.workCenter.create({ data: { ...dto, capacity: dto.capacity ?? 1 } })
  }

  async update(id: string, dto: UpdateWorkCenterDto): Promise<WorkCenter> {
    await this.findOne(id)
    return this.prisma.workCenter.update({ where: { id }, data: dto })
  }

  async remove(id: string): Promise<WorkCenter> {
    await this.findOne(id)

    // 연결된 활성 설비 확인
    const activeMachines = await this.prisma.machine.count({
      where: { workCenterId: id, isActive: true },
    })
    if (activeMachines > 0) {
      throw new ConflictException(`활성 설비 ${activeMachines}대가 연결되어 있어 비활성화할 수 없습니다.`)
    }

    return this.prisma.workCenter.update({ where: { id }, data: { isActive: false } })
  }

  /** OEE 계산용 – 해당 작업장의 금일 가동 현황 */
  async getDailyStatus(id: string) {
    await this.findOne(id)

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)

    const [machines, operations] = await Promise.all([
      this.prisma.machine.findMany({
        where: { workCenterId: id, isActive: true },
        include: {
          statusHistory: {
            where: { startedAt: { gte: today } },
            orderBy: { startedAt: 'desc' },
            take: 1,
          },
        },
      }),
      this.prisma.operation.findMany({
        where: {
          workCenterId: id,
          status: { in: ['IN_PROGRESS', 'COMPLETED'] },
          startedAt: { gte: today },
        },
        include: { workOrder: { select: { woNumber: true, lotNo: true } } },
      }),
    ])

    return { machines, operations }
  }
}
