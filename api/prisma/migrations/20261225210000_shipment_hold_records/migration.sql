CREATE TYPE "ShipmentHoldStatus" AS ENUM ('ACTIVE', 'RELEASED');

CREATE TABLE "ShipmentHold" (
  "id" TEXT NOT NULL,
  "shipmentId" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "inspectionId" TEXT NOT NULL,
  "lotNo" TEXT NOT NULL,
  "status" "ShipmentHoldStatus" NOT NULL DEFAULT 'ACTIVE',
  "activeKey" TEXT,
  "reason" TEXT NOT NULL,
  "createdBySub" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "createdByRole" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "releasedBySub" TEXT,
  "releasedByName" TEXT,
  "releasedByRole" TEXT,
  "releaseReason" TEXT,
  "releasedAt" TIMESTAMP(3),
  CONSTRAINT "ShipmentHold_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShipmentHold_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ShipmentHold_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ShipmentHold_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ShipmentHold_activeKey_key" ON "ShipmentHold"("activeKey");
CREATE INDEX "ShipmentHold_shipmentId_createdAt_idx" ON "ShipmentHold"("shipmentId", "createdAt");
CREATE INDEX "ShipmentHold_workOrderId_idx" ON "ShipmentHold"("workOrderId");
CREATE INDEX "ShipmentHold_inspectionId_idx" ON "ShipmentHold"("inspectionId");
