import {
  Controller, Get, Post, Patch, Delete,
  Param, Query, Body, HttpCode, HttpStatus,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger'
import { ItemService } from './item.service'
import { CreateItemDto } from './dto/create-item.dto'
import { UpdateItemDto } from './dto/update-item.dto'
import { QueryItemDto } from './dto/query-item.dto'

@ApiTags('Item – 품목 마스터')
@Controller('items')
export class ItemController {
  constructor(private readonly itemService: ItemService) {}

  // GET /api/items?page=1&limit=20&itemType=PRODUCT&search=전자
  @Get()
  @ApiOperation({ summary: '품목 목록 조회 (페이지네이션 + 필터)' })
  findAll(@Query() query: QueryItemDto) {
    return this.itemService.findAll(query)
  }

  // GET /api/items/:id
  @Get(':id')
  @ApiOperation({ summary: '품목 단건 조회 (BOM + Routing 포함)' })
  @ApiParam({ name: 'id', description: 'Item CUID' })
  findOne(@Param('id') id: string) {
    return this.itemService.findOne(id)
  }

  // GET /api/items/code/:itemCode
  @Get('code/:itemCode')
  @ApiOperation({ summary: '품목코드로 조회' })
  findByCode(@Param('itemCode') itemCode: string) {
    return this.itemService.findByCode(itemCode)
  }

  // POST /api/items
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '품목 등록' })
  @ApiResponse({ status: 201, description: '생성됨' })
  @ApiResponse({ status: 409, description: '품목코드 중복' })
  create(@Body() dto: CreateItemDto) {
    return this.itemService.create(dto)
  }

  // PATCH /api/items/:id
  @Patch(':id')
  @ApiOperation({ summary: '품목 수정' })
  update(@Param('id') id: string, @Body() dto: UpdateItemDto) {
    return this.itemService.update(id, dto)
  }

  // DELETE /api/items/:id  (소프트 삭제 – isActive=false)
  @Delete(':id')
  @ApiOperation({ summary: '품목 비활성화 (소프트 삭제)' })
  @ApiResponse({ status: 409, description: '진행 중인 작업지시 존재 시 불가' })
  remove(@Param('id') id: string) {
    return this.itemService.remove(id)
  }
}
