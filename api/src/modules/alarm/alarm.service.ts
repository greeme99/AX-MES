import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { serializable } from '../../common/db/serializable'

// ── 알람 타입 정의 ────────────────────────────────────────────
export type AlarmSeverity = 'CRITICAL' | 'WARNING' | 'INFO'
export type AlarmCategory = 'MACHINE' | 'WORK_ORDER' | 'QUALITY' | 'KPI' | 'INVENTORY'

export interface Alarm {
  id:          string
  severity:    AlarmSeverity
  category:    AlarmCategory
  code:        string          // e.g. MACHINE_DOWN, WO_ON_HOLD
  title:       string
  message:     string
  sourceId?:   string          // machineId, woId 등 참조
  sourceRef?:  string          // machineCode, woNumber 등 사람 가독성 식별자
  createdAt:   string
  acknowledgedAt?: string
  acknowledgedBy?: string
  dbId?:       string          // 영속화된 Alert 레코드 ID (Phase A 이중화)
}

// ── 임계값 ────────────────────────────────────────────────────
export const THRESHOLDS = {
  OEE_WARNING:       70,   // OEE < 70% → WARNING
  OEE_CRITICAL:      60,   // OEE < 60% → CRITICAL
  DEFECT_RATE_WARNING: 3,  // 불량률 > 3% → WARNING
  DEFECT_RATE_CRITICAL: 5, // 불량률 > 5% → CRITICAL
  DOWN_MACHINE_CRITICAL: 2,// DOWN 설비 2대 이상 → CRITICAL
}

@Injectable()
export class AlarmService {
  private readonly logger = new Logger(AlarmService.name)

  constructor(private readonly prisma: PrismaService) {}

  // 중복 방지: 동일 code + sourceId 에 대한 최근 5분 내 알람 억제
  private readonly DEDUP_MS = 5 * 60 * 1000

  // ── 알람 생성 ─────────────────────────────────────────────
  async create(input: Omit<Alarm, 'id' | 'createdAt'>): Promise<Alarm> {
    const sourceId = input.sourceId ?? input.sourceRef ?? 'unknown'
    const since = new Date(Date.now() - this.DEDUP_MS)
    // Serializable DB dedup closes the cross-instance race and makes create durable
    // before the caller emits the event or can acknowledge it.
    const row = await serializable(this.prisma, async tx => {
      const existing = await tx.alert.findFirst({
        where: { code: input.code, sourceId, status: 'OPEN', createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
      })
      if (existing) return existing
      return tx.alert.create({ data: {
        alertType: input.category, severity: input.severity, code: input.code,
        title: input.title, sourceType: input.category, sourceId, sourceRef: input.sourceRef,
        message: input.message,
      } })
    }, true)
    const alarm = this.toAlarm(row)
    this.logger.warn(`[${alarm.severity}] ${alarm.code}: ${alarm.message}`)
    return alarm
  }

  private toAlarm(row: { id: string; alertType: string; severity: string; code: string | null; title: string | null; sourceType: string; sourceId: string; sourceRef: string | null; message: string; createdAt: Date; status: string; acknowledgedAt: Date | null; acknowledgedBy: string | null }): Alarm {
    const type = row.alertType === 'EQUIPMENT' ? 'MACHINE' : row.alertType
    const category = (['MACHINE', 'WORK_ORDER', 'QUALITY', 'KPI', 'INVENTORY'].includes(type)
      ? type : (['MACHINE', 'WORK_ORDER', 'QUALITY', 'KPI', 'INVENTORY'].includes(row.sourceType) ? row.sourceType : 'KPI')) as AlarmCategory
    const severity = (['CRITICAL', 'WARNING', 'INFO'].includes(row.severity) ? row.severity : 'INFO') as AlarmSeverity
    const [legacyTitle, ...legacyMessage] = row.message.split(': ')
    return {
      id: row.id, dbId: row.id, severity, category, code: row.code ?? row.alertType,
      title: row.title ?? legacyTitle, message: row.title ? row.message : (legacyMessage.join(': ') || row.message),
      sourceId: row.sourceId === 'unknown' ? undefined : row.sourceId, sourceRef: row.sourceRef ?? undefined,
      createdAt: row.createdAt.toISOString(),
      ...(row.acknowledgedAt ? { acknowledgedAt: row.acknowledgedAt.toISOString() } : {}),
      ...(row.acknowledgedBy ? { acknowledgedBy: row.acknowledgedBy } : {}),
    }
  }

  // ── 조회 ─────────────────────────────────────────────────
  async findAll(opts?: {
    severity?:     AlarmSeverity
    category?:     AlarmCategory
    unackOnly?:    boolean
    page?:         number
    limit?:        number
  }): Promise<{ data: Alarm[]; total: number; unackCount: number }> {
    const page = Math.max(1, opts?.page ?? 1)
    const limit = Math.min(200, Math.max(1, opts?.limit ?? 50))
    const where = {
      ...(opts?.severity ? { severity: opts.severity } : {}),
      ...(opts?.category ? { alertType: opts.category } : {}),
      ...(opts?.unackOnly ? { status: 'OPEN' as const } : {}),
    }
    const [rows, total, unackCount] = await Promise.all([
      this.prisma.alert.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.alert.count({ where }),
      this.prisma.alert.count({ where: { status: 'OPEN' } }),
    ])
    return { data: rows.map(row => this.toAlarm(row)), total, unackCount }
  }

  getUnackCount(): Promise<number> {
    return this.prisma.alert.count({ where: { status: 'OPEN' } })
  }

  // ── 확인 (개별) ────────────────────────────────────────────
  async acknowledge(id: string, by: string): Promise<Alarm | null> {
    const result = await this.prisma.alert.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'ACK', acknowledgedBy: by, acknowledgedAt: new Date() },
    })
    const row = await this.prisma.alert.findUnique({ where: { id } })
    if (!row) return null
    if (result.count > 0) return this.toAlarm(row)
    return this.toAlarm(row)
  }

  // ── 전체 확인 ────────────────────────────────────────────
  async acknowledgeAll(by: string): Promise<number> {
    const result = await this.prisma.alert.updateMany({
      where: { status: 'OPEN' },
      data: { status: 'ACK', acknowledgedBy: by, acknowledgedAt: new Date() },
    })
    return result.count
  }

  // ── DB Alert 조회 (영속 알람 — /alerts/live) ────────────────
  async findLiveAlerts(limit = 50) {
    return this.prisma.alert.findMany({
      where: { status: { in: ['OPEN', 'ACK'] } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })
  }

  // ── DB Alert 확인 처리 (OPEN → ACK, 역방향 금지) ───────────
  async ackAlert(id: string, by = 'system') {
    await this.prisma.alert.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'ACK', acknowledgedBy: by, acknowledgedAt: new Date() },
    })
    return this.prisma.alert.findUnique({ where: { id } })
  }
}
