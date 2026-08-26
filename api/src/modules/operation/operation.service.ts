import {
  Injectable, BadRequestException, Logger,
} from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { MesNotFoundException } from '@/common/exceptions/not-found.exception'
import { ChangeOpStatusDto } from './dto/change-op-status.dto'
import { ReportResultDto } from './dto/report-result.dto'
import { OperationStatus, WorkOrderStatus } from '@prisma/client'
import { OutboxService } from '../../common/outbox/outbox.service'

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

    return this.prisma.operation.findMany({
      where: { workOrderId },
      orderBy: { sequence: 'asc' },
      include: {
        workCenter: { select: { id: true, code: true, name: true } },
        machine:    { select: { id: true, machineCode: true, name: true } },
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
  async findOne(id: string) {
    const op = await this.prisma.operation.findUnique({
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
    const op = await this.findOne(id)
    const now = new Date()

    // ── 전이 유효성 검사 ──────────────────────
    this._validateTransition(op.status, dto.status)

    return this.prisma.$transaction(async (tx) => {

      // WAITING → IN_PROGRESS
      if (dto.status === OperationStatus.IN_PROGRESS) {
        // 선행 공정 완료 체크
        if (op.sequence > 10) {
          const prevSeq = op.sequence - 10
          const prevOp = await tx.operation.findFirst({
            where: { workOrderId: op.workOrderId, sequence: prevSeq },
          })
          if (prevOp && prevOp.status !== OperationStatus.COMPLETED && prevOp.status !== OperationStatus.SKIPPED) {
            throw new BadRequestException(
              `선행 공정 [SEQ ${prevSeq}] 이 ${prevOp.status} 상태입니다. 완료 후 시작할 수 있습니다.`,
            )
          }
        }

        // 설비 연결 (옵션)
        await tx.operation.update({
          where: { id },
          data: {
            status:    OperationStatus.IN_PROGRESS,
            startedAt: now,
            machineId: dto.machineId ?? op.machineId,
          },
        })

        // LaborLog 시작 기록
        if (dto.operatorId) {
          await tx.laborLog.create({
            data: { operationId: id, operatorId: dto.operatorId, startedAt: now },
          })
        }

        // WO가 RELEASED 상태면 IN_PROGRESS로 전이
        if (op.workOrder.status === WorkOrderStatus.RELEASED) {
          await tx.workOrder.update({
            where: { id: op.workOrderId },
            data: { status: WorkOrderStatus.IN_PROGRESS, actualStart: now },
          })
          this.logger.log(`WorkOrder ${op.workOrder.woNumber}: RELEASED → IN_PROGRESS (자동 전이)`)
        }

      // IN_PROGRESS → COMPLETED
      } else if (dto.status === OperationStatus.COMPLETED) {
        await tx.operation.update({
          where: { id },
          data: { status: OperationStatus.COMPLETED, completedAt: now },
        })

        // 진행 중 LaborLog 종료
        await tx.laborLog.updateMany({
          where: { operationId: id, endedAt: null },
          data: { endedAt: now },
        })

        // 마지막 공정 완료 시 WO completedQty 집계
        await this._aggregateWoQty(tx, op.workOrderId)

      // WAITING → SKIPPED
      } else if (dto.status === OperationStatus.SKIPPED) {
        if (!dto.reason) {
          throw new BadRequestException('SKIPPED 처리 시 사유(reason)가 필요합니다.')
        }
        await tx.operation.update({
          where: { id },
          data: { status: OperationStatus.SKIPPED, note: dto.reason },
        })
      }

      this.logger.log(`Operation [${id}] SEQ${op.sequence}: ${op.status} → ${dto.status}`)

      // KPI 실시간 갱신 (fire-and-forget)
      if (dto.status === OperationStatus.COMPLETED) {
        this.kpiGateway.emitOperationCompleted({
          operationId: id,
          woNumber: op.workOrder.woNumber,
          sequence: op.sequence,
        })
      }
      void this.kpiGateway.emitKpiUpdate(`Op [SEQ${op.sequence}] → ${dto.status}`)

      return this.findOne(id)
    })
  }

  // ── 실적 보고 (생산 수량 입력) ─────────────────
  async reportResult(id: string, dto: ReportResultDto) {
    const op = await this.findOne(id)

    if (op.status !== OperationStatus.IN_PROGRESS) {
      throw new BadRequestException(`IN_PROGRESS 상태에서만 실적을 보고할 수 있습니다. 현재: ${op.status}`)
    }

    return this.prisma.$transaction(async (tx) => {
      // 실적 생성
      const result = await tx.productionResult.create({
        data: {
          operationId: id,
          goodQty:     dto.goodQty,
          defectQty:   dto.defectQty ?? 0,
          defectCode:  dto.defectCode,
          operatorId:  dto.operatorId,
          note:        dto.note,
        },
      })

      // Operation 누적 실적 업데이트
      await tx.operation.update({
        where: { id },
        data: {
          actualQty: { increment: dto.goodQty },
          defectQty: { increment: dto.defectQty ?? 0 },
        },
      })

      // 생산실적 Event를 동일 트랜잭션에 적재한다. MES가 생산실적 SoR이다(06 ADR-010).
      // PP/MRP가 workOrderId·itemId로 계획에 귀속해 달성률을 롤업한다.
      await this.outbox.enqueue(tx, MES_PRODUCTION_RESULT_RECORDED, {
        id:          result.id,
        workOrderId: op.workOrder.id,
        operationId: id,
        itemId:      op.workOrder.itemId,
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
    })
  }

  // ── WO 완료 수량 집계 ─────────────────────────
  private async _aggregateWoQty(tx: any, workOrderId: string) {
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
