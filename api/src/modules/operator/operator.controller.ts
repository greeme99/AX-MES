import {
  Controller, Get, Post, Patch, Delete,
  Param, Query, Body, HttpCode, HttpStatus, Req,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { OperatorService, type OperatorQuery } from './operator.service'
import { CreateOperatorDto } from './dto/create-operator.dto'
import { UpdateOperatorDto } from './dto/update-operator.dto'
import { ChangeBadgePinDto, ResetBadgePinDto, VerifyBadgeDto } from './dto/badge.dto'
import { WritePermission } from '../auth/guards/access-policy'
import type { AuthenticatedUser } from '../auth/guards/ax-jwt.guard'

@ApiTags('Operator – 작업자')
@Controller('operators')
export class OperatorController {
  constructor(private readonly operatorService: OperatorService) {}

  @WritePermission('*')
  @Post(':id/badge-pin/reset')
  @ApiOperation({ summary: '관리자: 임시 배지 PIN 발급·재설정' })
  resetBadgePin(@Param('id') id: string, @Body() dto: ResetBadgePinDto) {
    return this.operatorService.resetBadgePin(id, dto.temporaryPin)
  }

  @WritePermission('op:result')
  @Post('badge-pin/change')
  @ApiOperation({ summary: '작업자: 임시 PIN을 개인 PIN으로 변경' })
  changeBadgePin(@Body() dto: ChangeBadgePinDto) {
    return this.operatorService.changeBadgePin(dto.employeeNo, dto.currentPin, dto.newPin)
  }

  @WritePermission('op:result')
  @Post('badge-pin/verify')
  @ApiOperation({ summary: '배지·PIN 별도 검증 후 공정별 일회성 증명 발급' })
  verifyBadge(@Body() dto: VerifyBadgeDto, @Req() req: { user: AuthenticatedUser }) {
    return this.operatorService.verifyBadge(dto.employeeNo, dto.pin, dto.operationId, req.user.sub)
  }

  @Get()
  @ApiOperation({ summary: '작업자 목록 (페이지네이션 + 검색)' })
  @ApiQuery({ name: 'page',       required: false, type: Number })
  @ApiQuery({ name: 'limit',      required: false, type: Number })
  @ApiQuery({ name: 'search',     required: false, type: String, description: '사번/이름/부서 검색' })
  @ApiQuery({ name: 'department', required: false, type: String })
  @ApiQuery({ name: 'isActive',   required: false, type: Boolean })
  findAll(@Query() query: OperatorQuery) {
    return this.operatorService.findAll(query)
  }

  @Get(':id')
  @ApiOperation({ summary: '작업자 단건 조회' })
  findOne(@Param('id') id: string) {
    return this.operatorService.findOne(id)
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '작업자 등록' })
  create(@Body() dto: CreateOperatorDto) {
    return this.operatorService.create(dto)
  }

  @Patch(':id')
  @ApiOperation({ summary: '작업자 정보 수정' })
  update(@Param('id') id: string, @Body() dto: UpdateOperatorDto) {
    return this.operatorService.update(id, dto)
  }

  @Delete(':id')
  @ApiOperation({ summary: '작업자 비활성화' })
  remove(@Param('id') id: string) {
    return this.operatorService.remove(id)
  }
}
