import { Module } from '@nestjs/common'
import { ShipmentService } from './shipment.service'
import { ShipmentController } from './shipment.controller'
import { ShipmentHoldService } from './shipment-hold.service'
import { ShipmentHoldController } from './shipment-hold.controller'
import { ShipmentIssueReservationService } from './shipment-issue-reservation.service'
import { ShipmentInstructionCorrelationService } from './shipment-instruction-correlation.service'
import { PrismaModule } from '@/prisma/prisma.module'

@Module({
  imports:     [PrismaModule],
  providers:   [ShipmentService, ShipmentHoldService, ShipmentIssueReservationService, ShipmentInstructionCorrelationService],
  controllers: [ShipmentController, ShipmentHoldController],
  exports:     [ShipmentService, ShipmentIssueReservationService, ShipmentInstructionCorrelationService],
})
export class ShipmentModule {}
