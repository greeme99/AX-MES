import { Body, Controller, Get, Param, Patch, Post, Query, Req, UsePipes, ValidationPipe } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { WritePermission } from '../auth/guards/access-policy'
import { CodeMasterService } from './code-master.service'
import { CreateCodeMasterDto, SetCodeMasterActiveDto, UpdateCodeMasterDto } from './code-master.dto'
@ApiTags('Code Master – draft registry')
@WritePermission('code-master:*')
@Controller('code-master')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }))
export class CodeMasterController {
  constructor(private readonly service: CodeMasterService) {}
  private actor(req: { user?: { sub?: string; username?: string } }) { return { id: req.user?.sub || 'anonymous', name: req.user?.username || 'anonymous' } }
  @Get() list(@Query('domainKey') key?: string, @Query('includeInactive') inactive?: string) { return this.service.list(key, inactive === 'true') }
  @Get(':id/history') history(@Param('id') id: string) { return this.service.history(id) }
  @Get(':id') get(@Param('id') id: string) { return this.service.get(id) }
  @Post() create(@Body() dto: CreateCodeMasterDto, @Req() req: { user?: { sub?: string; username?: string } }) { return this.service.create(dto, this.actor(req)) }
  @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateCodeMasterDto, @Req() req: { user?: { sub?: string; username?: string } }) { return this.service.update(id, dto, this.actor(req)) }
  @Patch(':id/active') active(@Param('id') id: string, @Body() dto: SetCodeMasterActiveDto, @Req() req: { user?: { sub?: string; username?: string } }) { return this.service.setActive(id, dto.revision, dto.isActive, this.actor(req)) }
}
