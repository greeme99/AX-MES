import {
  Controller, Get, Post, Patch, Delete,
  Param, Query, Body, HttpCode, HttpStatus,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { OperatorService, type OperatorQuery } from './operator.service'
import { CreateOperatorDto } from './dto/create-operator.dto'
import { UpdateOperatorDto } from './dto/update-operator.dto'

@ApiTags('Operator – 작업자')
@Controller('operators')
export class OperatorController {
  constructor(private readonly operatorService: OperatorService) {}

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
