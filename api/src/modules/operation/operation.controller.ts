import { WritePermission } from '../auth/guards/access-policy'
import {
  Controller, Get, Post, Patch,
  Param, Body, HttpCode, HttpStatus, Req,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger'
import { OperationService } from './operation.service'
import { ChangeOpStatusDto } from './dto/change-op-status.dto'
import { ReportResultDto } from './dto/report-result.dto'
import type { AuthenticatedUser } from '../auth/guards/ax-jwt.guard'

@ApiTags('Operation – 공정지시')
@WritePermission('op:*')
@Controller('operations')
export class OperationController {
  constructor(private readonly operationService: OperationService) {}

  // GET /api/operations/by-work-order/:workOrderId
  @Get('by-work-order/:workOrderId')
  @ApiOperation({ summary: '작업지시별 전체 공정 목록 (순서대로)' })
  findByWorkOrder(@Param('workOrderId') workOrderId: string) {
    return this.operationService.findByWorkOrder(workOrderId)
  }

  // GET /api/operations/:id
  @Get(':id')
  @ApiOperation({ summary: '공정 단건 (실적 + 검사 + 노무 포함)' })
  findOne(@Param('id') id: string) {
    return this.operationService.findOne(id)
  }

  // PATCH /api/operations/:id/status
  @Patch(':id/status')
  @ApiOperation({
    summary: '공정 상태 변경 (상태머신)',
    description: `
허용 전이:
WAITING     → IN_PROGRESS (선행 공정 완료 체크)
WAITING     → SKIPPED     (reason 필수)
IN_PROGRESS → COMPLETED

IN_PROGRESS 시:
  - machineId: 투입 설비 연결
  - operatorId: LaborLog 시작 기록
  - WO가 RELEASED면 IN_PROGRESS 자동 전이

COMPLETED 시:
  - LaborLog 자동 종료
  - WO completedQty 자동 집계 (최종 공정)
    `.trim(),
  })
  changeStatus(@Param('id') id: string, @Body() dto: ChangeOpStatusDto) {
    return this.operationService.changeStatus(id, dto)
  }

  // POST /api/operations/:id/results
  @WritePermission('op:result')
  @Post(':id/results')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '생산 실적 보고 (양품/불량 수량 입력)' })
  @ApiResponse({ status: 400, description: 'IN_PROGRESS 아닌 상태에서 보고 시 오류' })
  reportResult(@Param('id') id: string, @Body() dto: ReportResultDto, @Req() req: { user: AuthenticatedUser }) {
    return this.operationService.reportResult(id, dto, req.user.sub)
  }
}
