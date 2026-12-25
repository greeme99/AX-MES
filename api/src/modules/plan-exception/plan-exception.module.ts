import {Module} from '@nestjs/common'
import {PlanExceptionController} from './plan-exception.controller'
import {PlanExceptionService} from './plan-exception.service'
@Module({controllers:[PlanExceptionController],providers:[PlanExceptionService]})
export class PlanExceptionModule{}
