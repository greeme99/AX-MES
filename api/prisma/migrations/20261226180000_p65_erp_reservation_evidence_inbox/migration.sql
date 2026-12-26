-- P65: durable inbox for ERP FIFO reservation/LOT evidence.
-- This inbox does not create or update a local Shipment, reservation, stock or dispatch state.
CREATE TABLE "ErpShipmentLotReservationEvidence" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "erpReservationId" UUID NOT NULL,
  "erpShipmentInstructionId" UUID NOT NULL,
  "shipmentInstructionVersion" INTEGER NOT NULL,
  "erpShipmentInstructionLineId" UUID NOT NULL,
  "erpItemId" UUID NOT NULL,
  "companyCode" TEXT NOT NULL,
  "erpWarehouseId" UUID NOT NULL,
  "warehouseCode" TEXT NOT NULL,
  "uom" TEXT NOT NULL,
  "requestedQty" DECIMAL(15,3) NOT NULL,
  "payloadHash" CHAR(64) NOT NULL,
  "envelope" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "pendingReason" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ErpShipmentLotReservationEvidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ErpShipmentLotReservationEvidence_version_check" CHECK ("shipmentInstructionVersion" > 0),
  CONSTRAINT "ErpShipmentLotReservationEvidence_quantity_check" CHECK ("requestedQty" > 0),
  CONSTRAINT "ErpShipmentLotReservationEvidence_status_check"
    CHECK ("status" IN ('PENDING', 'RECONCILIATION_REQUIRED'))
);

CREATE UNIQUE INDEX "ErpShipmentLotReservationEvidence_eventId_key"
  ON "ErpShipmentLotReservationEvidence"("eventId");
CREATE UNIQUE INDEX "ErpShipmentLotReservationEvidence_erpReservationId_key"
  ON "ErpShipmentLotReservationEvidence"("erpReservationId");
CREATE INDEX "ErpShipmentLotReservationEvidence_instruction_version_status_idx"
  ON "ErpShipmentLotReservationEvidence"("erpShipmentInstructionId", "shipmentInstructionVersion", "status");
CREATE INDEX "ErpShipmentLotReservationEvidence_line_status_idx"
  ON "ErpShipmentLotReservationEvidence"("erpShipmentInstructionLineId", "status");
