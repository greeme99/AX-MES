import { WritePermission } from '../auth/guards/access-policy'
import {
  Controller, Get, Post, Patch,
  Param, Query, Body, HttpCode, HttpStatus, Req, UnauthorizedException,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger'
import { WorkOrderService } from './work-order.service'
import { CreateWorkOrderDto } from './dto/create-work-order.dto'
import { QueryWorkOrderDto } from './dto/query-work-order.dto'
import { ChangeWoStatusDto } from './dto/change-wo-status.dto'
import { RegisterProductionLotDto } from './dto/register-production-lot.dto'

@ApiTags('WorkOrder – 작업지시')
@WritePermission('wo:*')
@Controller('work-orders')
export class WorkOrderController {
  constructor(private readonly workOrderService: WorkOrderService) {}

  @Post(':id/production-lot')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '신규 MES 소유 파일럿 생산 LOT 등록 (기존 LOT 자동 추정 금지)' })
  registerProductionLot(@Param('id') id: string, @Body() dto: RegisterProductionLotDto, @Req() req: { user?: { sub?: string } }) {
    if (!req.user?.sub) throw new UnauthorizedException('인증 사용자 ID가 필요합니다.')
    return this.workOrderService.registerProductionLot(id, dto.lotNo, req.user.sub)
  }

  // GET /api/work-orders?status=RELEASED&plannedStartFrom=2025-06-01
  @Get()
  @ApiOperation({ summary: '작업지시 목록 (상태/날짜/LOT 필터)' })
  findAll(@Query() query: QueryWorkOrderDto) {
    return this.workOrderService.findAll(query)
  }

  @Get('plan-summary')
  @ApiOperation({ summary: '생산계획 전체 조건 기준 집계 (단위별 수량)' })
  planSummary(@Query() query: QueryWorkOrderDto) { return this.workOrderService.planSummary(query) }

  @Get('by-number/:woNumber')
  @ApiOperation({ summary: '스캐너 입력용 정확한 작업지시 번호 조회 (페이지 제한 없음)' })
  findByNumber(@Param('woNumber') woNumber: string) { return this.workOrderService.findByNumber(woNumber) }

  // GET /api/work-orders/:id
  @Get(':id')
  @ApiOperation({ summary: '작업지시 단건 (Operation + 자재투입 포함)' })
  findOne(@Param('id') id: string) {
    return this.workOrderService.findOne(id)
  }

  // GET /api/work-orders/:id/summary
  @Get(':id/summary')
  @ApiOperation({ summary: '작업지시 진척 요약 (진행률, 품질, 타임라인)' })
  getSummary(@Param('id') id: string) {
    return this.workOrderService.getSummary(id)
  }

  // POST /api/work-orders
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '작업지시 생성 (WO 번호/LOT 자동 생성, 상태: PLANNED)' })
  @ApiResponse({ status: 201, description: 'WorkOrder 생성됨' })
  create(@Body() dto: CreateWorkOrderDto) {
    return this.workOrderService.create(dto)
  }

  // PATCH /api/work-orders/:id/status
  @Patch(':id/status')
  @ApiOperation({
    summary: '작업지시 상태 변경 (상태머신)',
    description: `
허용 전이:
PLANNED     → RELEASED | CANCELLED
RELEASED    → IN_PROGRESS | CANCELLED
IN_PROGRESS → ON_HOLD | COMPLETED
ON_HOLD     → IN_PROGRESS | CANCELLED
COMPLETED   → CLOSED

RELEASED 전이 시: Routing → Operation 자동 생성
COMPLETED 전이 시: 미완료 Operation 있으면 오류
    `.trim(),
  })
  @ApiParam({ name: 'id', description: 'WorkOrder CUID' })
  changeStatus(@Param('id') id: string, @Body() dto: ChangeWoStatusDto) {
    return this.workOrderService.changeStatus(id, dto)
  }

  @Get('lot/search')
  @ApiOperation({ summary: 'LOT 번호 / WO 번호 검색 (Traceability)' })
  searchLots(@Query('q') q: string) {
    return this.workOrderService.searchLots(q ?? '')
  }

  @Get('lot/trace/:lotNo')
  @ApiOperation({ summary: 'LOT 계보 전체 추적 (공정 → 실적 → 검사)' })
  getLotTrace(@Param('lotNo') lotNo: string) {
    return this.workOrderService.getLotTrace(lotNo)
  }
}
