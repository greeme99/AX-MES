import { WritePermission } from '../auth/guards/access-policy'
import {
  Controller, Get, Post, Patch,
  Param, Query, Body, HttpCode, HttpStatus, Req,
} from '@nestjs/common'
import { ApiTags, ApiOperation } from '@nestjs/swagger'
import { NcrService } from './ncr.service'
import { CreateNcrDto } from './dto/create-ncr.dto'
import { CloseNcrDto }  from './dto/close-ncr.dto'
import { NcrStatus }    from '@prisma/client'

@ApiTags('NCR – 부적합/재작업')
@WritePermission('ncr:*')
@Controller('ncr')
export class NcrController {
  constructor(private readonly ncrService: NcrService) {}

  // GET /api/ncr?status=OPEN&workOrderId=xxx
  @Get()
  @ApiOperation({ summary: 'NCR 목록 (상태/WO 필터)' })
  findAll(
    @Query('workOrderId') workOrderId?: string,
    @Query('status')      status?: NcrStatus,
    @Query('page')        page?: string,
    @Query('limit')       limit?: string,
  ) {
    return this.ncrService.findAll({
      workOrderId,
      status,
      page:  page  ? parseInt(page)  : undefined,
      limit: limit ? parseInt(limit) : undefined,
    })
  }

  // GET /api/ncr/:id
  @Get(':id')
  @ApiOperation({ summary: 'NCR 단건 조회' })
  findOne(@Param('id') id: string) {
    return this.ncrService.findOne(id)
  }

  // GET /api/ncr/summary/work-order/:woId
  @Get('summary/work-order/:woId')
  @ApiOperation({ summary: 'WO별 NCR 요약' })
  getSummary(@Param('woId') woId: string) {
    return this.ncrService.getSummaryByWorkOrder(woId)
  }

  // POST /api/ncr
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'NCR 생성 (WO ON_HOLD 또는 IN_PROGRESS 상태)' })
  create(
    @Body() dto: CreateNcrDto,
    @Req() req: { user: { username: string } },
  ) {
    return this.ncrService.create(dto, req.user.username)
  }

  // PATCH /api/ncr/:id/rework-wo
  @Patch(':id/rework-wo')
  @ApiOperation({ summary: '재작업 WO 연결 (disposition=REWORK 시)' })
  linkReworkWo(
    @Param('id')       id: string,
    @Body('reworkWoId') reworkWoId: string,
  ) {
    return this.ncrService.linkReworkWo(id, reworkWoId)
  }

  // PATCH /api/ncr/:id/close
  @Patch(':id/close')
  @ApiOperation({ summary: 'NCR 종결 처리' })
  close(@Param('id') id: string, @Body() dto: CloseNcrDto) {
    return this.ncrService.close(id, dto)
  }
}
