import {Body,Controller,Get,Param,Post,Req,UsePipes,ValidationPipe} from '@nestjs/common'
import {ApiTags} from '@nestjs/swagger'
import {WritePermission} from '../auth/guards/access-policy'
import {CreateForecastModelDraftDto,CreateForecastSnapshotDraftDto,WithdrawForecastSnapshotDraftDto} from './demand-forecast-draft.dto'
import {DemandForecastDraftService} from './demand-forecast-draft.service'
@ApiTags('Internal demand forecast drafts')
@WritePermission('planning:*')
@Controller('forecast-model-drafts')
@UsePipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true}))
export class DemandForecastDraftController{
 constructor(private readonly service:DemandForecastDraftService){}
 private actor(req:{user?:{sub?:string;username?:string}}){return{id:req.user?.sub||'anonymous',name:req.user?.username||'anonymous'}}
 @Get('options') options(){return this.service.options()}
 @Get() list(){return this.service.list()}
 @Post() create(@Body()dto:CreateForecastModelDraftDto,@Req()req:any){return this.service.create(dto,this.actor(req))}
 @Get(':modelId/snapshots') snapshots(@Param('modelId')id:string){return this.service.snapshots(id)}
 @Post(':modelId/snapshots') addSnapshot(@Param('modelId')id:string,@Body()dto:CreateForecastSnapshotDraftDto,@Req()req:any){return this.service.addSnapshot(id,dto,this.actor(req))}
 @Post('snapshots/:id/withdraw') withdraw(@Param('id')id:string,@Body()dto:WithdrawForecastSnapshotDraftDto,@Req()req:any){return this.service.withdraw(id,dto.revision,this.actor(req))}
 @Get(':kind/:id/history') history(@Param('kind')kind:string,@Param('id')id:string){return this.service.history(kind,id)}
}
