import { Controller, Get, Post, Patch, Body, Param, Query } from '@nestjs/common'
import { ApiTags, ApiOperation } from '@nestjs/swagger'
import { RoutingService } from './routing.service'

@ApiTags('Routing – 제조설계')
@Controller('routings')
export class RoutingController {
  constructor(private readonly svc: RoutingService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Routing 현황 요약' })
  summary() { return this.svc.getSummary() }

  @Get()
  @ApiOperation({ summary: 'Routing 목록 조회' })
  list(
    @Query('q')          q?: string,
    @Query('itemType')   itemType?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('page')       page?: string,
    @Query('limit')      limit?: string,
  ) {
    return this.svc.listRoutings({
      q, itemType,
      activeOnly: activeOnly !== 'false',
      page:  page  ? parseInt(page,  10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    })
  }

  @Get('by-item/:itemId')
  @ApiOperation({ summary: '품목의 최신 Routing 조회' })
  getByItem(@Param('itemId') itemId: string) {
    return this.svc.getRoutingByItem(itemId)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Routing 상세 (Steps 포함)' })
  getOne(@Param('id') id: string) {
    return this.svc.getRouting(id)
  }

  @Post()
  @ApiOperation({ summary: 'Routing 생성' })
  create(@Body() dto: {
    itemId: string
    version?: string
    note?: string
    steps?: Array<{
      sequence: number
      operationCode: string
      operationName: string
      workCenterId: string
      standardTimeMin?: number
      setupTimeMin?: number
      isInspection?: boolean
      note?: string
    }>
  }) {
    return this.svc.createRouting(dto)
  }

  @Patch(':id/steps')
  @ApiOperation({ summary: 'Routing Steps 일괄 교체 (공정변경)' })
  updateSteps(
    @Param('id') id: string,
    @Body() dto: { steps: Array<{ sequence: number; operationCode: string; operationName: string; workCenterId: string; standardTimeMin?: number; setupTimeMin?: number; isInspection?: boolean; note?: string }> },
  ) {
    return this.svc.updateSteps(id, dto.steps)
  }

  @Patch(':id/deactivate')
  @ApiOperation({ summary: 'Routing 비활성화' })
  deactivate(@Param('id') id: string) {
    return this.svc.deactivateRouting(id)
  }
}
