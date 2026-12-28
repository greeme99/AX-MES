CREATE TABLE "ErpShipmentLineLink" (
  "id" TEXT NOT NULL,
  "erpLineId" UUID NOT NULL,
  "erpShipmentInstructionId" UUID NOT NULL,
  "erpSalesOrderId" UUID NOT NULL,
  "erpCustomerId" UUID NOT NULL,
  "mdmPartnerId" UUID NOT NULL,
  "erpItemId" UUID NOT NULL,
  "companyCode" TEXT NOT NULL,
  "warehouseCode" TEXT NOT NULL,
  "uom" TEXT NOT NULL,
  "quantity" DECIMAL(15,3) NOT NULL,
  "shipmentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ErpShipmentLineLink_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ErpShipmentLineLink_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ErpShipmentLineLink_erpLineId_key" ON "ErpShipmentLineLink"("erpLineId");
CREATE UNIQUE INDEX "ErpShipmentLineLink_shipmentId_key" ON "ErpShipmentLineLink"("shipmentId");
CREATE INDEX "ErpShipmentLineLink_erpShipmentInstructionId_idx" ON "ErpShipmentLineLink"("erpShipmentInstructionId");
ALTER TABLE "ErpShipmentLotReservationEvidence" ADD COLUMN "mesShipmentId" TEXT;
