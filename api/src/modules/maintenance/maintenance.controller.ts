import { WritePermission } from '../auth/guards/access-policy'
import {
  Controller, Get, Post, Patch,
  Param, Body, Query,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { MaintenanceService } from './maintenance.service'
import { CreateMaintenanceDto } from './dto/create-maintenance.dto'
import { UpdateMaintenanceDto } from './dto/update-maintenance.dto'

@ApiTags('maintenance')
@WritePermission('pm:*')
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly svc: MaintenanceService) {}

  @Get()
  @ApiOperation({ summary: 'PM 목록 (machineId / status / type 필터)' })
  @ApiQuery({ name: 'machineId', required: false })
  @ApiQuery({ name: 'status',    required: false })
  @ApiQuery({ name: 'type',      required: false })
  @ApiQuery({ name: 'limit',     required: false })
  @ApiQuery({ name: 'page',      required: false })
  @ApiQuery({ name: 'search',    required: false })
  findAll(
    @Query('machineId') machineId?: string,
    @Query('status')    status?: string,
    @Query('type')      type?: string,
    @Query('limit')     limit?: string,
    @Query('page')      page?: string,
    @Query('search')    search?: string,
  ) {
    return this.svc.findAll({
      machineId,
      status,
      type,
      limit: limit ? parseInt(limit, 10) : undefined,
      page: page ? parseInt(page, 10) : undefined,
      search,
    })
  }

  @Get('paged')
  @ApiOperation({ summary: 'PM 목록 페이지 및 전체 건수 조회' })
  @ApiQuery({ name: 'machineId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  findPaged(
    @Query('machineId') machineId?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.findPaged({
      machineId,
      status,
      type,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    })
  }

  @Get('summary')
  @ApiOperation({ summary: 'PM 현황 요약 (전체 집계)' })
  getSummary() {
    return this.svc.getSummary()
  }

  @Get(':id')
  @ApiOperation({ summary: 'PM 단건 조회' })
  findOne(@Param('id') id: string) {
    return this.svc.findOne(id)
  }

  @Post()
  @ApiOperation({ summary: 'PM 요청 생성' })
  create(@Body() dto: CreateMaintenanceDto) {
    return this.svc.create(dto)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'PM 상태 전이 / 작업 결과 기록' })
  update(@Param('id') id: string, @Body() dto: UpdateMaintenanceDto) {
    return this.svc.update(id, dto)
  }
}
