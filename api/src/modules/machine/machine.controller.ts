import { WritePermission } from '../auth/guards/access-policy'
import {
  Controller, Get, Post, Patch, Delete,
  Param, Query, Body, HttpCode, HttpStatus, Req,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger'
import { MachineService } from './machine.service'
import { EquipmentItemReferenceKind } from '@prisma/client'
import { CreateEquipmentItemReferenceDto, UpdateEquipmentItemReferenceDto } from './dto/equipment-item-reference.dto'
import { CreateMachineDto } from './dto/create-machine.dto'
import { UpdateMachineDto } from './dto/update-machine.dto'
import { ChangeMachineStatusDto } from './dto/change-status.dto'
import { CreateMachineEventDto } from './dto/create-machine-event.dto'
import { PaginationDto } from '@/common/dto/pagination.dto'
import { IsOptional, IsString } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'

class QueryMachineDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'WorkCenter ID 필터' })
  @IsOptional()
  @IsString()
  workCenterId?: string

  @ApiPropertyOptional({ description: '활성 설비만 조회' })
  @IsOptional()
  @IsString()
  activeOnly?: string
}

@ApiTags('Machine – 설비')
@WritePermission('machine:*')
@Controller('machines')
export class MachineController {
  constructor(private readonly machineService: MachineService) {}

  @Get()
  @ApiOperation({ summary: '설비 목록 (최신 상태 포함)' })
  findAll(@Query() query: QueryMachineDto) {
    const page = query.page === undefined ? 1 : Number(query.page)
    const limit = query.limit === undefined ? 20 : Number(query.limit)
    return this.machineService.findAll({
      ...query,
      page,
      limit,
      skip: (page - 1) * limit,
      activeOnly: query.activeOnly === 'true',
    })
  }

  // ── 설비 이벤트 (Phase B) — ':id' 라우트보다 먼저 선언 ─────
  @Get('events')
  @ApiOperation({ summary: '설비 이벤트 이력 (machineId/eventType 필터)' })
  @ApiQuery({ name: 'machineId', required: false })
  @ApiQuery({ name: 'eventType', required: false })
  @ApiQuery({ name: 'limit', required: false })
  findEvents(
    @Query('machineId') machineId?: string,
    @Query('eventType') eventType?: string,
    @Query('limit') limit?: string,
  ) {
    return this.machineService.findEvents({
      machineId, eventType, limit: limit ? parseInt(limit) : undefined,
    })
  }

  @Post('events')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: '설비 이벤트 수신 (SCADA/PLC 스텁 — STATUS는 상태머신, ALARM은 알람 연동)' })
  ingestEvent(@Body() dto: CreateMachineEventDto) {
    return this.machineService.ingestEvent(dto)
  }


  @Get('item-references')
  listItemReferences(
    @Query('machineId') machineId?: string,
    @Query('kind') kind?: EquipmentItemReferenceKind,
    @Query('activeOnly') activeOnly?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.machineService.listEquipmentItemReferences({
      machineId,
      kind,
      activeOnly: activeOnly === 'true',
      search,
      page: page === undefined ? undefined : Number(page),
      limit: limit === undefined ? undefined : Number(limit),
    })
  }

  @Get('item-references/:id/history')
  itemReferenceHistory(@Param('id') id: string) { return this.machineService.getEquipmentItemReferenceHistory(id) }

  @Post('item-references')
  @HttpCode(HttpStatus.CREATED)
  createItemReference(@Body() dto: CreateEquipmentItemReferenceDto, @Req() req: any) {
    return this.machineService.createEquipmentItemReference(dto, { id: req.user?.sub || 'anonymous', name: req.user?.username || 'anonymous' })
  }

  @Patch('item-references/:id')
  updateItemReference(@Param('id') id: string, @Body() dto: UpdateEquipmentItemReferenceDto, @Req() req: any) {
    return this.machineService.updateEquipmentItemReference(id, dto, { id: req.user?.sub || 'anonymous', name: req.user?.username || 'anonymous' })
  }

  @Get(':id')
  @ApiOperation({ summary: '설비 단건 (상태 이력 최근 10건)' })
  findOne(@Param('id') id: string) {
    return this.machineService.findOne(id)
  }

  @Get(':id/oee')
  @ApiOperation({ summary: '설비 금일 관측 상태시간 (계획/OEE가 아님)' })
  getOee(@Param('id') id: string) {
    return this.machineService.getOee(id)
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '설비 등록 (초기 상태: IDLE)' })
  create(@Body() dto: CreateMachineDto) {
    return this.machineService.create(dto)
  }

  @Patch(':id')
  @ApiOperation({ summary: '설비 정보 수정' })
  update(@Param('id') id: string, @Body() dto: UpdateMachineDto) {
    return this.machineService.update(id, dto)
  }

  // ── 핵심: 상태머신 전이 ─────────────────────────
  @Patch(':id/status')
  @ApiOperation({
    summary: '설비 상태 변경 (상태머신)',
    description: `
허용 전이:
- RUNNING → IDLE | DOWN | PM | SETUP
- IDLE    → RUNNING | DOWN | PM | SETUP
- SETUP   → RUNNING | IDLE | DOWN
- PM      → IDLE | RUNNING
- DOWN    → IDLE | PM
    `.trim(),
  })
  changeStatus(@Param('id') id: string, @Body() dto: ChangeMachineStatusDto) {
    return this.machineService.changeStatus(id, dto)
  }

  @Delete(':id')
  @ApiOperation({ summary: '설비 비활성화' })
  remove(@Param('id') id: string) {
    return this.machineService.remove(id)
  }
}
