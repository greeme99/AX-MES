import {
  Injectable, BadRequestException, ConflictException, Logger,
} from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { ChangeOpStatusDto } from './dto/change-op-status.dto'
import { ReportResultDto } from './dto/report-result.dto'
import { OperationStatus, WorkOrderStatus, Prisma } from '@prisma/client'
import { serializable } from '../../common/db/serializable'
import { OutboxService } from '../../common/outbox/outbox.service'
import { createHash } from 'node:crypto'

// 중앙 Event 카탈로그 등록 명칭 (@ax/event-schema MES_EVENT_TYPES와 동일해야 한다).
const MES_PRODUCTION_RESULT_RECORDED = 'com.ax.mes.production-result.recorded.v1'
import { KpiGateway } from '../kpi/kpi.gateway'

@Injectable()
export class OperationService {
  private readonly logger = new Logger(OperationService.name)

  constructor(
    private readonly prisma:     PrismaService,
    private readonly kpiGateway: KpiGateway,
    private readonly outbox:     OutboxService,
  ) {}

  // ── WorkOrder 기준 공정 목록 ─────────────────
  async findByWorkOrder(workOrderId: string) {
    // WO 존재 확인
    const wo = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } })
    if (!wo) throw new MesNotFoundException('WorkOrder', workOrderId)

    const observedAt = new Date()
    return this.prisma.operation.findMany({
      where: { workOrderId },
      orderBy: { sequence: 'asc' },
      include: {
        workCenter: { select: { id: true, code: true, name: true } },
        machine:    { select: {
          id: true, machineCode: true, name: true, isActive: true,
          statusHistory: {
            where: { endedAt: null, startedAt: { lte: observedAt } },
            orderBy: { startedAt: 'desc' }, take: 2,
            select: { status: true, startedAt: true },
          },
        } },
        routingStep: { select: { operationCode: true, operationName: true, standardTimeMin: true } },
        productionResults: { orderBy: { reportedAt: 'desc' }, take: 3 },
        laborLogs: {
          where: { endedAt: null },
          include: { operator: { select: { name: true, employeeNo: true } } },
        },
      },
    })
  }

  // ── 단건 조회 ────────────────────────────────
  async findOne(id: string, db: Prisma.TransactionClient = this.prisma) {
    const op = await db.operation.findUnique({
      where: { id },
      include: {
        workOrder:   { select: { id: true, itemId: true, woNumber: true, status: true, lotNo: true } },
        workCenter:  { select: { id: true, code: true, name: true } },
        machine:     { select: { id: true, machineCode: true, name: true } },
        routingStep: true,
        productionResults: { orderBy: { reportedAt: 'desc' } },
        inspections:       { orderBy: { inspectedAt: 'desc' } },
        laborLogs: {
          include: { operator: { select: { name: true, employeeNo: true } } },
          orderBy: { startedAt: 'desc' },
        },
      },
    })
    if (!op) throw new MesNotFoundException('Operation', id)
    return op
  }

  // ── 상태 변경 (공정 상태머신) ─────────────────
  async changeStatus(id: string, dto: ChangeOpStatusDto) {
    const updated = await serializable(this.prisma, async tx => {
      const op = await this.findOne(id, tx)
      const now = new Date()
      this._validateTransition(op.status, dto.status)
      if (op.workOrder.status !== WorkOrderStatus.RELEASED && op.workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
        throw new BadRequestException(`작업지시가 ${op.workOrder.status} 상태입니다.`)
      }
      if (dto.status === OperationStatus.IN_PROGRESS) {
        const preceding = await tx.operation.findFirst({
          where: { workOrderId: op.workOrderId, sequence: { lt: op.sequence },
            status: { notIn: [OperationStatus.COMPLETED, OperationStatus.SKIPPED] } },
          orderBy: { sequence: 'desc' },
        })
        if (preceding) throw new BadRequestException(`선행 공정 [SEQ ${preceding.sequence}] 이 ${preceding.status} 상태입니다.`)
      }
      if (dto.status === OperationStatus.SKIPPED && !dto.reason?.trim()) {
        throw new BadRequestException('SKIPPED 처리 시 사유(reason)가 필요합니다.')
      }
      const changed = await tx.operation.updateMany({
        where: { id, status: op.status },
        data: {
          status: dto.status,
          ...(dto.status === OperationStatus.IN_PROGRESS ? { startedAt: now, machineId: dto.machineId ?? op.machineId } : {}),
          ...(dto.status === OperationStatus.COMPLETED ? { completedAt: now } : {}),
          ...(dto.status === OperationStatus.SKIPPED ? { note: dto.reason } : {}),
        },
      })
      if (changed.count !== 1) throw new ConflictException('공정 상태가 변경되었습니다. 다시 조회하세요.')
      if (dto.status === OperationStatus.IN_PROGRESS) {
        if (dto.operatorId) await tx.laborLog.create({ data: { operationId: id, operatorId: dto.operatorId, startedAt: now } })
        if (op.workOrder.status === WorkOrderStatus.RELEASED) {
          await tx.workOrder.update({ where: { id: op.workOrderId }, data: { status: WorkOrderStatus.IN_PROGRESS, actualStart: now } })
        }
      } else if (dto.status === OperationStatus.COMPLETED) {
        await tx.laborLog.updateMany({ where: { operationId: id, endedAt: null }, data: { endedAt: now } })
        await this._aggregateWoQty(tx, op.workOrderId)
      }
      return this.findOne(id, tx)
    })
    if (dto.status === OperationStatus.COMPLETED) {
      this.kpiGateway.emitOperationCompleted({ operationId: id, woNumber: updated.workOrder.woNumber, sequence: updated.sequence })
    }
    void this.kpiGateway.emitKpiUpdate(`Op [SEQ${updated.sequence}] → ${dto.status}`)
    return updated
  }

  // ── 실적 보고 (생산 수량 입력) ─────────────────
  async reportResult(id: string, dto: ReportResultDto, actorSub: string) {
    if (!Number.isSafeInteger(dto.goodQty) || !Number.isSafeInteger(dto.defectQty ?? 0) ||
      dto.goodQty < 0 || (dto.defectQty ?? 0) < 0 || dto.goodQty + (dto.defectQty ?? 0) <= 0) {
      throw new BadRequestException('양품/불량 수량 합계는 양의 정수여야 합니다.')
    }
    return serializable(this.prisma, async tx => {
      const tokenHash = createHash('sha256').update(dto.badgeProof).digest('hex')
      const proof = await tx.operatorBadgeProof.findUnique({ where: { tokenHash } })
      if (!proof || proof.operationId !== id || proof.actorSub !== actorSub) {
        throw new BadRequestException('배지 증명이 공정 또는 로그인 사용자와 일치하지 않습니다.')
      }
      const operator = await tx.operator.findUnique({ where: { id: proof.operatorId }, select: { isActive: true, badgeCredential: { select: { pinHash: true } } } })
      if (!operator?.isActive) throw new BadRequestException('비활성 작업자입니다.')
      if (dto.submissionKey) {
        const previous = await tx.productionResult.findUnique({
          where: { operationId_submissionKey: { operationId: id, submissionKey: dto.submissionKey } },
        })
        if (previous) {
          const samePayload = previous.goodQty.eq(dto.goodQty) &&
            previous.defectQty.eq(dto.defectQty ?? 0) &&
            (previous.defectCode ?? null) === (dto.defectCode ?? null) &&
            (previous.operatorId ?? null) === proof.operatorId &&
            (previous.note ?? null) === (dto.note ?? null) &&
            (previous.productionLotId ?? null) === (dto.productionLotId ?? null)
          if (!samePayload) throw new ConflictException('제출 식별키가 다른 생산실적 내용에 이미 사용되었습니다.')
          return previous
        }
      }
      if (!operator.badgeCredential || createHash('sha256').update(operator.badgeCredential.pinHash).digest('hex') !== proof.credentialHash) {
        throw new ConflictException('PIN이 변경되었습니다. 배지와 PIN을 다시 확인하세요.')
      }
      const claimed = await tx.operatorBadgeProof.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      })
      if (claimed.count !== 1) throw new ConflictException('배지 증명이 만료되었거나 이미 사용됐습니다. 다시 확인하세요.')
      const operation = await tx.operation.findUnique({ where: { id }, select: { workOrderId: true } })
      if (!operation) throw new MesNotFoundException('Operation', id)
      // Coordinate first-report/LOT registration without a WO row lock that deadlocks completion.
      await tx.$queryRaw<{ locked: string }[]>(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${operation.workOrderId}, 0))::text AS locked`)
      const op = await this.findOne(id, tx)
      const productionLot = await tx.productionLot.findUnique({ where: { workOrderId: op.workOrderId } })
      if (productionLot ? dto.productionLotId !== productionLot.id : Boolean(dto.productionLotId)) {
        throw new BadRequestException('파일럿 생산 LOT ID가 작업지시와 일치해야 합니다.')
      }
      if (op.status !== OperationStatus.IN_PROGRESS || op.workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
        throw new BadRequestException('작업지시와 공정 모두 IN_PROGRESS 상태에서만 실적을 보고할 수 있습니다.')
      }
      // The conditional row update and outbox are part of the same transaction.
      const changed = await tx.operation.updateMany({
        where: { id, status: OperationStatus.IN_PROGRESS },
        data: { actualQty: { increment: dto.goodQty }, defectQty: { increment: dto.defectQty ?? 0 } },
      })
      if (changed.count !== 1) throw new ConflictException('공정 상태가 변경되었습니다. 다시 조회하세요.')
      // 실적 생성
      const result = await tx.productionResult.create({
        data: {
          operationId: id,
          goodQty:     dto.goodQty,
          defectQty:   dto.defectQty ?? 0,
          defectCode:  dto.defectCode,
          operatorId:  proof.operatorId,
          note:        dto.note,
          submissionKey: dto.submissionKey,
          productionLotId: productionLot?.id,
        },
      })

      // 생산실적 Event를 동일 트랜잭션에 적재한다. MES가 생산실적 SoR이다(06 ADR-010).
      // PP/MRP가 workOrderId·itemId로 계획에 귀속해 달성률을 롤업한다.
      await this.outbox.enqueue(tx, MES_PRODUCTION_RESULT_RECORDED, {
        id:          result.id,
        workOrderId: op.workOrder.id,
        operationId: id,
        itemId:      op.workOrder.itemId,
        ...(productionLot ? { productionLotId: productionLot.id } : {}),
        workCenterCode: op.workCenter.code,
        machineCode: op.machine?.machineCode ?? undefined,
        goodQty:     result.goodQty.toString(),
        defectQty:   result.defectQty.toString(),
        defectCode:  result.defectCode ?? undefined,
        operatorId:  result.operatorId ?? undefined,
        reportedAt:  result.reportedAt.toISOString(),
      })

      this.logger.log(`Operation [${id}]: 실적 보고 양품=${dto.goodQty} 불량=${dto.defectQty ?? 0}`)
      return result
    }, true)
  }

  // ── WO 완료 수량 집계 ─────────────────────────
  private async _aggregateWoQty(tx: Prisma.TransactionClient, workOrderId: string) {
    // 최종 공정의 완료 실적 합산
    const lastOp = await tx.operation.findFirst({
      where: { workOrderId },
      orderBy: { sequence: 'desc' },
    })
    if (!lastOp) return

    const agg = await tx.productionResult.aggregate({
      where: { operationId: lastOp.id },
      _sum: { goodQty: true, defectQty: true },
    })

    await tx.workOrder.update({
      where: { id: workOrderId },
      data: {
        completedQty: agg._sum.goodQty   ?? 0,
        defectQty:    agg._sum.defectQty ?? 0,
      },
    })
  }

  // ── 공정 상태 전이 허용 검사 ──────────────────
  private _validateTransition(from: OperationStatus, to: OperationStatus) {
    const allowed: Record<OperationStatus, OperationStatus[]> = {
      [OperationStatus.WAITING]:     [OperationStatus.IN_PROGRESS, OperationStatus.SKIPPED],
      [OperationStatus.IN_PROGRESS]: [OperationStatus.COMPLETED],
      [OperationStatus.COMPLETED]:   [],
      [OperationStatus.SKIPPED]:     [],
    }

    if (!allowed[from]?.includes(to)) {
      throw new BadRequestException(
        `Operation [${from}] → [${to}] 전이는 허용되지 않습니다. 허용: ${allowed[from]?.join(', ') || '없음'}`,
      )
    }
  }
}
