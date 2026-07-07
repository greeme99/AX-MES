import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'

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
  private alarms: Alarm[] = []
  private readonly MAX_ALARMS = 200

  constructor(private readonly prisma: PrismaService) {}

  // 중복 방지: 동일 code + sourceId 에 대한 최근 5분 내 알람 억제
  private readonly DEDUP_MS = 5 * 60 * 1000

  // ── 알람 생성 ─────────────────────────────────────────────
  create(input: Omit<Alarm, 'id' | 'createdAt'>): Alarm {
    // 중복 체크
    const now = Date.now()
    const isDup = this.alarms.some(a =>
      a.code === input.code &&
      a.sourceId === input.sourceId &&
      !a.acknowledgedAt &&
      (now - new Date(a.createdAt).getTime()) < this.DEDUP_MS
    )
    if (isDup) return this.alarms.find(
      a => a.code === input.code && a.sourceId === input.sourceId && !a.acknowledgedAt
    )!

    const alarm: Alarm = {
      ...input,
      id: `alarm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    }

    this.alarms.unshift(alarm)

    // 최대 200개 유지
    if (this.alarms.length > this.MAX_ALARMS) {
      this.alarms = this.alarms.slice(0, this.MAX_ALARMS)
    }

    // DB 병행 기록 (Phase A 이중화 — 실패해도 인메모리 동작 유지)
    this.prisma.alert
      .create({
        data: {
          alertType: alarm.category,
          severity: alarm.severity,
          sourceType: alarm.category,
          sourceId: alarm.sourceId ?? alarm.sourceRef ?? 'unknown',
          message: `${alarm.title}: ${alarm.message}`,
        },
      })
      .then((row) => { alarm.dbId = row.id })
      .catch((err) => this.logger.warn(`Alert 영속화 실패: ${err.message}`))

    this.logger.warn(`[${alarm.severity}] ${alarm.code}: ${alarm.message}`)
    return alarm
  }

  // ── 조회 ─────────────────────────────────────────────────
  findAll(opts?: {
    severity?:     AlarmSeverity
    category?:     AlarmCategory
    unackOnly?:    boolean
    page?:         number
    limit?:        number
  }): { data: Alarm[]; total: number; unackCount: number } {
    let filtered = [...this.alarms]

    if (opts?.severity)  filtered = filtered.filter(a => a.severity === opts.severity)
    if (opts?.category)  filtered = filtered.filter(a => a.category === opts.category)
    if (opts?.unackOnly) filtered = filtered.filter(a => !a.acknowledgedAt)

    const total     = filtered.length
    const unackCount = this.alarms.filter(a => !a.acknowledgedAt).length
    const page  = opts?.page  ?? 1
    const limit = opts?.limit ?? 50
    const data  = filtered.slice((page - 1) * limit, page * limit)

    return { data, total, unackCount }
  }

  getUnackCount(): number {
    return this.alarms.filter(a => !a.acknowledgedAt).length
  }

  // ── 확인 (개별) ────────────────────────────────────────────
  acknowledge(id: string, by = 'system'): Alarm | null {
    const alarm = this.alarms.find(a => a.id === id)
    if (!alarm) return null
    alarm.acknowledgedAt = new Date().toISOString()
    alarm.acknowledgedBy = by
    if (alarm.dbId) this._ackDb(alarm.dbId, by)
    return alarm
  }

  // ── 전체 확인 ────────────────────────────────────────────
  acknowledgeAll(by = 'system'): number {
    let count = 0
    for (const a of this.alarms) {
      if (!a.acknowledgedAt) {
        a.acknowledgedAt = new Date().toISOString()
        a.acknowledgedBy = by
        if (a.dbId) this._ackDb(a.dbId, by)
        count++
      }
    }
    return count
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
    const alert = await this.prisma.alert.findUnique({ where: { id } })
    if (!alert) return null
    if (alert.status !== 'OPEN') return alert // 이미 ACK/CLOSED — 상태머신 보호
    return this.prisma.alert.update({
      where: { id },
      data: { status: 'ACK', acknowledgedBy: by, acknowledgedAt: new Date() },
    })
  }

  private _ackDb(dbId: string, by: string): void {
    this.prisma.alert
      .updateMany({
        where: { id: dbId, status: 'OPEN' },
        data: { status: 'ACK', acknowledgedBy: by, acknowledgedAt: new Date() },
      })
      .catch(err => this.logger.warn(`Alert ACK 영속화 실패: ${err.message}`))
  }
}
