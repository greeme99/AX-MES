// ERP 통합 REST 컨트롤러 — /api/integration/erp/* (MES_API_명세_상세본 §10)
import { Controller, Post, Body } from '@nestjs/common'
import { ApiTags, ApiOperation } from '@nestjs/swagger'
import { IntegrationService } from './integration.service'
import { ErpOrdersSyncDto, ErpItemsSyncDto } from './dto/erp-sync.dto'

@ApiTags('Integration – ERP 연계')
@Controller('integration')
export class IntegrationController {
  constructor(private readonly svc: IntegrationService) {}

  @Post('erp/orders/sync')
  @ApiOperation({ summary: 'ERP 수주 동기화 (upsert by erpOrderNo, 실패 항목 skipped 리포트)' })
  syncOrders(@Body() dto: ErpOrdersSyncDto) {
    return this.svc.syncOrders(dto)
  }

  @Post('erp/items/sync')
  @ApiOperation({ summary: 'ERP 품목 동기화 (upsert by itemCode)' })
  syncItems(@Body() dto: ErpItemsSyncDto) {
    return this.svc.syncItems(dto)
  }
}
