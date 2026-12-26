import { Module } from '@nestjs/common'
import { ShipmentService } from './shipment.service'
import { ShipmentController } from './shipment.controller'
import { ShipmentHoldService } from './shipment-hold.service'
import { ShipmentHoldController } from './shipment-hold.controller'
import { ShipmentHoldService } from './shipment-hold.service'
import { ShipmentHoldController } from './shipment-hold.controller'
import { PrismaModule } from '@/prisma/prisma.module'

@Module({
  imports:     [PrismaModule],
  providers:   [ShipmentService, ShipmentHoldService],
  controllers: [ShipmentController, ShipmentHoldController],
  exports:     [ShipmentService],
})
export class ShipmentModule {}
