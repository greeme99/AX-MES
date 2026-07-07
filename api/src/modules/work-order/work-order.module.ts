import { Module } from '@nestjs/common'
import { WorkOrderController } from './work-order.controller'
import { WorkOrderService }    from './work-order.service'
import { KpiModule }           from '../kpi/kpi.module'
import { AlarmModule }         from '../alarm/alarm.module'

@Module({
  imports:     [KpiModule, AlarmModule],
  controllers: [WorkOrderController],
  providers:   [WorkOrderService],
  exports:     [WorkOrderService],
})
export class WorkOrderModule {}
