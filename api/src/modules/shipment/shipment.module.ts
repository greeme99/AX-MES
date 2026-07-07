import { Module } from '@nestjs/common'
import { ShipmentService } from './shipment.service'
import { ShipmentController } from './shipment.controller'
import { PrismaModule } from '@/prisma/prisma.module'

@Module({
  imports:     [PrismaModule],
  providers:   [ShipmentService],
  controllers: [ShipmentController],
  exports:     [ShipmentService],
})
export class ShipmentModule {}
