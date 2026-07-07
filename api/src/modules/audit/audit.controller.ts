// 감사로그 조회 컨트롤러 — /api/audit-logs (admin 용)
import { Controller, Get, Query } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { AuditService } from './audit.service'

@ApiTags('Audit – 감사로그')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly svc: AuditService) {}

  @Get()
  @ApiOperation({ summary: '감사로그 목록 (targetType/actorId 필터, 페이지네이션)' })
  @ApiQuery({ name: 'targetType', required: false })
  @ApiQuery({ name: 'actorId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  findAll(
    @Query('targetType') targetType?: string,
    @Query('actorId') actorId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.findAll({
      targetType,
      actorId,
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    })
  }

  @Get('summary')
  @ApiOperation({ summary: '감사로그 요약 (총건수, 24h, 액션별)' })
  getSummary() {
    return this.svc.getSummary()
  }
}
