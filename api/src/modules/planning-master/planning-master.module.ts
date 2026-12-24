import { Module } from '@nestjs/common'
import { PlanningMasterController } from './planning-master.controller'
import { PlanningMasterService } from './planning-master.service'
@Module({controllers:[PlanningMasterController],providers:[PlanningMasterService]})
export class PlanningMasterModule{}
