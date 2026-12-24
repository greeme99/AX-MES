import { Injectable, BadRequestException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { CreateInspectionDto } from './dto/create-inspection.dto'
import { Prisma, type Inspection } from '@prisma/client'

export interface InspectionQuery {
  operationId?:   string
  workOrderId?:   string
  inspectionType?: string
  result?:        string
  page?:          number
  limit?:         number
}

type MonitoringGroupBy = 'day' | 'workCenter' | 'workOrder'
interface MonitoringRow {
  groupKey: string
  label: string
  detailCode: string | null
  unitCode: string
  inspectionCount: number
  inspectedQty: string | number
  passQty: string | number
  failQty: string | number
  passedRecords: number
  failedRecords: number
  conditionalRecords: number
}

function calendarDate(value: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) throw new BadRequestException('기간은 YYYY-MM-DD 형식이어야 합니다.')
  const parts = match.slice(1).map(Number) as [number, number, number]
  const check = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  if (check.getUTCFullYear() !== parts[0] || check.getUTCMonth() !== parts[1] - 1 || check.getUTCDate() !== parts[2]) {
    throw new BadRequestException('유효한 검사 기간 날짜를 입력하세요.')
  }
  return parts
}

function nextCalendarDay(value: string): string {
  const [year, month, date] = calendarDate(value)
  const next = new Date(Date.UTC(year, month - 1, date + 1))
  return next.toISOString().slice(0, 10)
}

function businessMidnight(value: string, timeZone: string): Date {
  const [year, month, date] = calendarDate(value)
  const target = Date.UTC(year, month - 1, date)
  let instant = target
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]))
    const observed = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
    const delta = target - observed
    if (!delta) break
    instant += delta
  }
  return new Date(instant)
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

  /** Inspection-record aggregates only; quantity rates stay separated by unit. */
  async getMonitoring(query: { inspectionType?: string; from?: string; to?: string; groupBy?: string }) {
    const inspectionType = query.inspectionType
    const groupBy = query.groupBy as MonitoringGroupBy | undefined
    if (!['IN_PROCESS', 'OUTGOING'].includes(inspectionType ?? '')) {
      throw new BadRequestException('IN_PROCESS 또는 OUTGOING 검사 유형만 모니터링할 수 있습니다.')
    }
    if (!['day', 'workCenter', 'workOrder'].includes(groupBy ?? '')) {
      throw new BadRequestException('집계 단위는 day, workCenter, workOrder 중 하나여야 합니다.')
    }
    if (!query.from || !query.to) throw new BadRequestException('from 및 to 검사 기간이 필요합니다.')
    const fromParts = calendarDate(query.from)
    const toParts = calendarDate(query.to)
    const firstDay = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2])
    const lastDay = Date.UTC(toParts[0], toParts[1] - 1, toParts[2])
    const days = Math.floor((lastDay - firstDay) / 86_400_000) + 1
    if (days < 1 || days > 31) throw new BadRequestException('검사 기간은 역순일 수 없으며 최대 31일입니다.')

    const timeZone = process.env.MES_BUSINESS_TIME_ZONE || 'Asia/Seoul'
    const start = businessMidnight(query.from, timeZone)
    const end = businessMidnight(nextCalendarDay(query.to), timeZone)
    const groupExpression = groupBy === 'day'
      ? Prisma.sql`to_char(date_trunc('day', i."inspectedAt" AT TIME ZONE ${timeZone}), 'YYYY-MM-DD')`
      : groupBy === 'workCenter' ? Prisma.sql`wc."id"` : Prisma.sql`wo."id"`
    const labelExpression = groupBy === 'day'
      ? Prisma.sql`to_char(date_trunc('day', i."inspectedAt" AT TIME ZONE ${timeZone}), 'YYYY-MM-DD')`
      : groupBy === 'workCenter' ? Prisma.sql`wc."name"` : Prisma.sql`wo."woNumber"`
    const detailExpression = groupBy === 'day'
      ? Prisma.sql`NULL::text`
      : groupBy === 'workCenter' ? Prisma.sql`wc."code"` : Prisma.sql`item."itemCode"`

    const rows = await this.prisma.$queryRaw<MonitoringRow[]>(Prisma.sql`
      SELECT ${groupExpression} AS "groupKey", ${labelExpression} AS "label", ${detailExpression} AS "detailCode",
        item."unit" AS "unitCode", COUNT(*)::int AS "inspectionCount",
        COALESCE(SUM(i."inspectedQty"), 0)::text AS "inspectedQty",
        COALESCE(SUM(i."passQty"), 0)::text AS "passQty", COALESCE(SUM(i."failQty"), 0)::text AS "failQty",
        COUNT(*) FILTER (WHERE i."result" = 'PASS')::int AS "passedRecords",
        COUNT(*) FILTER (WHERE i."result" = 'FAIL')::int AS "failedRecords",
        COUNT(*) FILTER (WHERE i."result" = 'CONDITIONAL')::int AS "conditionalRecords"
      FROM "Inspection" i
      JOIN "Operation" op ON op."id" = i."operationId"
      JOIN "WorkCenter" wc ON wc."id" = op."workCenterId"
      JOIN "WorkOrder" wo ON wo."id" = op."workOrderId"
      JOIN "Item" item ON item."id" = wo."itemId"
      WHERE i."inspectionType" = ${inspectionType}::"InspectionType" AND i."inspectedAt" >= ${start} AND i."inspectedAt" < ${end}
      GROUP BY ${groupExpression}, ${labelExpression}, ${detailExpression}, item."unit"
      ORDER BY "label" ASC, "unitCode" ASC
    `)
    const groups = rows.map(row => {
      const inspectedQty = Number(row.inspectedQty)
      const passQty = Number(row.passQty)
      const failQty = Number(row.failQty)
      return {
        groupKey: row.groupKey, label: row.label, detailCode: row.detailCode, unitCode: row.unitCode,
        inspectionCount: Number(row.inspectionCount), inspectedQty, passQty, failQty,
        passedRecords: Number(row.passedRecords), failedRecords: Number(row.failedRecords), conditionalRecords: Number(row.conditionalRecords),
        failRatePct: inspectedQty > 0 ? Math.round(failQty / inspectedQty * 10_000) / 100 : null,
        passRatePct: inspectedQty > 0 ? Math.round(passQty / inspectedQty * 10_000) / 100 : null,
      }
    })
    return {
      inspectionType, groupBy, from: query.from, to: query.to, timeZone,
      definition: '검사 레코드 수는 중복 제거 없는 DB 행 수입니다. 수량 불량률은 같은 품목 단위 그룹 안에서 failQty / inspectedQty로 계산하며, 서로 다른 단위는 합산하지 않습니다. 검사유형은 요청한 유형만 포함합니다.',
      summary: {
        inspectionCount: groups.reduce((sum, row) => sum + row.inspectionCount, 0),
        passedRecords: groups.reduce((sum, row) => sum + row.passedRecords, 0),
        failedRecords: groups.reduce((sum, row) => sum + row.failedRecords, 0),
        conditionalRecords: groups.reduce((sum, row) => sum + row.conditionalRecords, 0),
        unitGroupCount: groups.length,
      },
      groups,
    }
  }

  async create(dto: CreateInspectionDto): Promise<Inspection> {
    // Operation 존재 확인
    const op = await this.prisma.operation.findUnique({ where: { id: dto.operationId } })
    if (!op) throw new MesNotFoundException('Operation', dto.operationId)

    const inspected = new Prisma.Decimal(dto.inspectedQty)
    const passed = new Prisma.Decimal(dto.passQty)
    const failed = dto.failQty == null ? inspected.minus(passed) : new Prisma.Decimal(dto.failQty)
    if ([inspected, passed, failed].some(q => !q.isFinite() || q.lt(0) || q.decimalPlaces() > 3)
      || inspected.lte(0) || !passed.plus(failed).eq(inspected)) {
      throw new BadRequestException('검사 수량은 양수이며 합격 수량 + 불합격 수량과 일치해야 합니다(최대 소수 3자리).')
    }

    return this.prisma.inspection.create({
      data: {
        operationId:    dto.operationId,
        inspectionType: dto.inspectionType as any,
        inspectedQty:   inspected,
        passQty:        passed,
        failQty:        failed,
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
