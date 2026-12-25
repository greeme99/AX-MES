import {
  WebSocketGateway, WebSocketServer,
  SubscribeMessage, OnGatewayConnection, OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets'
import { Namespace, Socket } from 'socket.io'
import { Logger, Optional } from '@nestjs/common'
import { KpiService, DashboardKpi } from './kpi.service'
import { AlarmService, THRESHOLDS } from '../alarm/alarm.service'

const KPI_INTERVAL_MS = 5_000   // 5초 브로드캐스트

/**
 * Return only the count backed by the current MachineStatusLog DOWN query.
 * OEE and observed RUNNING/active-machine availability are different measures.
 */
export function getDownMachineCount(kpi: DashboardKpi): number | null {
  const metric = kpi.equipment.find(item => item.id === 'kpi-eqp-bm')
  if (!metric || metric.category !== '설비' || metric.unit !== '대') return null
  const count = typeof metric.value === 'number' ? metric.value : Number(metric.value)
  return Number.isSafeInteger(count) && count >= 0 ? count : null
}

@WebSocketGateway({
  cors: {
    origin: [
      'http://localhost:3000',
      process.env.FRONTEND_URL ?? 'http://localhost:3000',
    ],
    credentials: true,
  },
  namespace: '/kpi',
})
export class KpiGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Namespace

  private readonly logger = new Logger(KpiGateway.name)
  private intervalId: NodeJS.Timeout | null = null

  constructor(
    private readonly kpiService:  KpiService,
    @Optional() private readonly alarmService?: AlarmService,
  ) {}

  // ── 서버 초기화 후 인터벌 시작 ─────────────────
  afterInit() {
    this.logger.log('KPI WebSocket Gateway initialized')
    this.startBroadcast()
  }

  onModuleDestroy() {
    if (this.intervalId) clearInterval(this.intervalId)
  }

  // ── 클라이언트 연결 ─────────────────────────────
  async handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`)
    // 연결 즉시 현재 KPI 전송 (첫 렌더링 지연 없이)
    try {
      const kpi = await this.kpiService.getDashboardKpi()
      client.emit('kpi:update', kpi)
    } catch (err) {
      this.logger.error('Initial KPI send failed', err)
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`)
  }

  // ── 클라이언트 요청: 즉시 새로고침 ────────────────
  @SubscribeMessage('kpi:request')
  async handleKpiRequest(client: Socket) {
    const kpi = await this.kpiService.getDashboardKpi()
    client.emit('kpi:update', kpi)
  }

  // ── 인터벌 브로드캐스트 (5초) ─────────────────────
  private startBroadcast() {
    this.intervalId = setInterval(async () => {
      try {
        const clientCount = this.server?.sockets?.size ?? 0
        if (clientCount === 0) return   // 연결된 클라이언트 없으면 스킵

        const kpi = await this.kpiService.getDashboardKpi()
        this.server.emit('kpi:update', kpi)

        // KPI 임계값 기반 알람 체크
        if (this.alarmService) {
          await this._checkKpiThresholds(kpi)
        }
      } catch (err) {
        this.logger.error('KPI broadcast error', err)
      }
    }, KPI_INTERVAL_MS)
  }

  // ── KPI 임계값 알람 체크 ──────────────────────────
  private async _checkKpiThresholds(kpi: DashboardKpi) {
    if (!this.alarmService) return

    // ① OEE 체크
    const oeeKpi = kpi.equipment.find(k => k.id === 'kpi-eqp-oee')
    if (oeeKpi) {
      const oee = Number(oeeKpi.value)
      if (oee < THRESHOLDS.OEE_CRITICAL) {
        const alarm = await this.alarmService.create({
          severity: 'CRITICAL', category: 'KPI', code: 'OEE_CRITICAL',
          title: 'OEE 위험 수준',
          message: `현재 OEE ${oee}% — 임계값(${THRESHOLDS.OEE_CRITICAL}%) 미만`,
        })
        if (alarm) this.server.emit('alarm:new', alarm)
      } else if (oee < THRESHOLDS.OEE_WARNING) {
        const alarm = await this.alarmService.create({
          severity: 'WARNING', category: 'KPI', code: 'OEE_WARNING',
          title: 'OEE 경고 수준',
          message: `현재 OEE ${oee}% — 임계값(${THRESHOLDS.OEE_WARNING}%) 미만`,
        })
        if (alarm) this.server.emit('alarm:new', alarm)
      }
    }

    // ② 불량률 체크
    const defectKpi = kpi.quality.find(k => k.id === 'kpi-qual-defect')
    if (defectKpi) {
      const rate = Number(defectKpi.value)
      if (rate > THRESHOLDS.DEFECT_RATE_CRITICAL) {
        const alarm = await this.alarmService.create({
          severity: 'CRITICAL', category: 'KPI', code: 'DEFECT_RATE_CRITICAL',
          title: '불량률 위험 수준',
          message: `현재 불량률 ${rate}% — 임계값(${THRESHOLDS.DEFECT_RATE_CRITICAL}%) 초과`,
        })
        if (alarm) this.server.emit('alarm:new', alarm)
      } else if (rate > THRESHOLDS.DEFECT_RATE_WARNING) {
        const alarm = await this.alarmService.create({
          severity: 'WARNING', category: 'KPI', code: 'DEFECT_RATE_WARNING',
          title: '불량률 경고 수준',
          message: `현재 불량률 ${rate}% — 임계값(${THRESHOLDS.DEFECT_RATE_WARNING}%) 초과`,
        })
        if (alarm) this.server.emit('alarm:new', alarm)
      }
    }

    // ③ DOWN 설비 수 체크
    const downCount = getDownMachineCount(kpi)
    if (downCount !== null) {
      if (downCount >= THRESHOLDS.DOWN_MACHINE_CRITICAL) {
        const alarm = await this.alarmService.create({
          severity: 'CRITICAL', category: 'KPI', code: 'DOWN_MACHINE_CRITICAL',
          title: '다수 설비 DOWN',
          message: `DOWN 설비 ${downCount}대 — 즉시 조치 필요`,
        })
        if (alarm) this.server.emit('alarm:new', alarm)
      }
    }

    // ④ 생산 지연 WO 체크
    const delayKpi = kpi.production.find(k => k.id === 'kpi-prod-delay')
    if (delayKpi) {
      const delayed = Number(delayKpi.value)
      if (delayed > 3) {
        const alarm = await this.alarmService.create({
          severity: 'WARNING', category: 'KPI', code: 'PRODUCTION_DELAY',
          title: '다수 WO 지연',
          message: `${delayed}건의 작업지시가 계획 기간을 초과했습니다`,
        })
        if (alarm) this.server.emit('alarm:new', alarm)
      }
    }
  }

  // ── 외부 서비스(WO/Op Service)에서 호출 – 즉시 emit ──
  async emitKpiUpdate(reason?: string) {
    try {
      const clientCount = this.server?.sockets?.size ?? 0
      if (clientCount === 0) return

      const kpi = await this.kpiService.getDashboardKpi()
      this.server.emit('kpi:update', kpi)
      if (reason) this.logger.debug(`KPI pushed: ${reason}`)
    } catch (err) {
      this.logger.error('KPI emit error', err)
    }
  }

  /** WO 상태 변경 이벤트 – 개별 알림 */
  emitWoStatusChanged(payload: { woNumber: string; prevStatus: string; newStatus: string }) {
    this.server.emit('kpi:wo-status-changed', payload)
  }

  /** Operation 완료 이벤트 – 개별 알림 */
  emitOperationCompleted(payload: { operationId: string; woNumber: string; sequence: number }) {
    this.server.emit('kpi:operation-completed', payload)
  }

  /** 알람 즉시 emit (Machine/WO 서비스에서 호출) */
  emitAlarm(alarm: import('../alarm/alarm.service').Alarm) {
    this.server?.emit('alarm:new', alarm)
  }

  /** 미확인 알람 수 브로드캐스트 */
  emitAlarmCount(count: number) {
    this.server?.emit('alarm:count', { unackCount: count })
  }
}
