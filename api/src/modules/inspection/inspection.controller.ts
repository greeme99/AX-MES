import { WritePermission } from '../auth/guards/access-policy'
import { Controller, Get, Post, Param, Query, Body, HttpCode, HttpStatus } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { InspectionService, type InspectionQuery } from './inspection.service'
import { CreateInspectionDto } from './dto/create-inspection.dto'

@ApiTags('Inspection – 품질검사')
@WritePermission('quality:*')
@Controller('inspections')
export class InspectionController {
  constructor(private readonly inspectionService: InspectionService) {}

  @Get()
  @ApiOperation({ summary: '검사 목록 (WO / Operation / 결과 필터)' })
  @ApiQuery({ name: 'workOrderId',    required: false })
  @ApiQuery({ name: 'operationId',    required: false })
  @ApiQuery({ name: 'inspectionType', required: false })
  @ApiQuery({ name: 'result',         required: false })
  @ApiQuery({ name: 'page',           required: false, type: Number })
  @ApiQuery({ name: 'limit',          required: false, type: Number })
  findAll(@Query() query: InspectionQuery) {
    return this.inspectionService.findAll(query)
  }

  @Get('monitoring')
  @ApiOperation({ summary: '기간별 공정/출하 검사 모니터링 (실제 검사 레코드 집계)' })
  getMonitoring(@Query() query: { inspectionType?: string; from?: string; to?: string; groupBy?: string }) {
    return this.inspectionService.getMonitoring(query)
  }

  @Get('by-operation/:operationId')
  @ApiOperation({ summary: '공정별 검사 목록' })
  findByOperation(@Param('operationId') operationId: string) {
    return this.inspectionService.findByOperation(operationId)
  }

  @Get('summary/work-order/:workOrderId')
  @ApiOperation({ summary: 'WO별 품질 요약 (합격률, 검사 건수)' })
  getSummary(@Param('workOrderId') workOrderId: string) {
    return this.inspectionService.getSummaryByWorkOrder(workOrderId)
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '검사 결과 등록 (합/불 판정)' })
  create(@Body() dto: CreateInspectionDto) {
    return this.inspectionService.create(dto)
  }
}
