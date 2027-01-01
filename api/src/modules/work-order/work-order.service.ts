import {
  Injectable, BadRequestException, ConflictException, Logger, Optional,
} from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { PagedResult } from '@/common/response/paged-result'
import { CreateWorkOrderDto } from './dto/create-work-order.dto'
import { QueryWorkOrderDto } from './dto/query-work-order.dto'
import { ChangeWoStatusDto } from './dto/change-wo-status.dto'
import { canTransition, isTerminal } from './constants/wo-state-machine'
import { WorkOrderStatus, OperationStatus, Prisma } from '@prisma/client'
import { KpiGateway } from '../kpi/kpi.gateway'
import { AlarmService } from '../alarm/alarm.service'
import { serializable } from '../../common/db/serializable'
import { OutboxService } from '../../common/outbox/outbox.service'
import { ERP_COMPLETION_EVENT } from '../../common/outbox/erp-completion-contract'

// ── WO 번호 자동 생성 ──────────────────────────
// 결함 이력. 접두사는 UTC 날짜(toISOString)를, 시퀀스는 로컬 자정 기준 건수를 썼다.
// KST처럼 로컬이 UTC보다 앞선 시간대에서는 로컬 자정(=전일 15:00Z) 이후 건수가 0으로 리셋되는데
// 접두사는 아직 전일 UTC 날짜라 이미 존재하는 WO-<전일>-0001과 충돌해 P2002(500)가 났다.
// 조치. 접두사와 시퀀스가 같은 달력(로컬 영업일)을 쓰게 하고, 건수 대신 실제 최대 번호에서 증분한다.
// 건수 기반은 행 삭제·시간대 왜곡·동시성에 모두 취약하므로 채번 근거를 번호 자체로 바꾼다.

/** 로컬 영업일 YYYYMMDD. 채번 네임스페이스의 단일 기준이다. */
function woDatePrefix(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function buildWoNumber(ymd: string, sequence: number): string {
  return `WO-${ymd}-${String(sequence).padStart(4, '0')}`
}

/** 같은 접두사의 최대 번호에서 다음 시퀀스를 구한다. 없으면 1. */
function nextWoSequence(maxWoNumber: string | null | undefined): number {
  if (!maxWoNumber) return 1
  const tail = maxWoNumber.slice(maxWoNumber.lastIndexOf('-') + 1)
  const parsed = Number.parseInt(tail, 10)
  return Number.isFinite(parsed) ? parsed + 1 : 1
}

// ── LOT 번호 자동 생성 ─────────────────────────
function generateLotNo(woNumber: string): string {
  return `LOT-${woNumber.slice(3)}`
}

@Injectable()
export class WorkOrderService {
  private readonly logger = new Logger(WorkOrderService.name)

  constructor(
    private readonly prisma:      PrismaService,
    private readonly kpiGateway:  KpiGateway,
    private readonly outbox: OutboxService,
    @Optional() private readonly alarmService?: AlarmService,
  ) {}

  // Date-only filters represent server business days; explicit timestamps retain the instant contract.
  private planDate(value: string, end = false) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y,m,d] = value.split('-').map(Number)
      const date = new Date(y,m-1,d)
      if (date.getFullYear() !== y || date.getMonth() !== m-1 || date.getDate() !== d) throw new BadRequestException('유효한 계획일을 입력하세요.')
      if (end) date.setDate(date.getDate()+1)
      return { date, exclusive: end }
    }
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) throw new BadRequestException('유효한 계획일을 입력하세요.')
    return { date, exclusive: false }
  }

  private listWhere(query: QueryWorkOrderDto): Prisma.WorkOrderWhereInput {
    const { search, status, itemId, plannedStartFrom, plannedStartTo, lotNo, planScope } = query
    const from = plannedStartFrom ? this.planDate(plannedStartFrom).date : undefined
    const to = plannedStartTo ? this.planDate(plannedStartTo, true) : undefined
    if (from && to && (from > to.date || (to.exclusive && from.getTime() === to.date.getTime()))) throw new BadRequestException('계획 시작일은 종료일 이전이어야 합니다.')
    return {
      ...(status && { status }),
      ...(itemId && { itemId }),
      ...(planScope === 'components' && { item: { itemType: { in: ['COMPONENT','SEMI_PRODUCT'] } } }),
      ...(lotNo && { lotNo: { contains: lotNo, mode: 'insensitive' } }),
      ...(from || to ? { plannedStart: { ...(from && { gte: from }), ...(to && (to.exclusive ? { lt: to.date } : { lte: to.date })) } } : {}),
      ...(search && { OR: [
        { woNumber: { contains: search, mode: 'insensitive' } },
        { lotNo: { contains: search, mode: 'insensitive' } },
        { item: { name: { contains: search, mode: 'insensitive' } } },
        { item: { itemCode: { contains: search, mode: 'insensitive' } } },
      ] }),
    }
  }

  // ── 목록 조회 ────────────────────────────────
  async findAll(query: QueryWorkOrderDto): Promise<PagedResult<any>> {
    const { page, limit, skip } = query
    const where = this.listWhere(query)

    const [data, total] = await this.prisma.$transaction([
      this.prisma.workOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ priority: 'asc' }, { plannedStart: 'asc' }, { id: 'asc' }],
        include: {
          item: { select: { id: true, itemCode: true, name: true, unit: true, itemType: true } },
          _count: { select: { operations: true } },
        },
      }),
      this.prisma.workOrder.count({ where }),
    ])

    return new PagedResult(data, total, page, limit)
  }

  async planSummary(query: QueryWorkOrderDto) {
    const where = this.listWhere(query)
    return this.prisma.$transaction(async tx => {
      const groups = await tx.workOrder.groupBy({
        by: ['itemId','status'], where,
        _count: true, _sum: { plannedQty: true, completedQty: true },
      })
      const delayed = await tx.workOrder.count({ where: { AND: [where, {
        plannedEnd: { lt: new Date() }, status: { notIn: ['COMPLETED','CLOSED','CANCELLED'] },
      }] } })
      const items = await tx.item.findMany({ where: { id: { in: [...new Set(groups.map(g=>g.itemId))] } }, select: { id:true, unit:true } })
      const units = new Map(items.map(i=>[i.id,i.unit]))
      const byUnit = new Map<string, { plannedQty: Prisma.Decimal; completedQty: Prisma.Decimal }>()
      let total=0, activeTotal=0, completed=0, inProgress=0, cancelled=0
      for (const g of groups) {
        total += g._count
        if (g.status === 'CANCELLED') { cancelled += g._count; continue }
        activeTotal += g._count
        if (g.status === 'COMPLETED' || g.status === 'CLOSED') completed += g._count
        if (g.status === 'IN_PROGRESS') inProgress += g._count
        const unit = units.get(g.itemId) ?? 'UNKNOWN'
        const sum = byUnit.get(unit) ?? { plannedQty: new Prisma.Decimal(0), completedQty: new Prisma.Decimal(0) }
        sum.plannedQty = sum.plannedQty.plus(g._sum.plannedQty ?? 0)
        sum.completedQty = sum.completedQty.plus(g._sum.completedQty ?? 0)
        byUnit.set(unit,sum)
      }
      return { total, activeTotal, completed, inProgress, cancelled, delayed,
        completionRate: activeTotal ? Math.round(completed/activeTotal*1000)/10 : 0,
        byUnit: [...byUnit].sort(([a],[b])=>a.localeCompare(b)).map(([unit,s])=>({ unit, plannedQty:s.plannedQty, completedQty:s.completedQty })) }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  }

  // ── 단건 조회 ────────────────────────────────
  async findOne(id: string, db: Prisma.TransactionClient = this.prisma) {
    const wo = await db.workOrder.findUnique({
      where: { id },
      include: {
        item:    { select: { id: true, itemCode: true, name: true, unit: true } },
        routing: { include: { steps: { orderBy: { sequence: 'asc' } } } },
        operations: {
          orderBy: { sequence: 'asc' },
          include: {
            workCenter: { select: { id: true, code: true, name: true } },
            machine:    { select: { id: true, machineCode: true, name: true } },
            productionResults: { orderBy: { reportedAt: 'desc' }, take: 5 },
          },
        },
        materialInputs: {
          include: { material: { select: { id: true, itemCode: true, name: true, unit: true } } },
        },
      },
    })
    if (!wo) throw new MesNotFoundException('WorkOrder', id)
    return wo
  }

  async findByNumber(woNumber: string) {
    const number = woNumber?.trim()
    if (!number || number.length > 64) throw new BadRequestException('정확한 작업지시 번호가 필요합니다.')
    const row = await this.prisma.workOrder.findUnique({ where: { woNumber: number }, select: { id: true } })
    if (!row) throw new MesNotFoundException('WorkOrder', number)
    return this.findOne(row.id)
  }

  // ── 생성 ─────────────────────────────────────
  async create(dto: CreateWorkOrderDto) {
    return serializable(this.prisma, tx => this.createInTransaction(tx, dto), true)
  }

  async registerProductionLot(id: string, lotNo: string, actorSub: string) {
    if (!lotNo?.trim() || lotNo !== lotNo.trim() || !actorSub) throw new BadRequestException('정확한 LOT 번호와 인증 사용자가 필요합니다.')
    return serializable(this.prisma, async tx => {
      // Coordinate with result submission without changing the existing operation/WO row lock order.
      await tx.$queryRaw<{ locked: string }[]>(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))::text AS locked`)
      const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT id FROM "WorkOrder" WHERE id = ${id} FOR UPDATE`)
      if (!locked.length) throw new MesNotFoundException('WorkOrder', id)
      const wo = await tx.workOrder.findUniqueOrThrow({ where: { id }, include: { item: true } })
      if (!['RELEASED', 'IN_PROGRESS'].includes(wo.status)) throw new BadRequestException('출고 전 생산 진행 작업지시에서만 파일럿 LOT을 등록할 수 있습니다.')
      if (wo.lotNo !== lotNo || !wo.item.isActive || !wo.item.mdmItemId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(wo.item.mdmItemId)) {
        throw new BadRequestException('작업지시 LOT 및 활성 MDM 품목 UUID가 검증되어야 합니다.')
      }
      const existing = await tx.productionLot.findUnique({ where: { workOrderId: id } })
      if (existing) {
        if (existing.lotNo !== lotNo || existing.itemId !== wo.itemId || existing.mdmItemId !== wo.item.mdmItemId) throw new ConflictException('파일럿 LOT 원천이 변경되었습니다.')
        return existing
      }
      if (await tx.productionResult.count({ where: { operation: { workOrderId: id } } })) throw new ConflictException('기존 실적이 있는 작업지시는 LOT ID를 추정 등록할 수 없습니다.')
      return tx.productionLot.create({ data: { workOrderId: id, itemId: wo.itemId, mdmItemId: wo.item.mdmItemId, lotNo, registeredBySub: actorSub } })
    }, true)
  }

  /** Reuse the same transaction when the work order is allocated from an ERP order. */
  async createInTransaction(tx: Prisma.TransactionClient, dto: CreateWorkOrderDto, productionOrderId?: string) {
    const item = await tx.item.findUnique({ where: { id: dto.itemId } })
    if (!item) throw new MesNotFoundException('Item', dto.itemId)

    let routingId = dto.routingId
    if (routingId) {
      const routing = await tx.routing.findFirst({ where: { id: routingId, itemId: dto.itemId, isActive: true } })
      if (!routing) throw new BadRequestException('품목의 활성 라우팅을 선택하세요.')
    } else {
      const routing = await tx.routing.findFirst({
        where: { itemId: dto.itemId, isActive: true },
        orderBy: { version: 'desc' },
      })
      routingId = routing?.id
    }
    const ymd = woDatePrefix()
    const latest = await tx.workOrder.findFirst({
      where: { woNumber: { startsWith: `WO-${ymd}-` } },
      orderBy: { woNumber: 'desc' },
      select: { woNumber: true },
    })
    const woNumber = buildWoNumber(ymd, nextWoSequence(latest?.woNumber))
    return tx.workOrder.create({
      data: {
        woNumber, lotNo: dto.lotNo ?? generateLotNo(woNumber),
        itemId: dto.itemId, routingId: routingId ?? null, productionOrderId,
        plannedQty: dto.plannedQty, plannedStart: new Date(dto.plannedStart),
        plannedEnd: new Date(dto.plannedEnd), priority: dto.priority ?? 5,
        note: dto.note, status: WorkOrderStatus.PLANNED,
      },
      include: {
        item: { select: { itemCode: true, name: true } },
        routing: { select: { version: true } },
      },
    })
  }

  // ── 상태 변경 (상태머신 핵심) ─────────────────
  async changeStatus(id: string, dto: ChangeWoStatusDto) {
    const result = await serializable(this.prisma, async tx => {
      const wo = await this.findOne(id, tx)
      if (isTerminal(wo.status) || !canTransition(wo.status, dto.status)) {
        throw new BadRequestException(`[${wo.status}] → [${dto.status}] 전이는 허용되지 않습니다.`)
      }
      const now = new Date()
      // Perform the state transition and dependent writes in one serializable transaction.
      switch (dto.status) {
        case WorkOrderStatus.RELEASED:
          await this._releaseWorkOrder(tx, wo)
          break
        case WorkOrderStatus.IN_PROGRESS:
          if (!wo.actualStart) await tx.workOrder.update({ where: { id }, data: { actualStart: now } })
          break
        case WorkOrderStatus.COMPLETED:
          await this._validateCompletion(tx, id)
          await tx.workOrder.update({ where: { id }, data: { actualEnd: now } })
          break
      }
      const changed = await tx.workOrder.updateMany({
        where: { id, status: wo.status },
        data: { status: dto.status },
      })
      if (changed.count !== 1) throw new ConflictException('작업지시 상태가 변경되었습니다. 다시 조회하세요.')
      const updated = await tx.workOrder.findUniqueOrThrow({ where: { id }, include: { item: { select: { itemCode: true, name: true } } } })
      // Separate ERP-facing WO completion from process-level result events; stage only.
      // Use the final operation's aggregate, never sum intermediate operations.
      if (dto.status === WorkOrderStatus.COMPLETED && updated.productionOrderId) {
        const parent = await tx.productionOrder.findUniqueOrThrow({ where: { id: updated.productionOrderId } })
        const final = await tx.operation.findFirst({ where: { workOrderId: id }, orderBy: { sequence: 'desc' },
          include: { routingStep: { select: { operationCode: true, sequence: true } } } })
        const stepCode = final?.routingStep?.operationCode?.trim()
        // A missing or inconsistent routing reference is not evidence. Send the receipt without the pair.
        const evidence = final && stepCode && final.sequence > 0 && final.routingStep?.sequence === final.sequence
          ? { finalOperationCode: stepCode, finalOperationSequence: final.sequence } : {}
        const sums = final ? await tx.productionResult.aggregate({
          where: { operationId: final.id }, _sum: { goodQty: true, defectQty: true },
        }) : null
        const finalGoodQty = sums?._sum.goodQty ?? new Prisma.Decimal(0)
        const finalDefectQty = sums?._sum.defectQty ?? new Prisma.Decimal(0)
        if (!final || !finalGoodQty.eq(final.actualQty) || !finalDefectQty.eq(final.defectQty)) {
          throw new BadRequestException('최종 공정 누적 수량과 원시 생산실적 합계가 일치하지 않아 ERP 완료 이벤트를 적재하지 않았습니다.')
        }
        const businessDate = woDatePrefix(now)
        await this.outbox.enqueue(tx, ERP_COMPLETION_EVENT, {
          workOrderId: id, workOrderNo: updated.woNumber, erpOrderNo: parent.erpOrderNo,
          itemCode: wo.item.itemCode, unit: wo.item.unit, lotNo: updated.lotNo,
          plannedQty: updated.plannedQty.toString(),
          goodQty: finalGoodQty.toString(),
          defectQty: finalDefectQty.toString(),
          finalOperationStatus: final?.status ?? 'MISSING',
          ...evidence,
          completedAt: now.toISOString(),
          businessDate: businessDate.slice(0,4)+'-'+businessDate.slice(4,6)+'-'+businessDate.slice(6,8),
        })
      }
      return { updated, previous: wo.status }
    })
    const { updated, previous } = result
    // External notification only after the database commits.
    if (dto.status === WorkOrderStatus.ON_HOLD && this.alarmService) {
      const alarm = await this.alarmService.create({
        severity: 'WARNING', category: 'WORK_ORDER', code: 'WO_ON_HOLD', title: '작업지시 보류',
        message: `WO [${updated.woNumber}] 보류 처리${dto.reason ? ` — ${dto.reason}` : ''}`,
        sourceId: updated.id, sourceRef: updated.woNumber,
      })
      this.kpiGateway.emitAlarm(alarm)
      this.kpiGateway.emitAlarmCount(await this.alarmService.getUnackCount())
    }
    this.kpiGateway.emitWoStatusChanged({ woNumber: updated.woNumber, prevStatus: previous, newStatus: dto.status })
    void this.kpiGateway.emitKpiUpdate(`WO ${updated.woNumber} → ${dto.status}`)
    return updated
  }

  // ── RELEASE: Operation 자동 생성 ──────────────
  private async _releaseWorkOrder(
    tx: Prisma.TransactionClient,
    wo: Awaited<ReturnType<WorkOrderService['findOne']>>,
  ) {
    if (!wo.routing || !wo.routing.steps.length) {
      this.logger.warn(`WorkOrder ${wo.woNumber}: routing 없음 – Operation 미생성`)
      return
    }

    const existingOps = await tx.operation.count({ where: { workOrderId: wo.id } })
    if (existingOps > 0) {
      throw new ConflictException('이미 릴리즈된 작업지시입니다.')
    }

    // RoutingStep → Operation 생성
    const opData = wo.routing.steps.map((step) => ({
      workOrderId:   wo.id,
      routingStepId: step.id,
      workCenterId:  step.workCenterId,
      sequence:      step.sequence,
      plannedQty:    wo.plannedQty,
      status:        OperationStatus.WAITING,
    }))

    await tx.operation.createMany({ data: opData })
    this.logger.log(`WorkOrder ${wo.woNumber}: ${opData.length}개 Operation 생성`)
  }

  // ── COMPLETE: 미완료 Operation 검사 ───────────
  private async _validateCompletion(tx: Prisma.TransactionClient, woId: string) {
    const pending = await tx.operation.count({
      where: {
        workOrderId: woId,
        status: { notIn: [OperationStatus.COMPLETED, OperationStatus.SKIPPED] },
      },
    })
    if (pending > 0) {
      throw new BadRequestException(
        `미완료 공정이 ${pending}개 있습니다. 모든 공정을 완료하거나 Skip 처리 후 완료할 수 있습니다.`,
      )
    }
  }

  // ── 진척률 요약 ──────────────────────────────
  async getSummary(id: string) {
    const wo = await this.findOne(id)

    const ops = wo.operations
    const total     = ops.length
    const completed = ops.filter(o => o.status === 'COMPLETED').length
    const skipped   = ops.filter(o => o.status === 'SKIPPED').length
    const inProg    = ops.filter(o => o.status === 'IN_PROGRESS').length

    const totalGood   = ops.reduce((s, o) => s + Number(o.actualQty), 0)
    const totalDefect = ops.reduce((s, o) => s + Number(o.defectQty), 0)
    const defectRate  = totalGood + totalDefect > 0
      ? (totalDefect / (totalGood + totalDefect)) * 100
      : 0

    return {
      woNumber:    wo.woNumber,
      status:      wo.status,
      lotNo:       wo.lotNo,
      item:        wo.item,
      plannedQty:  wo.plannedQty,
      completedQty: wo.completedQty,
      defectQty:   wo.defectQty,
      progress: {
        total, completed, skipped, inProgress: inProg,
        progressPct: total > 0 ? Math.round((completed + skipped) / total * 100) : 0,
      },
      quality: {
        totalGood, totalDefect,
        defectRate: Math.round(defectRate * 100) / 100,
      },
      timeline: {
        plannedStart: wo.plannedStart,
        plannedEnd:   wo.plannedEnd,
        actualStart:  wo.actualStart,
        actualEnd:    wo.actualEnd,
      },
    }
  }

  // ── LOT Traceability ──────────────────────────
  async getLotTrace(lotNo: string) {
    const wo = await this.prisma.workOrder.findFirst({
      where: { lotNo },
      include: {
        item: true,
        routing: { select: { version: true } },
        materialInputs: {
          orderBy: { inputAt: 'asc' },
          select: { lotNo: true, actualQty: true, inputAt: true, material: { select: { itemCode: true, name: true, unit: true } } },
        },
        operations: {
          orderBy: { sequence: 'asc' },
          include: {
            routingStep: {
              select: { operationName: true, workCenter: { select: { name: true } } },
            },
            machine:  { select: { machineCode: true, name: true } },
            laborLogs: {
              select: { operator: { select: { name: true, employeeNo: true } }, startedAt: true, endedAt: true },
              take: 1,
              orderBy: { startedAt: 'desc' },
            },
            productionResults: { select: { goodQty: true, defectQty: true, reportedAt: true, operatorId: true } },
            inspections: {
              select: { inspectionType: true, result: true, passQty: true, failQty: true, inspectedAt: true, note: true },
            },
          },
        },
      },
    })
    if (!wo) throw new MesNotFoundException('WorkOrder(lotNo)', lotNo)
    // 배지로 보고한 실적은 laborLog 없이 operatorId만 남는다. 계보의 작업자로 채운다.
    const ids = wo.operations.flatMap(o => o.productionResults.map(r => r.operatorId)).filter((id): id is string => !!id)
    const people = ids.length
      ? await this.prisma.operator.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, employeeNo: true } })
      : []
    return {
      ...wo,
      operations: wo.operations.map(o => {
        const reporter = people.find(p => p.id === o.productionResults.find(r => r.operatorId)?.operatorId)
        if (o.laborLogs.length || !reporter) return o
        return { ...o, laborLogs: [{ operator: { name: reporter.name, employeeNo: reporter.employeeNo }, startedAt: o.startedAt, endedAt: o.completedAt }] }
      }),
    }
  }

  async searchLots(query: string) {
    const wos = await this.prisma.workOrder.findMany({
      where: {
        OR: [
          { lotNo:    { contains: query, mode: 'insensitive' } },
          { woNumber: { contains: query, mode: 'insensitive' } },
          { item: { is: { itemCode: { contains: query, mode: 'insensitive' } } } },
          { item: { is: { name: { contains: query, mode: 'insensitive' } } } },
        ],
      },
      select: {
        id: true, woNumber: true, lotNo: true, status: true,
        item: { select: { name: true, itemCode: true } },
        plannedStart: true, plannedEnd: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })
    return wos
  }
}
