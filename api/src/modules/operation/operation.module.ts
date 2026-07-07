import { Module } from '@nestjs/common'
import { OperationController } from './operation.controller'
import { OperationService }    from './operation.service'
import { KpiModule }           from '../kpi/kpi.module'

@Module({
  imports:     [KpiModule],
  controllers: [OperationController],
  providers:   [OperationService],
  exports:     [OperationService],
})
export class OperationModule {}
