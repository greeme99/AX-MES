import { WritePermission } from '../auth/guards/access-policy'
// 생산오더 REST 컨트롤러 — /api/production-orders (MES_API_명세_상세본 §5)
import { Controller, Get, Post, Patch, Param, Body, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { ProductionOrderService } from './production-order.service'
import { ChangePoStatusDto, CreateWoFromPoDto } from './dto/production-order.dto'

@ApiTags('ProductionOrder – 생산오더 (ERP)')
@WritePermission('wo:*')
@Controller('production-orders')
export class ProductionOrderController {
  constructor(private readonly svc: ProductionOrderService) {}

  @Get()
  @ApiOperation({ summary: '생산오더 목록 (status/q/납기 필터, WO 진척 포함)' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'dueFrom', required: false })
  @ApiQuery({ name: 'dueTo', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  findAll(
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('dueFrom') dueFrom?: string,
    @Query('dueTo') dueTo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.findAll({
      status, q, dueFrom, dueTo,
      page: page !== undefined ? Number(page) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined,
    })
  }

  @Get('summary')
  @ApiOperation({ summary: '생산오더 KPI 요약 (상태별/지연)' })
  getSummary() {
    return this.svc.getSummary()
  }

  @Get(':id')
  @ApiOperation({ summary: '생산오더 상세 (연결 WO 포함)' })
  findOne(@Param('id') id: string) {
    return this.svc.findOne(id)
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '생산오더 상태 변경 (상태머신)' })
  changeStatus(@Param('id') id: string, @Body() dto: ChangePoStatusDto) {
    return this.svc.changeStatus(id, dto)
  }

  @Post(':id/work-orders')
  @ApiOperation({ summary: '오더에서 작업지시 생성·연결 (잔량 기본)' })
  createWorkOrder(@Param('id') id: string, @Body() dto: CreateWoFromPoDto) {
    return this.svc.createWorkOrder(id, dto)
  }
}
