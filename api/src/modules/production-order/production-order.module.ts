// 생산오더 모듈 — WorkOrderService 재사용 (WO번호/LOT/라우팅 자동)
import { Module } from '@nestjs/common'
import { ProductionOrderController } from './production-order.controller'
import { ProductionOrderService } from './production-order.service'
import { WorkOrderModule } from '../work-order/work-order.module'

@Module({
  imports:     [WorkOrderModule],
  controllers: [ProductionOrderController],
  providers:   [ProductionOrderService],
  exports:     [ProductionOrderService],
})
export class ProductionOrderModule {}
