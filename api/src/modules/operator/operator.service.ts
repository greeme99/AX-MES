import { Injectable, ConflictException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult } from '@/common/response/paged-result'
import { CreateOperatorDto } from './dto/create-operator.dto'
import { UpdateOperatorDto } from './dto/update-operator.dto'
import type { Operator, Prisma } from '@prisma/client'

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
