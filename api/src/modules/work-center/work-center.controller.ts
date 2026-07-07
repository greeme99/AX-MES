import { Controller, Get, Post, Patch, Delete, Param, Query, Body, HttpCode, HttpStatus } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger'
import { WorkCenterService } from './work-center.service'
import { CreateWorkCenterDto } from './dto/create-work-center.dto'
import { UpdateWorkCenterDto } from './dto/update-work-center.dto'
import { PaginationDto } from '@/common/dto/pagination.dto'

@ApiTags('WorkCenter – 작업장')
@Controller('work-centers')
export class WorkCenterController {
  constructor(private readonly workCenterService: WorkCenterService) {}

  @Get()
  @ApiOperation({ summary: '작업장 목록 (설비 포함)' })
  findAll(@Query() query: PaginationDto) {
    return this.workCenterService.findAll(query)
  }

  @Get(':id')
  @ApiOperation({ summary: '작업장 단건 (설비 + 공정 통계)' })
  findOne(@Param('id') id: string) {
    return this.workCenterService.findOne(id)
  }

  @Get(':id/daily-status')
  @ApiOperation({ summary: '금일 작업장 가동 현황 (OEE 기초)' })
  @ApiParam({ name: 'id', description: 'WorkCenter CUID' })
  getDailyStatus(@Param('id') id: string) {
    return this.workCenterService.getDailyStatus(id)
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '작업장 등록' })
  create(@Body() dto: CreateWorkCenterDto) {
    return this.workCenterService.create(dto)
  }

  @Patch(':id')
  @ApiOperation({ summary: '작업장 수정' })
  update(@Param('id') id: string, @Body() dto: UpdateWorkCenterDto) {
    return this.workCenterService.update(id, dto)
  }

  @Delete(':id')
  @ApiOperation({ summary: '작업장 비활성화' })
  remove(@Param('id') id: string) {
    return this.workCenterService.remove(id)
  }
}
