import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { WorkOrderStatus, OperationStatus, MachineStatusType } from '@prisma/client'

export interface KpiValue {
  id:          string
  category:    string
  title:       string
  value:       number | string
  unit?:       string
  trend?:      'up' | 'down' | 'flat'
  trendValue?: string
  status:      'normal' | 'warning' | 'danger'
  updatedAt:   string
}

export interface DashboardKpi {
  production: KpiValue[]
  quality:    KpiValue[]
  equipment:  KpiValue[]
  summary: {
    activeWoCount:   number
    todayCompletedWo: number
    inProgressOpCount: number
    runningMachineCount: number
  }
  timestamp: string
}

@Injectable()
export class KpiService {
  private readonly logger = new Logger(KpiService.name)

  constructor(private readonly prisma: PrismaService) {}

  // ─────────────────────────────────────────────
  // 대시보드 전체 KPI 집계 (단일 호출)
  // ─────────────────────────────────────────────
  async getDashboardKpi(): Promise<DashboardKpi> {
    const [production, quality, equipment, summary] = await Promise.all([
      this.getProductionKpi(),
      this.getQualityKpi(),
      this.getEquipmentKpi(),
      this.getSummary(),
    ])

    return {
      production,
      quality,
      equipment,
      summary,
      timestamp: new Date().toISOString(),
    }
  }

  // ─────────────────────────────────────────────
  // 생산 KPI
  // ─────────────────────────────────────────────
  async getProductionKpi(): Promise<KpiValue[]> {
    const today = this._todayStart()
    const now   = new Date()

    // ① 계획대비 실적률 (오늘 기준)
    const [woToday, completed] = await Promise.all([
      this.prisma.workOrder.count({
        where: { plannedStart: { gte: today }, status: { not: WorkOrderStatus.CANCELLED } },
      }),
      this.prisma.workOrder.count({
        where: { plannedStart: { gte: today }, status: { in: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED] } },
      }),
    ])
    const achieveRate = woToday > 0 ? Math.round((completed / woToday) * 1000) / 10 : 0

    // ② 진행 중 WO 수
    const inProgressWo = await this.prisma.workOrder.count({
      where: { status: WorkOrderStatus.IN_PROGRESS },
    })

    // ③ 지연 WO (계획 종료 초과 & 미완료)
    const delayedWo = await this.prisma.workOrder.count({
      where: {
        plannedEnd: { lt: now },
        status: { in: [WorkOrderStatus.PLANNED, WorkOrderStatus.RELEASED, WorkOrderStatus.IN_PROGRESS] },
      },
    })

    // ④ 대기 중 WO (PLANNED)
    const plannedWo = await this.prisma.workOrder.count({
      where: { status: WorkOrderStatus.PLANNED },
    })

    return [
      {
        id: 'kpi-prod-rate', category: '생산', title: '계획대비 실적률',
        value: achieveRate, unit: '%',
        trend: achieveRate >= 90 ? 'up' : achieveRate >= 70 ? 'flat' : 'down',
        trendValue: `${achieveRate}%`,
        status: achieveRate >= 90 ? 'normal' : achieveRate >= 70 ? 'warning' : 'danger',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-prod-active', category: '생산', title: '진행 중 WO',
        value: inProgressWo, unit: '건',
        trend: 'flat', trendValue: `${inProgressWo}건`,
        status: 'normal',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-prod-delay', category: '생산', title: '생산 지연',
        value: delayedWo, unit: '건',
        trend: delayedWo > 0 ? 'up' : 'flat',
        trendValue: delayedWo > 0 ? `+${delayedWo}건` : '±0',
        status: delayedWo === 0 ? 'normal' : delayedWo <= 3 ? 'warning' : 'danger',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-prod-planned', category: '생산', title: '계획 대기 WO',
        value: plannedWo, unit: '건',
        trend: 'flat', trendValue: `${plannedWo}건`,
        status: 'normal',
        updatedAt: now.toISOString(),
      },
    ]
  }

  // ─────────────────────────────────────────────
  // 품질 KPI
  // ─────────────────────────────────────────────
  async getQualityKpi(): Promise<KpiValue[]> {
    const today = this._todayStart()
    const now   = new Date()

    // ① 오늘 공정 불량률
    const resultAgg = await this.prisma.productionResult.aggregate({
      where: { reportedAt: { gte: today } },
      _sum: { goodQty: true, defectQty: true },
    })
    const good   = Number(resultAgg._sum.goodQty   ?? 0)
    const defect = Number(resultAgg._sum.defectQty ?? 0)
    const defectRate = (good + defect) > 0
      ? Math.round((defect / (good + defect)) * 10000) / 100
      : 0

    // ② 오늘 생산 실적 수
    const resultCount = await this.prisma.productionResult.count({
      where: { reportedAt: { gte: today } },
    })

    // ③ 검사 대기 (IN_PROCESS inspection operations)
    const inspectionPending = await this.prisma.operation.count({
      where: {
        status: OperationStatus.IN_PROGRESS,
        routingStep: { isInspection: true },
      },
    })

    return [
      {
        id: 'kpi-q-defect', category: '제조품질', title: '공정 불량률',
        value: defectRate, unit: '%',
        trend: defectRate < 1 ? 'down' : defectRate < 3 ? 'flat' : 'up',
        trendValue: `${defectRate}%`,
        status: defectRate < 1 ? 'normal' : defectRate < 3 ? 'warning' : 'danger',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-q-total-good', category: '제조품질', title: '오늘 양품 수량',
        value: good, unit: 'EA',
        trend: 'up', trendValue: `+${good}`,
        status: 'normal',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-q-inspection', category: '제조품질', title: '검사 진행 중',
        value: inspectionPending, unit: '건',
        trend: 'flat', trendValue: `${inspectionPending}건`,
        status: inspectionPending === 0 ? 'normal' : 'warning',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-q-reports', category: '제조품질', title: '오늘 실적 보고',
        value: resultCount, unit: '건',
        trend: 'up', trendValue: `${resultCount}건`,
        status: 'normal',
        updatedAt: now.toISOString(),
      },
    ]
  }

  // ─────────────────────────────────────────────
  // 설비 KPI (OEE 기반)
  // ─────────────────────────────────────────────
  async getEquipmentKpi(): Promise<KpiValue[]> {
    const today = this._todayStart()
    const now   = new Date()

    // 전체 활성 설비 수
    const [totalMachines, runningMachines, downMachines, pmMachines] = await Promise.all([
      this.prisma.machine.count({ where: { isActive: true } }),
      this.prisma.machineStatusLog.count({
        where: { endedAt: null, status: MachineStatusType.RUNNING },
      }),
      this.prisma.machineStatusLog.count({
        where: { endedAt: null, status: MachineStatusType.DOWN },
      }),
      this.prisma.machineStatusLog.count({
        where: { endedAt: null, status: MachineStatusType.PM },
      }),
    ])

    // 가동률 (현재 RUNNING / 전체 활성 설비)
    const availability = totalMachines > 0
      ? Math.round((runningMachines / totalMachines) * 1000) / 10
      : 0

    return [
      {
        id: 'kpi-eqp-oper', category: '설비', title: '설비 가동률',
        value: availability, unit: '%',
        trend: availability >= 85 ? 'up' : availability >= 70 ? 'flat' : 'down',
        trendValue: `${availability}%`,
        status: availability >= 85 ? 'normal' : availability >= 70 ? 'warning' : 'danger',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-eqp-running', category: '설비', title: '가동 설비',
        value: runningMachines, unit: `/${totalMachines}대`,
        trend: 'flat', trendValue: `${runningMachines}대`,
        status: 'normal',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-eqp-bm', category: '설비', title: '고장(BM) 발생',
        value: downMachines, unit: '대',
        trend: downMachines > 0 ? 'up' : 'flat',
        trendValue: downMachines > 0 ? `+${downMachines}대` : '±0',
        status: downMachines === 0 ? 'normal' : downMachines <= 1 ? 'warning' : 'danger',
        updatedAt: now.toISOString(),
      },
      {
        id: 'kpi-eqp-pm', category: '설비', title: 'PM 진행 중',
        value: pmMachines, unit: '대',
        trend: 'flat', trendValue: `${pmMachines}대`,
        status: pmMachines <= 1 ? 'normal' : 'warning',
        updatedAt: now.toISOString(),
      },
    ]
  }

  // ─────────────────────────────────────────────
  // 대시보드 요약 (숫자 카운트)
  // ─────────────────────────────────────────────
  async getSummary() {
    const today = this._todayStart()

    const [activeWoCount, todayCompletedWo, inProgressOpCount, runningMachineCount] = await Promise.all([
      this.prisma.workOrder.count({
        where: { status: { in: [WorkOrderStatus.RELEASED, WorkOrderStatus.IN_PROGRESS] } },
      }),
      this.prisma.workOrder.count({
        where: { actualEnd: { gte: today }, status: { in: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED] } },
      }),
      this.prisma.operation.count({ where: { status: OperationStatus.IN_PROGRESS } }),
      this.prisma.machineStatusLog.count({ where: { endedAt: null, status: MachineStatusType.RUNNING } }),
    ])

    return { activeWoCount, todayCompletedWo, inProgressOpCount, runningMachineCount }
  }

  // ─────────────────────────────────────────────
  // Tact Time 분석 (표준 vs 실적)
  // ─────────────────────────────────────────────
  async getTactTimeAnalysis(): Promise<TactTimeRow[]> {
    const steps = await this.prisma.routingStep.findMany({
      include: {
        routing: { include: { item: true } },
        workCenter: true,
      },
      orderBy: [{ routingId: 'asc' }, { sequence: 'asc' }],
    })

    const ops = await this.prisma.operation.findMany({
      where: {
        status: { in: ['COMPLETED', 'CLOSED'] as any },
        startedAt: { not: null },
        completedAt: { not: null },
        routingStepId: { not: null },
      },
      select: { routingStepId: true, startedAt: true, completedAt: true, actualQty: true },
    })

    const actualMap = new Map<string, number[]>()
    for (const op of ops) {
      if (!op.routingStepId || !op.startedAt || !op.completedAt) continue
      const qty = Number(op.actualQty)
      if (qty <= 0) continue
      const elapsedMin   = (op.completedAt.getTime() - op.startedAt.getTime()) / 60000
      const cyclePerUnit = elapsedMin / qty
      if (!actualMap.has(op.routingStepId)) actualMap.set(op.routingStepId, [])
      actualMap.get(op.routingStepId)!.push(cyclePerUnit)
    }

    return steps.map(s => {
      const actuals    = actualMap.get(s.id) ?? []
      const avgActual  = actuals.length > 0
        ? actuals.reduce((a, b) => a + b, 0) / actuals.length
        : null
      const stdMin     = Number(s.standardTimeMin)
      const ratio      = avgActual !== null && stdMin > 0
        ? Math.round((avgActual / stdMin) * 1000) / 10
        : null

      return {
        stepId:          s.id,
        routingId:       s.routingId,
        itemCode:        s.routing.item.itemCode,
        itemName:        s.routing.item.name,
        sequence:        s.sequence,
        operationCode:   s.operationCode,
        operationName:   s.operationName,
        workCenterName:  s.workCenter.name,
        standardTimeMin: stdMin,
        actualAvgMin:    avgActual !== null ? Math.round(avgActual * 100) / 100 : null,
        sampleCount:     actuals.length,
        achieveRatio:    ratio,
        status:          ratio === null ? 'no_data'
                       : ratio <= 100  ? 'normal'
                       : ratio <= 120  ? 'warning'
                       : 'danger',
      } as TactTimeRow
    })
  }

  // ─────────────────────────────────────────────
  // 생산 실적 분석 (품목별 집계)
  // ─────────────────────────────────────────────
  async getProductionAnalysis(days = 30): Promise<ProductionAnalysisRow[]> {
    const since = new Date()
    since.setDate(since.getDate() - days)
    since.setHours(0, 0, 0, 0)

    const results = await this.prisma.productionResult.findMany({
      where: { reportedAt: { gte: since } },
      include: {
        operation: { include: { workOrder: { include: { item: true } } } },
      },
      orderBy: { reportedAt: 'asc' },
    })

    const itemMap = new Map<string, { itemCode: string; itemName: string; goodQty: number; defectQty: number; reportCount: number }>()
    for (const r of results) {
      const item = r.operation.workOrder.item
      const key  = item.itemCode
      if (!itemMap.has(key)) itemMap.set(key, { itemCode: item.itemCode, itemName: item.name, goodQty: 0, defectQty: 0, reportCount: 0 })
      const row = itemMap.get(key)!
      row.goodQty   += Number(r.goodQty)
      row.defectQty += Number(r.defectQty)
      row.reportCount++
    }

    return Array.from(itemMap.values()).map(r => {
      const total = r.goodQty + r.defectQty
      return { ...r, totalQty: total, defectRate: total > 0 ? Math.round((r.defectQty / total) * 10000) / 100 : 0 }
    }).sort((a, b) => b.totalQty - a.totalQty)
  }

  private _todayStart(): Date {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }
}

// ── 타입 정의 ────────────────────────────────────────────────
export interface TactTimeRow {
  stepId:          string
  routingId:       string
  itemCode:        string
  itemName:        string
  sequence:        number
  operationCode:   string
  operationName:   string
  workCenterName:  string
  standardTimeMin: number
  actualAvgMin:    number | null
  sampleCount:     number
  achieveRatio:    number | null
  status:          'normal' | 'warning' | 'danger' | 'no_data'
}

export interface ProductionAnalysisRow {
  itemCode:    string
  itemName:    string
  goodQty:     number
  defectQty:   number
  totalQty:    number
  defectRate:  number
  reportCount: number
}
