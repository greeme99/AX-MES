import { Injectable } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { CreateInspectionDto } from './dto/create-inspection.dto'
import type { Inspection, Prisma } from '@prisma/client'

export interface InspectionQuery {
  operationId?:   string
  workOrderId?:   string
  inspectionType?: string
  result?:        string
  page?:          number
  limit?:         number
}

@Injectable()
export class InspectionService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: InspectionQuery) {
    const page  = Number(query.page  ?? 1)
    const limit = Number(query.limit ?? 20)
    const skip  = (page - 1) * limit

    const where: Prisma.InspectionWhereInput = {
      ...(query.operationId    ? { operationId: query.operationId } : {}),
      ...(query.inspectionType ? { inspectionType: query.inspectionType as Prisma.EnumInspectionTypeFilter } : {}),
      ...(query.result         ? { result: query.result as Prisma.EnumQualityResultFilter } : {}),
      // workOrderId 기준 → Operation 통해 join
      ...(query.workOrderId
        ? { operation: { workOrderId: query.workOrderId } }
        : {}),
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.inspection.findMany({
        where,
        skip,
        take: limit,
        orderBy: { inspectedAt: 'desc' },
        include: {
          operation: {
            include: {
              workOrder:   { select: { woNumber: true, item: { select: { name: true } } } },
              routingStep: { select: { operationName: true, workCenter: { select: { name: true } } } },
            },
          },
        },
      }),
      this.prisma.inspection.count({ where }),
    ])

    return { data, total, page, limit }
  }

  async findByOperation(operationId: string) {
    return this.prisma.inspection.findMany({
      where:   { operationId },
      orderBy: { inspectedAt: 'desc' },
    })
  }

  async create(dto: CreateInspectionDto): Promise<Inspection> {
    // Operation 존재 확인
    const op = await this.prisma.operation.findUnique({ where: { id: dto.operationId } })
    if (!op) throw new MesNotFoundException('Operation', dto.operationId)

    const failQty = dto.failQty ?? (Number(dto.inspectedQty) - Number(dto.passQty))

    return this.prisma.inspection.create({
      data: {
        operationId:    dto.operationId,
        inspectionType: dto.inspectionType as any,
        inspectedQty:   dto.inspectedQty,
        passQty:        dto.passQty,
        failQty:        Math.max(0, failQty),
        result:         dto.result as any,
        inspectorId:    dto.inspectorId,
        note:           dto.note,
      },
    })
  }

  async getSummaryByWorkOrder(workOrderId: string) {
    const inspections = await this.prisma.inspection.findMany({
      where: { operation: { workOrderId } },
      orderBy: { inspectedAt: 'desc' },
      include: {
        operation: {
          select: { id: true, sequence: true, routingStep: { select: { operationName: true } } },
        },
      },
    })

    const total      = inspections.length
    const passed     = inspections.filter(i => i.result === 'PASS').length
    const failed     = inspections.filter(i => i.result === 'FAIL').length
    const passRate   = total > 0 ? Math.round((passed / total) * 100) : null

    return { inspections, summary: { total, passed, failed, passRate } }
  }
}
