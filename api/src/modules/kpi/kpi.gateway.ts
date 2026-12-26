import {
  WebSocketGateway, WebSocketServer,
  SubscribeMessage, OnGatewayConnection, OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets'
import { Namespace, Socket } from 'socket.io'
import { Logger, Optional } from '@nestjs/common'
import { KpiService, DashboardKpi } from './kpi.service'
import { AlarmService, THRESHOLDS } from '../alarm/alarm.service'
import { AxJwtGuard, AuthenticatedUser } from '../auth/guards/ax-jwt.guard'

const KPI_INTERVAL_MS = 5_000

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
    private readonly kpiService: KpiService,
    private readonly authGuard: AxJwtGuard,
    @Optional() private readonly alarmService?: AlarmService,
  ) {}

  afterInit(server: Namespace) {
    server.use((client, next) => {
      // Socket.IO auth payload is sent in the handshake body; never accept bearer tokens from URL/query.
      const token = client.handshake.auth?.token
      if (typeof token !== 'string' || token.length === 0) {
        next(new Error('unauthorized'))
        return
      }
      void this.authGuard.authenticateToken(token).then(user => {
        if (!user || user.source === 'anonymous') {
          next(new Error('unauthorized'))
          return
        }
        client.data.authUser = user
        next()
      }).catch(() => next(new Error('unauthorized')))
    })
    this.logger.log('KPI WebSocket Gateway initialized')
    this.startBroadcast()
  }

  onModuleDestroy() {
    if (this.intervalId) clearInterval(this.intervalId)
  }

  private async revalidate(client: Socket): Promise<boolean> {
    try {
      const token = client.handshake.auth?.token
      const user = typeof token === 'string' ? await this.authGuard.authenticateToken(token) : null
      if (!user || user.source === 'anonymous') {
        client.disconnect(true)
        return false
      }
      // Legacy verification reloads current DB status and role; OIDC follows the existing HTTP verifier.
      client.data.authUser = user as AuthenticatedUser
      return true
    } catch {
      // Fail closed on account/database verification errors without logging the bearer.
      client.disconnect(true)
      return false
    }
  }

  private async emitAuthenticated(event: string, payload: unknown): Promise<void> {
    const clients = [...(this.server?.sockets?.values() ?? [])]
    await Promise.all(clients.map(async client => {
      if (await this.revalidate(client)) client.emit(event, payload)
    }))
  }

  async handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`)
    if (!await this.revalidate(client)) return
    try {
      const kpi = await this.kpiService.getDashboardKpi()
      if (await this.revalidate(client)) client.emit('kpi:update', kpi)
    } catch (err) {
      this.logger.error('Initial KPI send failed', err)
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`)
  }

  @SubscribeMessage('kpi:request')
  async handleKpiRequest(client: Socket) {
    if (!await this.revalidate(client)) return
    try {
      const kpi = await this.kpiService.getDashboardKpi()
      if (await this.revalidate(client)) client.emit('kpi:update', kpi)
    } catch (err) {
      this.logger.error('KPI request failed', err)
    }
  }

  private startBroadcast() {
    this.intervalId = setInterval(async () => {
      try {
        if ((this.server?.sockets?.size ?? 0) === 0) return
        const kpi = await this.kpiService.getDashboardKpi()
        await this.emitAuthenticated('kpi:update', kpi)
        if (this.alarmService) await this._checkKpiThresholds(kpi)
      } catch (err) {
        this.logger.error('KPI broadcast error', err)
      }
    }, KPI_INTERVAL_MS)
  }

  private async _checkKpiThresholds(kpi: DashboardKpi) {
    if (!this.alarmService) return
    const oeeKpi = kpi.equipment.find(k => k.id === 'kpi-eqp-oee')
    if (oeeKpi) {
      const oee = Number(oeeKpi.value)
      if (oee < THRESHOLDS.OEE_CRITICAL) {
        const alarm = await this.alarmService.create({ severity: 'CRITICAL', category: 'KPI', code: 'OEE_CRITICAL',
          title: 'OEE 위험 수준', message: `현재 OEE ${oee}% — 임계값(${THRESHOLDS.OEE_CRITICAL}%) 미만` })
        if (alarm) await this.emitAuthenticated('alarm:new', alarm)
      } else if (oee < THRESHOLDS.OEE_WARNING) {
        const alarm = await this.alarmService.create({ severity: 'WARNING', category: 'KPI', code: 'OEE_WARNING',
          title: 'OEE 경고 수준', message: `현재 OEE ${oee}% — 임계값(${THRESHOLDS.OEE_WARNING}%) 미만` })
        if (alarm) await this.emitAuthenticated('alarm:new', alarm)
      }
    }
    const defectKpi = kpi.quality.find(k => k.id === 'kpi-qual-defect')
    if (defectKpi) {
      const rate = Number(defectKpi.value)
      if (rate > THRESHOLDS.DEFECT_RATE_CRITICAL) {
        const alarm = await this.alarmService.create({ severity: 'CRITICAL', category: 'KPI', code: 'DEFECT_RATE_CRITICAL',
          title: '불량률 위험 수준', message: `현재 불량률 ${rate}% — 임계값(${THRESHOLDS.DEFECT_RATE_CRITICAL}%) 초과` })
        if (alarm) await this.emitAuthenticated('alarm:new', alarm)
      } else if (rate > THRESHOLDS.DEFECT_RATE_WARNING) {
        const alarm = await this.alarmService.create({ severity: 'WARNING', category: 'KPI', code: 'DEFECT_RATE_WARNING',
          title: '불량률 경고 수준', message: `현재 불량률 ${rate}% — 임계값(${THRESHOLDS.DEFECT_RATE_WARNING}%) 초과` })
        if (alarm) await this.emitAuthenticated('alarm:new', alarm)
      }
    }
    const downCount = getDownMachineCount(kpi)
    if (downCount !== null && downCount >= THRESHOLDS.DOWN_MACHINE_CRITICAL) {
      const alarm = await this.alarmService.create({ severity: 'CRITICAL', category: 'KPI', code: 'DOWN_MACHINE_CRITICAL',
        title: '다수 설비 DOWN', message: `DOWN 설비 ${downCount}대 — 즉시 조치 필요` })
      if (alarm) await this.emitAuthenticated('alarm:new', alarm)
    }
    const delayKpi = kpi.production.find(k => k.id === 'kpi-prod-delay')
    if (delayKpi) {
      const delayed = Number(delayKpi.value)
      if (delayed > 3) {
        const alarm = await this.alarmService.create({ severity: 'WARNING', category: 'KPI', code: 'PRODUCTION_DELAY',
          title: '다수 WO 지연', message: `${delayed}건의 작업지시가 계획 기간을 초과했습니다` })
        if (alarm) await this.emitAuthenticated('alarm:new', alarm)
      }
    }
  }

  async emitKpiUpdate(reason?: string) {
    try {
      if ((this.server?.sockets?.size ?? 0) === 0) return
      const kpi = await this.kpiService.getDashboardKpi()
      await this.emitAuthenticated('kpi:update', kpi)
      if (reason) this.logger.debug(`KPI pushed: ${reason}`)
    } catch (err) {
      this.logger.error('KPI emit error', err)
    }
  }

  emitWoStatusChanged(payload: { woNumber: string; prevStatus: string; newStatus: string }) {
    void this.emitAuthenticated('kpi:wo-status-changed', payload)
  }

  emitOperationCompleted(payload: { operationId: string; woNumber: string; sequence: number }) {
    void this.emitAuthenticated('kpi:operation-completed', payload)
  }

  emitAlarm(alarm: import('../alarm/alarm.service').Alarm) {
    void this.emitAuthenticated('alarm:new', alarm)
  }

  emitAlarmCount(count: number) {
    void this.emitAuthenticated('alarm:count', { unackCount: count })
  }
}
