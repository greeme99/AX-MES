import { Module } from '@nestjs/common'
import { ShipmentService } from './shipment.service'
import { ShipmentController } from './shipment.controller'
import { ShipmentHoldService } from './shipment-hold.service'
import { ShipmentHoldController } from './shipment-hold.controller'
import { ShipmentIssueReservationService } from './shipment-issue-reservation.service'
import { ShipmentInstructionCorrelationService } from './shipment-instruction-correlation.service'
import { ShipmentLotReservationEvidenceService } from './shipment-lot-reservation-evidence.service'
import { PrismaModule } from '@/prisma/prisma.module'

@Module({
  imports:     [PrismaModule],
  providers:   [ShipmentService, ShipmentHoldService, ShipmentIssueReservationService, ShipmentInstructionCorrelationService, ShipmentLotReservationEvidenceService],
  controllers: [ShipmentController, ShipmentHoldController],
  exports:     [ShipmentService, ShipmentIssueReservationService, ShipmentInstructionCorrelationService, ShipmentLotReservationEvidenceService],
})
export class ShipmentModule {}
