// 재고/WIP 모듈 — AlarmModule 주입으로 부족 감지 알람 연동
import { Module } from '@nestjs/common'
import { InventoryController } from './inventory.controller'
import { InventoryService } from './inventory.service'
import { AlarmModule } from '../alarm/alarm.module'

@Module({
  imports:     [AlarmModule],
  controllers: [InventoryController],
  providers:   [InventoryService],
  exports:     [InventoryService],
})
export class InventoryModule {}
