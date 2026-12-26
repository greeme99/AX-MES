import { Injectable, BadRequestException, Logger } from '@nestjs/common'
import { PrismaService }        from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult }          from '@/common/response/paged-result'
import { CreateNcrDto, NcrDispositionDto } from './dto/create-ncr.dto'
import { CloseNcrDto }          from './dto/close-ncr.dto'
import { NcrStatus, NcrDisposition, WorkOrderStatus } from '@prisma/client'

// NCR 번호는 한국 사업장 업무일 기준이다. Asia/Seoul은 UTC+09:00이며 DST가 없다.
const NCR_BUSINESS_TIME_ZONE = 'Asia/Seoul'
const NCR_BUSINESS_UTC_OFFSET_MS = 9 * 60 * 60 * 1000

export function getNcrBusinessWindow(now: Date): { dateKey: string; startAt: Date; endAt: Date } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: NCR_BUSINESS_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find(value => value.type === type)?.value ?? ''
  const year = Number(part('year')), month = Number(part('month')), day = Number(part('day'))
  const dateKey = `${part('year')}${part('month')}${part('day')}`
  const startAt = new Date(Date.UTC(year, month - 1, day) - NCR_BUSINESS_UTC_OFFSET_MS)
  const endAt = new Date(startAt.getTime() + 24 * 60 * 60 * 1000)
  return { dateKey, startAt, endAt }
}

function generateNcrNumber(seq: number, businessDateKey: string): string {
  return `NCR-${businessDateKey}-${String(seq).padStart(4, '0')}`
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
  async create(dto: CreateNcrDto, actorUsername: string) {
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

    const businessDay = getNcrBusinessWindow(new Date())
    return this.prisma.$transaction(async (tx) => {
      // Serialize number allocation for this business date. Count-based allocation
      // races under concurrent requests and can reuse an existing number after
      // the Korea business date changes while the UTC calendar date has not.
      await tx.$queryRaw`WITH lock_acquired AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtext('mes:ncr-number'), hashtext(${businessDay.dateKey}))) SELECT 1::int AS locked FROM lock_acquired`
      const prefix = `NCR-${businessDay.dateKey}-`
      const existingNumbers = await tx.nonConformanceReport.findMany({
        where: { ncrNumber: { startsWith: prefix } },
        select: { ncrNumber: true },
      })
      const sequence = existingNumbers.reduce((maximum, row) => {
        const match = row.ncrNumber.match(/^NCR-(\d{8})-(\d+)$/)
        return match && match[1] === businessDay.dateKey ? Math.max(maximum, Number(match[2])) : maximum
      }, 0) + 1
      const ncrNumber = generateNcrNumber(sequence, businessDay.dateKey)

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
          // The authenticated principal is authoritative; dto.reportedBy remains
          // accepted only for request compatibility and is never trusted.
          reportedBy:   actorUsername,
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
    return this.prisma.$transaction(async (tx) => {
      const rework = await tx.workOrder.findUnique({ where: { id: reworkWoId } })
      if (!rework) throw new MesNotFoundException('WorkOrder(rework)', reworkWoId)

      // Serialize claims on this rework WO so concurrent NCR links cannot both
      // pass the unlinked check. This locks only the synthetic/application WO row.
      await tx.$queryRaw`SELECT "id" FROM "WorkOrder" WHERE "id" = ${reworkWoId} FOR UPDATE`

      const ncr = await tx.nonConformanceReport.findUnique({
        where: { id },
        select: { id: true, status: true, disposition: true, workOrderId: true, reworkWoId: true },
      })
      if (!ncr) throw new MesNotFoundException('NCR', id)
      if (ncr.disposition !== NcrDisposition.REWORK) {
        throw new BadRequestException('처리 방향이 REWORK인 NCR에만 재작업 WO를 연결할 수 있습니다.')
      }
      if (ncr.status !== NcrStatus.OPEN) {
        throw new BadRequestException(`OPEN 상태의 NCR에만 재작업 WO를 연결할 수 있습니다. (${ncr.status})`)
      }
      if (ncr.workOrderId === reworkWoId) {
        throw new BadRequestException('원 작업지시를 자기 재작업 WO로 연결할 수 없습니다.')
      }
      const original = await tx.workOrder.findUnique({ where: { id: ncr.workOrderId }, select: { itemId: true } })
      if (!original || original.itemId !== rework.itemId) {
        throw new BadRequestException('원 작업지시와 품목이 같은 작업지시만 재작업 WO로 연결할 수 있습니다.')
      }
      if (ncr.reworkWoId) {
        throw new BadRequestException('이미 재작업 WO가 연결된 NCR입니다.')
      }
      const linked = await tx.nonConformanceReport.findFirst({ where: { reworkWoId } })
      if (linked) throw new BadRequestException('해당 재작업 WO는 다른 NCR에 이미 연결되어 있습니다.')

      const changed = await tx.nonConformanceReport.updateMany({
        where: { id, status: NcrStatus.OPEN, disposition: NcrDisposition.REWORK, reworkWoId: null, workOrderId: { not: reworkWoId } },
        data: { reworkWoId, status: NcrStatus.REWORK_IN_PROGRESS },
      })
      if (changed.count !== 1) throw new BadRequestException('NCR 상태가 변경되어 재작업 WO를 연결하지 못했습니다.')

      return tx.nonConformanceReport.findUnique({
        where: { id },
        include: {
          workOrder: { select: { woNumber: true } },
          reworkWo: { select: { woNumber: true, status: true } },
        },
      })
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
