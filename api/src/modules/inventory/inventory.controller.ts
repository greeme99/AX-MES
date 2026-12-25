// 재고/WIP REST 컨트롤러 — /api/inventory/* (MES_API_명세_상세본 §8)
import { Controller, Get, Post, Body, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { InventoryService } from './inventory.service'
import { CreateMovementDto } from './dto/create-movement.dto'

@ApiTags('Inventory – 재고/WIP')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly svc: InventoryService) {}

  @Get('stocks')
  @ApiOperation({ summary: '재고 목록 (품목검색/품목ID/위치/부족만 필터)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'itemId', required: false })
  @ApiQuery({ name: 'locationCode', required: false })
  @ApiQuery({ name: 'shortageOnly', required: false })
  @ApiQuery({ name: 'page', required: false, description: 'page와 limit을 함께 지정하면 bounded PagedResult 응답' })
  @ApiQuery({ name: 'limit', required: false })
  findStocks(
    @Query('q') q?: string,
    @Query('itemId') itemId?: string,
    @Query('locationCode') locationCode?: string,
    @Query('shortageOnly') shortageOnly?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.findStocks({
      q, itemId, locationCode, shortageOnly: shortageOnly === 'true',
      page: page === undefined ? undefined : Number(page),
      limit: limit === undefined ? undefined : Number(limit),
    })
  }

  @Get('wip')
  @ApiOperation({ summary: 'WIP 현황 (WO 필터)' })
  @ApiQuery({ name: 'workOrderId', required: false })
  findWip(@Query('workOrderId') workOrderId?: string) {
    return this.svc.findWip(workOrderId)
  }

  @Get('movements')
  @ApiOperation({ summary: '입출고 이력 (stock/item 필터)' })
  @ApiQuery({ name: 'stockId', required: false })
  @ApiQuery({ name: 'itemId', required: false })
  @ApiQuery({ name: 'limit', required: false })
  findMovements(
    @Query('stockId') stockId?: string,
    @Query('itemId') itemId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.findMovements({ stockId, itemId, limit: limit ? parseInt(limit) : undefined })
  }

  @Get('summary')
  @ApiOperation({ summary: '재고 KPI 요약 (부족 품목 수, WIP 총량, 당일 입출고)' })
  getSummary() {
    return this.svc.getSummary()
  }

  @Post('movements')
  @ApiOperation({ summary: '입출고 등록 (RECEIPT/ISSUE/TRANSFER/ADJUST, 재고부족 시 400+알람)' })
  createMovement(@Body() dto: CreateMovementDto) {
    return this.svc.createMovement(dto)
  }
}
