import { Controller, Get, Post, Patch, Delete, Body, Param, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { BomService } from './bom.service'

@ApiTags('BOM – 제조설계')
@Controller('boms')
export class BomController {
  constructor(private readonly svc: BomService) {}

  @Get('summary')
  @ApiOperation({ summary: 'BOM 현황 요약' })
  summary() { return this.svc.getSummary() }

  @Get()
  @ApiOperation({ summary: 'BOM 목록 조회' })
  list(
    @Query('q')         q?: string,
    @Query('itemType')  itemType?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('page')      page?: string,
    @Query('limit')     limit?: string,
  ) {
    return this.svc.listBoms({
      q, itemType,
      activeOnly: activeOnly !== 'false',
      page:  page  ? parseInt(page,  10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    })
  }

  @Get('by-item/:itemId')
  @ApiOperation({ summary: '품목의 최신 BOM 조회' })
  getByItem(@Param('itemId') itemId: string) {
    return this.svc.getBomByItem(itemId)
  }

  @Get(':id')
  @ApiOperation({ summary: 'BOM 상세 (라인 포함)' })
  getOne(@Param('id') id: string) {
    return this.svc.getBom(id)
  }

  @Post()
  @ApiOperation({ summary: 'BOM 생성' })
  create(@Body() dto: {
    parentItemId: string
    version?: string
    note?: string
    lines?: Array<{
      sequence: number
      componentItemId: string
      quantity: number
      scrapRate?: number
      note?: string
    }>
  }) {
    return this.svc.createBom(dto)
  }

  @Patch(':id/lines')
  @ApiOperation({ summary: 'BOM 라인 일괄 교체 (설계변경)' })
  updateLines(
    @Param('id') id: string,
    @Body() dto: { lines: Array<{ sequence: number; componentItemId: string; quantity: number; scrapRate?: number; note?: string }> },
  ) {
    return this.svc.updateBomLines(id, dto.lines)
  }

  @Patch(':id/deactivate')
  @ApiOperation({ summary: 'BOM 비활성화' })
  deactivate(@Param('id') id: string) {
    return this.svc.deactivateBom(id)
  }
}
