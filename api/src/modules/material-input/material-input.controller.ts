import { WritePermission } from '../auth/guards/access-policy'
import {
  Controller, Get, Post, Patch, Delete,
  Param, Body, Query, Req,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { MaterialInputService } from './material-input.service'
import { CreateMaterialInputDto } from './dto/create-material-input.dto'
import { UpdateMaterialInputDto } from './dto/update-material-input.dto'
import { VerifyMaterialScanDto } from './dto/verify-material-scan.dto'
import { MaterialScanGateService } from './material-scan-gate.service'
import type { AuthenticatedUser } from '../auth/guards/ax-jwt.guard'

@ApiTags('material-inputs')
@WritePermission('material:*')
@Controller('material-inputs')
export class MaterialInputController {
  constructor(private readonly svc: MaterialInputService, private readonly scanGate: MaterialScanGateService) {}

  @Get('scan-gate/status')
  @ApiOperation({ summary: '파일럿 자재 스캔 게이트 적용 상태' })
  scanGateStatus() { return this.scanGate.status() }

  @Post('scan-gate/verify')
  @ApiOperation({ summary: 'WMS 원천 LOT·재고 및 현재 BOM 대조 후 일회성 스캔 증명 발급' })
  verifyScan(@Body() dto: VerifyMaterialScanDto, @Req() req: { user: AuthenticatedUser }) {
    return this.scanGate.verify(dto, req.user.sub)
  }

  @Get()
  @ApiOperation({ summary: '자재투입 목록 (workOrderId 필터)' })
  @ApiQuery({ name: 'workOrderId', required: false })
  findAll(@Query('workOrderId') workOrderId?: string) {
    return this.svc.findAll(workOrderId)
  }

  @Get('kitting-status/:workOrderId')
  @ApiOperation({ summary: 'WO별 Full-kitting 달성률' })
  getKittingStatus(@Param('workOrderId') workOrderId: string) {
    return this.svc.getKittingStatus(workOrderId)
  }

  @Get('lot-trace')
  @ApiOperation({ summary: '현재 자재투입 기록의 품목+LOT 정확 역조회 (재고/출하 검증 아님)' })
  @ApiQuery({ name: 'itemId', required: true })
  @ApiQuery({ name: 'lotNo', required: true })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  traceLot(@Query('itemId') itemId: string, @Query('lotNo') lotNo: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.svc.traceLot(itemId, lotNo, page === undefined ? 1 : Number(page), limit === undefined ? 50 : Number(limit))
  }

  @Get('bom-reference/:workOrderId')
  @ApiOperation({ summary: '현재 유효 BOM과 WO 실투입 기록의 조회용 참고 대조 (WO BOM 스냅샷 아님)' })
  bomReference(@Param('workOrderId') workOrderId: string) {
    return this.svc.bomReference(workOrderId)
  }

  @Get(':id')
  @ApiOperation({ summary: '자재투입 단건 조회' })
  findOne(@Param('id') id: string) {
    return this.svc.findOne(id)
  }

  @Post()
  @ApiOperation({ summary: '자재투입 등록' })
  create(@Body() dto: CreateMaterialInputDto, @Req() req: { user: AuthenticatedUser }) {
    return this.svc.create(dto, req.user.sub)
  }

  @Patch(':id')
  @ApiOperation({ summary: '실투입량 업데이트' })
  update(@Param('id') id: string, @Body() dto: UpdateMaterialInputDto, @Req() req: { user: AuthenticatedUser }) {
    return this.svc.update(id, dto, req.user.sub)
  }

  @Delete(':id')
  @ApiOperation({ summary: '자재투입 삭제' })
  remove(@Param('id') id: string) {
    return this.svc.remove(id)
  }
}
