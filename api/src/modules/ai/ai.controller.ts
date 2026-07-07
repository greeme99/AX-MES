import { Controller, Get, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { AiService } from './ai.service'
import { Public } from '../auth/guards/jwt-auth.guard'

@ApiTags('AI 품질예측')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'AI 서비스 상태 확인' })
  health() {
    return this.aiService.getHealth()
  }

  @Public()
  @Get('quality/summary')
  @ApiOperation({ summary: 'AI 품질 KPI 요약' })
  summary() {
    return this.aiService.getQualitySummary()
  }

  @Public()
  @Get('quality/heatmap')
  @ApiOperation({ summary: '작업장 × 품목 불량률 히트맵 + 이상탐지' })
  heatmap() {
    return this.aiService.getQualityHeatmap()
  }

  @Public()
  @Get('quality/trend')
  @ApiOperation({ summary: '불량률 추이 + 선형회귀 예측선' })
  @ApiQuery({ name: 'workCenterId', required: false })
  @ApiQuery({ name: 'itemId',       required: false })
  @ApiQuery({ name: 'days',         required: false, type: Number })
  trend(
    @Query('workCenterId') workCenterId?: string,
    @Query('itemId')       itemId?: string,
    @Query('days')         days?: string,
  ) {
    return this.aiService.getQualityTrend(workCenterId, itemId, days ? parseInt(days) : 14)
  }

  @Public()
  @Get('quality/anomalies')
  @ApiOperation({ summary: '현재 이상탐지 알람 목록' })
  anomalies() {
    return this.aiService.getQualityAnomalies()
  }
}
