import { Module } from '@nestjs/common'
import { KpiController } from './kpi.controller'
import { KpiService }    from './kpi.service'
import { KpiGateway }   from './kpi.gateway'
import { AlarmModule }  from '../alarm/alarm.module'

@Module({
  imports:     [AlarmModule],
  controllers: [KpiController],
  providers:   [KpiService, KpiGateway],
  exports:     [KpiGateway],   // WO / Op 서비스가 주입 가능하도록 export
})
export class KpiModule {}
