import { Controller, Get, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { ShipmentService } from './shipment.service'

type ShipmentStatus = 'PLANNED' | 'IN_PROGRESS' | 'PARTIAL' | 'COMPLETED' | 'CANCELLED'

@ApiTags('Shipment – 물류·출하')
@Controller('shipments')
export class ShipmentController {
  constructor(private readonly svc: ShipmentService) {}

  // GET /api/shipments
  @Get()
  @ApiOperation({ summary: '출하 목록 조회' })
  list(
    @Query('status')   status?:   ShipmentStatus,
    @Query('customer') customer?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo')   dateTo?:   string,
    @Query('page')     page?:     string,
    @Query('limit')    limit?:    string,
  ) {
    return this.svc.listShipments({
      status, customer, dateFrom, dateTo,
      page:  page  ? parseInt(page,  10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    })
  }

  // GET /api/shipments/summary
  @Get('summary')
  @ApiOperation({ summary: '출하 현황 요약 (당일 포함)' })
  summary() {
    return this.svc.getTodaySummary()
  }

  // GET /api/shipments/by-item
  @Get('by-item')
  @ApiOperation({ summary: '모델별 출하 실적 집계' })
  byItem() {
    return this.svc.getShipmentByItem()
  }

  // GET /api/shipments/moves
  @Get('moves')
  @ApiOperation({ summary: '이동지시 목록 조회' })
  listMoves(
    @Query('status')   status?:   string,
    @Query('moveType') moveType?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo')   dateTo?:   string,
    @Query('page')     page?:     string,
    @Query('limit')    limit?:    string,
  ) {
    return this.svc.listMoves({
      status, moveType, dateFrom, dateTo,
      page:  page  ? parseInt(page,  10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    })
  }

  // GET /api/shipments/moves/summary
  @Get('moves/summary')
  @ApiOperation({ summary: '이동지시 처리 현황 요약' })
  moveSummary() {
    return this.svc.getMoveSummary()
  }
}
