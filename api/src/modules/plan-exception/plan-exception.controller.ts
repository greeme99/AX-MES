import {Body,Controller,Get,Param,Patch,Post,Query,Req,UsePipes,ValidationPipe} from '@nestjs/common'
import {ApiTags} from '@nestjs/swagger'
import {WritePermission} from '../auth/guards/access-policy'
import {CreatePlanControlDraftDto,CreatePlanExceptionDto,UpdatePlanControlDraftDto,UpdatePlanExceptionDto} from './plan-exception.dto'
import {PlanExceptionService} from './plan-exception.service'
@ApiTags('Internal plan exception and control drafts')
@WritePermission('planning:*')
@Controller('plan-exceptions')
@UsePipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true}))
export class PlanExceptionController{
 constructor(private readonly service:PlanExceptionService){}
 private actor(req:{user?:{sub?:string;username?:string}}){return{id:req.user?.sub||'anonymous',name:req.user?.username||'anonymous'}}
 @Get('options') options(){return this.service.options()}
 @Get() list(@Query('status')status?:string,@Query('ownerId')ownerId?:string){return this.service.list({status,ownerId})}
 @Get('resource-operations') resourceOperations(@Query('page')page?:string,@Query('limit')limit?:string,@Query('resourceBaselineId')resourceBaselineId?:string,@Query('calendarId')calendarId?:string){return this.service.resourceOperations({page,limit,resourceBaselineId,calendarId})}
 @Post() create(@Body()dto:CreatePlanExceptionDto,@Req()req:any){return this.service.create(dto,this.actor(req))}
 @Patch(':id') update(@Param('id')id:string,@Body()dto:UpdatePlanExceptionDto,@Req()req:any){return this.service.update(id,dto,this.actor(req))}
 @Get(':id/drafts') drafts(@Param('id')id:string){return this.service.drafts(id)}
 @Post(':id/drafts') addDraft(@Param('id')id:string,@Body()dto:CreatePlanControlDraftDto,@Req()req:any){return this.service.addDraft(id,dto,this.actor(req))}
 @Patch('drafts/:draftId') updateDraft(@Param('draftId')id:string,@Body()dto:UpdatePlanControlDraftDto,@Req()req:any){return this.service.updateDraft(id,dto,this.actor(req))}
 @Get(':kind/:id/history') history(@Param('kind')kind:string,@Param('id')id:string){return this.service.history(kind,id)}
}
