import { Module } from '@nestjs/common'
import { MachineController } from './machine.controller'
import { MachineService }    from './machine.service'
import { AlarmModule }       from '../alarm/alarm.module'
import { KpiModule }         from '../kpi/kpi.module'

@Module({
  imports:     [AlarmModule, KpiModule],
  controllers: [MachineController],
  providers:   [MachineService],
  exports:     [MachineService],
})
export class MachineModule {}
