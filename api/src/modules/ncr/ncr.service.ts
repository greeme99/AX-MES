import { Injectable, BadRequestException, Logger } from '@nestjs/common'
import { PrismaService }        from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult }          from '@/common/response/paged-result'
import { CreateNcrDto, NcrDispositionDto } from './dto/create-ncr.dto'
import { CloseNcrDto }          from './dto/close-ncr.dto'
import { NcrStatus, NcrDisposition, WorkOrderStatus } from '@prisma/client'

// NCR 번호 자동 생성
function generateNcrNumber(seq: number): string {
  const today = new Date()
  const ymd = today.toISOString().slice(0, 10).replace(/-/g, '')
  return `NCR-${ymd}-${String(seq).padStart(4, '0')}`
}

@Injectable()
export class NcrService {
  private readonly logger = new Logger(NcrService.name)

  constructor(private readonly prisma: PrismaService) {}

  // ── 목록 ────────────────────────────────────────
  async findAll(params?: {
    workOrderId?: string
    status?:      NcrStatus
    page?:        number
    limit?:       number
  }): Promise<PagedResult<any>> {
    const page  = Number(params?.page  ?? 1)
    const limit = Number(params?.limit ?? 20)
    const skip  = (page - 1) * limit

    const where = {
      ...(params?.workOrderId && { workOrderId: params.workOrderId }),
      ...(params?.status      && { status: params.status }),
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.nonConformanceReport.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          workOrder: {
            select: { woNumber: true, lotNo: true, item: { select: { name: true, itemCode: true } } },
          },
          operation: {
            select: { sequence: true, routingStep: { select: { operationName: true } } },
          },
          reworkWo: { select: { id: true, woNumber: true, status: true } },
        },
      }),
      this.prisma.nonConformanceReport.count({ where }),
    ])

    return new PagedResult(data, total, page, limit)
  }

  // ── 단건 조회 ────────────────────────────────────
  async findOne(id: string) {
    const ncr = await this.prisma.nonConformanceReport.findUnique({
      where: { id },
      include: {
        workOrder: {
          select: { id: true, woNumber: true, lotNo: true, status: true, item: { select: { name: true, itemCode: true } } },
        },
        operation: {
          select: {
            id: true, sequence: true,
            routingStep: { select: { operationName: true } },
            workCenter:  { select: { name: true } },
          },
        },
        reworkWo: { select: { id: true, woNumber: true, status: true } },
      },
    })
    if (!ncr) throw new MesNotFoundException('NCR', id)
    return ncr
  }

  // ── 생성 ─────────────────────────────────────────
  async create(dto: CreateNcrDto) {
    // WO 존재 확인
    const wo = await this.prisma.workOrder.findUnique({
      where: { id: dto.workOrderId },
    })
    if (!wo) throw new MesNotFoundException('WorkOrder', dto.workOrderId)

    // ON_HOLD 또는 IN_PROGRESS 상태에서만 NCR 생성 허용
    const ncrAllowedStatuses: WorkOrderStatus[] = [WorkOrderStatus.ON_HOLD, WorkOrderStatus.IN_PROGRESS]
    if (!ncrAllowedStatuses.includes(wo.status)) {
      throw new BadRequestException(`[${wo.status}] 상태의 WO에는 NCR을 생성할 수 없습니다. IN_PROGRESS 또는 ON_HOLD 상태에서만 가능합니다.`)
    }

    // Operation 존재 확인
    if (dto.operationId) {
      const op = await this.prisma.operation.findUnique({ where: { id: dto.operationId } })
      if (!op) throw new MesNotFoundException('Operation', dto.operationId)
      if (op.workOrderId !== dto.workOrderId) throw new BadRequestException('선택한 공정이 해당 작업지시에 속하지 않습니다.')
    }

    return this.prisma.$transaction(async (tx) => {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const todayCount = await tx.nonConformanceReport.count({
        where: { createdAt: { gte: today } },
      })
      const ncrNumber = generateNcrNumber(todayCount + 1)

      const ncr = await tx.nonConformanceReport.create({
        data: {
          ncrNumber,
          workOrderId:  dto.workOrderId,
          operationId:  dto.operationId,
          defectType:   dto.defectType,
          defectQty:    dto.defectQty,
          description:  dto.description,
          disposition:  (dto.disposition as NcrDisposition) ?? NcrDisposition.REWORK,
          status:       NcrStatus.OPEN,
          reportedBy:   dto.reportedBy,
        },
        include: {
          workOrder: { select: { woNumber: true, item: { select: { name: true } } } },
        },
      })

      this.logger.log(`NCR 생성: ${ncrNumber} (WO: ${wo.woNumber})`)
      return ncr
    })
  }

  // ── 재작업 WO 연결 ────────────────────────────────
  async linkReworkWo(id: string, reworkWoId: string) {
    const ncr    = await this.findOne(id)
    const rework = await this.prisma.workOrder.findUnique({ where: { id: reworkWoId } })
    if (!rework) throw new MesNotFoundException('WorkOrder(rework)', reworkWoId)

    if (ncr.disposition !== NcrDisposition.REWORK) {
      throw new BadRequestException('처리 방향이 REWORK인 NCR에만 재작업 WO를 연결할 수 있습니다.')
    }

    return this.prisma.nonConformanceReport.update({
      where: { id },
      data: {
        reworkWoId,
        status: NcrStatus.REWORK_IN_PROGRESS,
      },
      include: {
        workOrder: { select: { woNumber: true } },
        reworkWo:  { select: { woNumber: true, status: true } },
      },
    })
  }

  // ── 종결 ─────────────────────────────────────────
  async close(id: string, dto: CloseNcrDto) {
    const ncr = await this.findOne(id)
    if (ncr.status === NcrStatus.CLOSED || ncr.status === NcrStatus.SCRAPPED) {
      throw new BadRequestException(`이미 종결된 NCR입니다. (${ncr.status})`)
    }

    const finalStatus = dto.disposition === NcrDispositionDto.SCRAP
      ? NcrStatus.SCRAPPED
      : NcrStatus.CLOSED

    return this.prisma.nonConformanceReport.update({
      where: { id },
      data: {
        status:     finalStatus,
        closedAt:   new Date(),
        closedNote: dto.closedNote,
        ...(dto.disposition && { disposition: dto.disposition as NcrDisposition }),
      },
    })
  }

  // ── WO별 NCR 요약 ────────────────────────────────
  async getSummaryByWorkOrder(workOrderId: string) {
    const [ncrs, total] = await Promise.all([
      this.prisma.nonConformanceReport.findMany({
        where: { workOrderId },
        select: { status: true, defectQty: true, disposition: true },
      }),
      this.prisma.nonConformanceReport.count({ where: { workOrderId } }),
    ])

    const open     = ncrs.filter(n => n.status === NcrStatus.OPEN).length
    const reworking = ncrs.filter(n => n.status === NcrStatus.REWORK_IN_PROGRESS).length
    const closed   = ncrs.filter(n => n.status === NcrStatus.CLOSED || n.status === NcrStatus.SCRAPPED).length
    const totalDefectQty = ncrs.reduce((s, n) => s + Number(n.defectQty), 0)

    return { total, open, reworking, closed, totalDefectQty }
  }
}
