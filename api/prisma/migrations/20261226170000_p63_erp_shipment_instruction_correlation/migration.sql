-- P63: immutable source projection for ERP shipment-instruction issued events.
-- Additive only; existing Shipment, HOLD, reservation and inventory rows are untouched.
CREATE TABLE "ErpShipmentInstructionCorrelation" (
  "id" TEXT NOT NULL,
  "erpShipmentInstructionId" UUID NOT NULL,
  "shipmentInstructionNo" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "companyCode" TEXT NOT NULL,
  "warehouseCode" TEXT NOT NULL,
  "salesOrderId" UUID NOT NULL,
  "requestedShipAt" TIMESTAMP(3) NOT NULL,
  "payloadHash" CHAR(64) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ErpShipmentInstructionCorrelation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ErpShipmentInstructionCorrelation_version_check" CHECK ("version" > 0)
);

CREATE TABLE "ErpShipmentInstructionCorrelationLine" (
  "id" TEXT NOT NULL,
  "correlationId" TEXT NOT NULL,
  "erpLineId" UUID NOT NULL,
  "erpSalesOrderLineId" UUID NOT NULL,
  "erpItemId" UUID NOT NULL,
  "quantity" DECIMAL(15,3) NOT NULL,
  "uom" TEXT NOT NULL,
  "lotPolicy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ErpShipmentInstructionCorrelationLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ErpShipmentInstructionCorrelationLine_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "ErpShipmentInstructionCorrelationLine_uom_check" CHECK (length(trim("uom")) > 0),
  CONSTRAINT "ErpShipmentInstructionCorrelationLine_correlationId_fkey"
    FOREIGN KEY ("correlationId") REFERENCES "ErpShipmentInstructionCorrelation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ErpShipmentInstructionCorrelation_eventId_key"
  ON "ErpShipmentInstructionCorrelation"("eventId");
CREATE UNIQUE INDEX "ErpShipmentInstructionCorrelation_erpShipmentInstructionId_version_key"
  ON "ErpShipmentInstructionCorrelation"("erpShipmentInstructionId", "version");
CREATE INDEX "ErpShipmentInstructionCorrelation_companyCode_warehouseCode_idx"
  ON "ErpShipmentInstructionCorrelation"("companyCode", "warehouseCode");
CREATE INDEX "ErpShipmentInstructionCorrelation_salesOrderId_idx"
  ON "ErpShipmentInstructionCorrelation"("salesOrderId");
CREATE INDEX "ErpShipmentInstructionCorrelation_receivedAt_idx"
  ON "ErpShipmentInstructionCorrelation"("receivedAt");
CREATE UNIQUE INDEX "ErpShipmentInstructionCorrelationLine_correlationId_erpLineId_key"
  ON "ErpShipmentInstructionCorrelationLine"("correlationId", "erpLineId");
CREATE INDEX "ErpShipmentInstructionCorrelationLine_erpLineId_idx"
  ON "ErpShipmentInstructionCorrelationLine"("erpLineId");
CREATE INDEX "ErpShipmentInstructionCorrelationLine_erpItemId_idx"
  ON "ErpShipmentInstructionCorrelationLine"("erpItemId");
