import {Body,Controller,Get,Param,Patch,Post,Query,Req,UsePipes,ValidationPipe} from '@nestjs/common'
import {ApiTags} from '@nestjs/swagger'
import {WritePermission} from '../auth/guards/access-policy'
import {AssignMappingReviewerDto,CreateInspectionMappingDto,SetInspectionMappingActiveDto,UpdateInspectionMappingDto} from './inspection-mapping.dto'
import {InspectionMappingService} from './inspection-mapping.service'
@ApiTags('Inspection Mapping – draft only')
@WritePermission('quality:*')
@Controller('inspection-mappings')
@UsePipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true}))
export class InspectionMappingController{
 constructor(private readonly service:InspectionMappingService){}
 private actor(req:{user?:{sub?:string;username?:string;permissions?:string[]}}){return{id:req.user?.sub||'anonymous',name:req.user?.username||'anonymous',permissions:req.user?.permissions??[]}}
 @Get('options') options(@Query('itemId')itemId?:string){return this.service.options(itemId)}
 @Get('reviewers') reviewers(@Req()req:{user?:{sub?:string;username?:string}}){return this.service.reviewers(this.actor(req))}
 @Get() list(@Query('itemId')itemId?:string,@Query('includeInactive')inactive?:string){return this.service.list({itemId,includeInactive:inactive==='true'})}
 @Get(':id/history') history(@Param('id')id:string){return this.service.history(id)}
 @Get(':id') get(@Param('id')id:string){return this.service.get(id)}
 @Post() create(@Body()dto:CreateInspectionMappingDto,@Req()req:{user?:{sub?:string;username?:string}}){return this.service.create(dto,this.actor(req))}
 @Patch(':id') update(@Param('id')id:string,@Body()dto:UpdateInspectionMappingDto,@Req()req:{user?:{sub?:string;username?:string}}){return this.service.update(id,dto,this.actor(req))}
 @Patch(':id/reviewer') reviewer(@Param('id')id:string,@Body()dto:AssignMappingReviewerDto,@Req()req:{user?:{sub?:string;username?:string}}){return this.service.assignReviewer(id,dto,this.actor(req))}
 @Patch(':id/active') active(@Param('id')id:string,@Body()dto:SetInspectionMappingActiveDto,@Req()req:{user?:{sub?:string;username?:string}}){return this.service.setActive(id,dto.revision,dto.isActive,this.actor(req))}
}
