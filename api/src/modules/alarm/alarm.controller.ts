import {
  Controller, Get, Patch, Param, Query, Req,
} from '@nestjs/common'
import { ApiTags, ApiOperation } from '@nestjs/swagger'
import { AlarmService, AlarmSeverity, AlarmCategory } from './alarm.service'
import { WritePermission } from '../auth/guards/access-policy'

type AlarmRequest = { user?: { sub?: string; username?: string } }
const actor = (req: AlarmRequest) => req.user?.username || req.user?.sub || 'system'

@ApiTags('Alarm – 알람/예외')
@Controller('alarms')
export class AlarmController {
  constructor(private readonly alarmService: AlarmService) {}

  // GET /api/alarms?severity=CRITICAL&unackOnly=true&page=1&limit=50
  @Get()
  @ApiOperation({ summary: '알람 목록 (심각도/카테고리/미확인 필터)' })
  findAll(
    @Query('severity')  severity?: AlarmSeverity,
    @Query('category')  category?: AlarmCategory,
    @Query('unackOnly') unackOnly?: string,
    @Query('page')      page?: string,
    @Query('limit')     limit?: string,
  ) {
    return this.alarmService.findAll({
      severity,
      category,
      unackOnly: unackOnly === 'true',
      page:  page  ? parseInt(page)  : undefined,
      limit: limit ? parseInt(limit) : undefined,
    })
  }

  // GET /api/alarms/count
  @Get('count')
  @ApiOperation({ summary: '미확인 알람 수' })
  async getCount() {
    return { unackCount: await this.alarmService.getUnackCount() }
  }

  // PATCH /api/alarms/:id/acknowledge
  @Patch(':id/acknowledge')
  @ApiOperation({ summary: '알람 확인 처리' })
  @WritePermission('alarm:ack')
  acknowledge(@Param('id') id: string, @Req() req: AlarmRequest) {
    return this.alarmService.acknowledge(id, actor(req))
  }

  // PATCH /api/alarms/acknowledge-all
  @Patch('acknowledge-all')
  @ApiOperation({ summary: '전체 알람 확인 처리' })
  @WritePermission('alarm:ack')
  async acknowledgeAll(@Req() req: AlarmRequest) {
    const count = await this.alarmService.acknowledgeAll(actor(req))
    return { acknowledged: count }
  }
}

// 영속 알람 컨트롤러 — /api/alerts (MES_API_명세_상세본 §11, DB 기반)
@ApiTags('Alert – 영속 알람')
@Controller('alerts')
export class AlertController {
  constructor(private readonly alarmService: AlarmService) {}

  // GET /api/alerts/live
  @Get('live')
  @ApiOperation({ summary: '실시간 알람 조회 (DB, OPEN+ACK)' })
  findLive(@Query('limit') limit?: string) {
    return this.alarmService.findLiveAlerts(limit ? parseInt(limit) : undefined)
  }

  // PATCH /api/alerts/:id/ack
  @Patch(':id/ack')
  @ApiOperation({ summary: '알람 확인 처리 (DB, OPEN→ACK)' })
  @WritePermission('alarm:ack')
  ack(@Param('id') id: string, @Req() req: AlarmRequest) {
    return this.alarmService.ackAlert(id, actor(req))
  }
}
