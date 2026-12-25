import { Body, Controller, Get, Param, Patch, Post, Query, Req, UnauthorizedException, UsePipes, ValidationPipe } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { WritePermission } from '../auth/guards/access-policy'
import { CreateImprovementActivityDto, CreateImprovementCaseDto, UpdateImprovementActivityDto, UpdateImprovementCaseDto } from './quality-improvement.dto'
import { QualityImprovementService } from './quality-improvement.service'
@ApiTags('Internal Quality Improvement Tracking')
@WritePermission('quality:*')
@Controller('quality-improvements')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }))
export class QualityImprovementController {
 constructor(private readonly service: QualityImprovementService) {}
 private actor(req: { user?: { sub?: string; username?: string } }) { return { id: req.user?.sub || 'anonymous', name: req.user?.username || 'anonymous' } }
 @Get('options') options() { return this.service.options() }
 @Get('mine') mine(@Req() req: any) { const id=req.user?.sub; if(!id) throw new UnauthorizedException('로그인이 필요합니다.'); return this.service.mine(id) }
 @Get('summary') summary() { return this.service.summary() }
 @Get() list(@Query('workCenterId') workCenterId?: string, @Query('status') status?: string) { return this.service.list({ workCenterId, status }) }
 @Get(':id/history') history(@Param('id') id: string) { return this.service.caseHistory(id) }
 @Get(':id/activities') activities(@Param('id') id: string) { return this.service.activities(id) }
 @Post() create(@Body() dto: CreateImprovementCaseDto, @Req() req: any) { return this.service.create(dto, this.actor(req)) }
 @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateImprovementCaseDto, @Req() req: any) { return this.service.update(id, dto, this.actor(req)) }
 @Post(':id/activities') addActivity(@Param('id') id: string, @Body() dto: CreateImprovementActivityDto, @Req() req: any) { return this.service.addActivity(id, dto, this.actor(req)) }
 @Patch('activities/:activityId') updateActivity(@Param('activityId') id: string, @Body() dto: UpdateImprovementActivityDto, @Req() req: any) { return this.service.updateActivity(id, dto, this.actor(req)) }
}
