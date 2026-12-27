-- Opt-in identity for newly registered MES-owned finished lots.
-- Existing WorkOrder.lotNo, shipment lotId, inventory and production results are unchanged.
CREATE TABLE "ProductionLot" (
  "id" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "mdmItemId" UUID NOT NULL,
  "lotNo" TEXT NOT NULL,
  "registeredBySub" TEXT NOT NULL,
  "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductionLot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductionLot_workOrderId_key" ON "ProductionLot"("workOrderId");
CREATE INDEX "ProductionLot_itemId_lotNo_idx" ON "ProductionLot"("itemId", "lotNo");
ALTER TABLE "ProductionLot" ADD CONSTRAINT "ProductionLot_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductionLot" ADD CONSTRAINT "ProductionLot_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProductionResult" ADD COLUMN "productionLotId" TEXT;
ALTER TABLE "ProductionResult" ADD CONSTRAINT "ProductionResult_productionLotId_fkey" FOREIGN KEY ("productionLotId") REFERENCES "ProductionLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
