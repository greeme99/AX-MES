import { Controller, Get, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { KpiService } from './kpi.service'

@ApiTags('KPI – 실시간 집계')
@Controller('kpi')
export class KpiController {
  constructor(private readonly kpiService: KpiService) {}

  @Get('dashboard')
  @ApiOperation({ summary: '대시보드 KPI 전체 (REST 폴링용 fallback)' })
  getDashboard() {
    return this.kpiService.getDashboardKpi()
  }

  @Get('production')
  @ApiOperation({ summary: '생산 KPI' })
  getProduction() {
    return this.kpiService.getProductionKpi()
  }

  @Get('quality')
  @ApiOperation({ summary: '품질 KPI' })
  getQuality() {
    return this.kpiService.getQualityKpi()
  }

  @Get('equipment')
  @ApiOperation({ summary: '설비 KPI' })
  getEquipment() {
    return this.kpiService.getEquipmentKpi()
  }

  @Get('summary')
  @ApiOperation({ summary: '현황 요약 카운트' })
  getSummary() {
    return this.kpiService.getSummary()
  }

  @Get('tact-time')
  @ApiOperation({ summary: 'Tact Time 분석 (표준 vs 실적)' })
  getTactTime() {
    return this.kpiService.getTactTimeAnalysis()
  }

  @Get('production-analysis')
  @ApiOperation({ summary: '품목별 생산 실적 집계' })
  @ApiQuery({ name: 'days', required: false, description: '최근 N일 (기본 30)' })
  getProductionAnalysis(@Query('days') days?: string) {
    return this.kpiService.getProductionAnalysis(days !== undefined ? Number(days) : 30)
  }
}
