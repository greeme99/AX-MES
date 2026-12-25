import { Body,Controller,Get,Param,Patch,Post,Query,Req,UsePipes,ValidationPipe } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { WritePermission } from '../auth/guards/access-policy'
import { CalendarIntervalDto,CreateCalendarDayDto,CreateCalendarDto,CreateResourceBaselineDto,UpdateCalendarDayDto,UpdateCalendarIntervalDto,UpdateCalendarDto,UpdateResourceBaselineDto } from './planning-master.dto'
import { PlanningMasterService } from './planning-master.service'
@ApiTags('Internal planning baselines')
@WritePermission('planning:*')
@Controller('planning-masters')
@UsePipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true}))
export class PlanningMasterController {
 constructor(private readonly service:PlanningMasterService){}
 private actor(req:{user?:{sub?:string;username?:string}}){return{id:req.user?.sub||'anonymous',name:req.user?.username||'anonymous'}}
 @Get('calendars') calendars(@Query('activeOnly')active?:string){return this.service.calendars(active!=='false')}
 @Post('calendars') createCalendar(@Body()dto:CreateCalendarDto,@Req()req:any){return this.service.createCalendar(dto,this.actor(req))}
 @Patch('calendars/:id') updateCalendar(@Param('id')id:string,@Body()dto:UpdateCalendarDto,@Req()req:any){return this.service.updateCalendar(id,dto,this.actor(req))}
 @Get('calendars/:id/days') days(@Param('id')id:string){return this.service.days(id)}
 @Post('calendars/:id/days') addDay(@Param('id')id:string,@Body()dto:CreateCalendarDayDto,@Req()req:any){return this.service.addDay(id,dto,this.actor(req))}
 @Patch('days/:id') updateDay(@Param('id')id:string,@Body()dto:UpdateCalendarDayDto,@Req()req:any){return this.service.updateDay(id,dto,this.actor(req))}
 @Post('days/:id/intervals') addInterval(@Param('id')id:string,@Body()dto:CalendarIntervalDto,@Req()req:any){return this.service.addInterval(id,dto,this.actor(req))}
 @Patch('intervals/:id') updateInterval(@Param('id')id:string,@Body()dto:UpdateCalendarIntervalDto,@Req()req:any){return this.service.updateInterval(id,dto,this.actor(req))}
 @Get('resources/options') resourceOptions(){return this.service.resourceOptions()}
 @Get('resources') resources(@Query('activeOnly')active?:string){return this.service.resources(active!=='false')}
 @Post('resources') createResource(@Body()dto:CreateResourceBaselineDto,@Req()req:any){return this.service.createResource(dto,this.actor(req))}
 @Patch('resources/:id') updateResource(@Param('id')id:string,@Body()dto:UpdateResourceBaselineDto,@Req()req:any){return this.service.updateResource(id,dto,this.actor(req))}
 @Get(':kind/:id/history') history(@Param('kind')kind:string,@Param('id')id:string){return this.service.history(kind,id)}
}
