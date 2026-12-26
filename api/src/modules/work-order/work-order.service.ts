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
import { WorkOrderStatus, OperationStatus, type Prisma } from '@prisma/client'
import { KpiGateway } from '../kpi/kpi.gateway'
import { AlarmService } from '../alarm/alarm.service'
import { randomUUID } from 'node:crypto'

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
    @Optional() private readonly alarmService?: AlarmService,
  ) {}

  // ── 목록 조회 ────────────────────────────────
  async findAll(query: QueryWorkOrderDto): Promise<PagedResult<any>> {
    const { page, limit, skip, search, status, itemId, plannedStartFrom, plannedStartTo, lotNo } = query

    const where: Prisma.WorkOrderWhereInput = {
      ...(status && { status }),
      ...(itemId && { itemId }),
      ...(lotNo  && { lotNo: { contains: lotNo, mode: 'insensitive' } }),
      ...(plannedStartFrom || plannedStartTo
        ? {
            plannedStart: {
              ...(plannedStartFrom && { gte: new Date(plannedStartFrom) }),
              ...(plannedStartTo   && { lte: new Date(plannedStartTo) }),
            },
          }
        : {}),
      ...(search && {
        OR: [
          { woNumber: { contains: search, mode: 'insensitive' } },
          { lotNo:    { contains: search, mode: 'insensitive' } },
          { item: { name: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.workOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ priority: 'asc' }, { plannedStart: 'asc' }],
        include: {
          item: { select: { id: true, itemCode: true, name: true, unit: true } },
          _count: { select: { operations: true } },
        },
      }),
      this.prisma.workOrder.count({ where }),
    ])

    return new PagedResult(data, total, page, limit)
  }

  // ── 단건 조회 ────────────────────────────────
  async findOne(id: string) {
    const wo = await this.prisma.workOrder.findUnique({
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

  // ── 생성 ─────────────────────────────────────
  async create(dto: CreateWorkOrderDto) {
    // Item 존재 확인
    const item = await this.prisma.item.findUnique({ where: { id: dto.itemId } })
    if (!item) throw new MesNotFoundException('Item', dto.itemId)

    // Routing 결정: 명시 or 최신 활성 라우팅
    let routingId = dto.routingId
    if (!routingId) {
      const routing = await this.prisma.routing.findFirst({
        where: { itemId: dto.itemId, isActive: true },
        orderBy: { version: 'desc' },
      })
      if (routing) routingId = routing.id
    }

    // 동시 생성 시 같은 시퀀스를 잡을 수 있다. 유니크 위반이면 재조회해 다음 번호로 재시도한다.
    const MAX_ATTEMPTS = 5
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          // 채번. 접두사와 시퀀스가 동일한 로컬 영업일 네임스페이스를 공유한다.
          const ymd = woDatePrefix()
          const latest = await tx.workOrder.findFirst({
            where: { woNumber: { startsWith: `WO-${ymd}-` } },
            orderBy: { woNumber: 'desc' },
            select: { woNumber: true },
          })
          const woNumber = buildWoNumber(ymd, nextWoSequence(latest?.woNumber))
          const lotNo    = dto.lotNo ?? generateLotNo(woNumber)

          const wo = await tx.workOrder.create({
            data: {
              woNumber,
              lotNo,
              itemId:      dto.itemId,
              routingId:   routingId ?? null,
              plannedQty:  dto.plannedQty,
              plannedStart: new Date(dto.plannedStart),
              plannedEnd:   new Date(dto.plannedEnd),
              priority:    dto.priority ?? 5,
              note:        dto.note,
              status:      WorkOrderStatus.PLANNED,
            },
            include: {
              item:    { select: { itemCode: true, name: true } },
              routing: { select: { version: true } },
            },
          })

          this.logger.log(`WorkOrder created: ${wo.woNumber}`)
          return wo
        })
      } catch (err) {
        // P2002 = unique 위반. 채번 경합으로 보고 제한 횟수까지만 재시도한다.
        const isUniqueViolation =
          typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002'
        if (!isUniqueViolation || attempt >= MAX_ATTEMPTS) throw err
        this.logger.warn(`WO 채번 경합 — 재시도 ${attempt}/${MAX_ATTEMPTS}`)
      }
    }
  }

  // ── 상태 변경 (상태머신 핵심) ─────────────────
  async changeStatus(id: string, dto: ChangeWoStatusDto) {
    const wo = await this.findOne(id)

    if (isTerminal(wo.status as WorkOrderStatus)) {
      throw new BadRequestException(`[${wo.status}] 는 터미널 상태로 전이할 수 없습니다.`)
    }

    if (!canTransition(wo.status as WorkOrderStatus, dto.status)) {
      throw new BadRequestException(
        `[${wo.status}] → [${dto.status}] 전이는 허용되지 않습니다.`,
      )
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date()

      // ── 전이별 사이드이펙트 ─────────────────────
      switch (dto.status) {

        // PLANNED → RELEASED: Routing에서 Operation 자동 생성
        case WorkOrderStatus.RELEASED:
          await this._releaseWorkOrder(tx, wo)
          break

        // RELEASED → IN_PROGRESS: actualStart 기록
        case WorkOrderStatus.IN_PROGRESS:
          await tx.workOrder.update({
            where: { id },
            data: { actualStart: now },
          })
          break

        // IN_PROGRESS → COMPLETED: 모든 Operation 완료 여부 확인 + actualEnd
        case WorkOrderStatus.COMPLETED:
          await this._validateCompletion(tx, id)
          await tx.workOrder.update({
            where: { id },
            data: { actualEnd: now },
          })
          break

        // IN_PROGRESS → ON_HOLD: 즉시 알람
        case WorkOrderStatus.ON_HOLD:
          if (this.alarmService) {
            const alarm = this.alarmService.create({
              severity:  'WARNING',
              category:  'WORK_ORDER',
              code:      'WO_ON_HOLD',
              title:     '작업지시 보류',
              message:   `WO [${wo.woNumber}] 보류 처리${dto.reason ? ` — ${dto.reason}` : ''}`,
              sourceId:  wo.id,
              sourceRef: wo.woNumber,
            })
            this.kpiGateway.emitAlarm(alarm)
            this.kpiGateway.emitAlarmCount(this.alarmService.getUnackCount())
          }
          break

        default:
          break
      }

      // 상태 업데이트
      const updated = await tx.workOrder.update({
        where: { id },
        data: { status: dto.status },
        include: { item: { select: { itemCode: true, name: true } } },
      })

      this.logger.log(`WorkOrder ${wo.woNumber}: ${wo.status} → ${dto.status}${dto.reason ? ` (${dto.reason})` : ''}`)

      // KPI 실시간 갱신 (fire-and-forget)
      this.kpiGateway.emitWoStatusChanged({
        woNumber: wo.woNumber, prevStatus: wo.status, newStatus: dto.status,
      })
      void this.kpiGateway.emitKpiUpdate(`WO ${wo.woNumber} → ${dto.status}`)

      if (dto.status === WorkOrderStatus.COMPLETED) {
        void this.emitErpCompletion(updated.woNumber, Number(updated.completedQty ?? updated.plannedQty), Number(updated.defectQty ?? 0))
      }

      return updated
    })
  }

  private async emitErpCompletion(orderNo: string, goodQty: number, scrapQty: number) {
    const url = process.env.ERP_MES_COMPLETION_URL?.trim()
    if (!url) return
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    const secret = process.env.INTERNAL_EVENT_SECRET?.trim()
    if (secret) headers['x-internal-event-secret'] = secret
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: randomUUID(),
          type: 'mes.completion',
          source: 'urn:ax:mes',
          time: new Date().toISOString(),
          data: { orderNo, goodQty: String(goodQty), scrapQty: String(scrapQty) },
        }),
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) this.logger.warn(`ERP 완료실적 전달 비정상 응답 (${url}): HTTP ${res.status}`)
    } catch (err) {
      this.logger.warn(`ERP 완료실적 전달 실패 (${url}): ${err instanceof Error ? err.message : String(err)}`)
    }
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
            productionResults: { select: { goodQty: true, defectQty: true, reportedAt: true } },
            inspections: {
              select: { inspectionType: true, result: true, passQty: true, failQty: true, inspectedAt: true, note: true },
            },
          },
        },
      },
    })
    if (!wo) throw new MesNotFoundException('WorkOrder(lotNo)', lotNo)
    return wo
  }

  async searchLots(query: string) {
    const wos = await this.prisma.workOrder.findMany({
      where: {
        OR: [
          { lotNo:    { contains: query, mode: 'insensitive' } },
          { woNumber: { contains: query, mode: 'insensitive' } },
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
