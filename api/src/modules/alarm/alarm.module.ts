import { Module } from '@nestjs/common'
import { AlarmController, AlertController } from './alarm.controller'
import { AlarmService }    from './alarm.service'

@Module({
  controllers: [AlarmController, AlertController],
  providers:   [AlarmService],
  exports:     [AlarmService],   // KpiGateway, MachineService, WoService에서 주입
})
export class AlarmModule {}
