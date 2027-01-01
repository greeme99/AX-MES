ALTER TABLE "MaterialInput" ADD COLUMN "wmsLotId" UUID;
CREATE INDEX "MaterialInput_wmsLotId_idx" ON "MaterialInput"("wmsLotId");

CREATE TABLE "MaterialScanProof" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "actorSub" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "materialId" TEXT NOT NULL,
  "inputId" TEXT,
  "bomId" TEXT NOT NULL,
  "warehouseId" UUID NOT NULL,
  "wmsLotId" UUID NOT NULL,
  "lotNo" TEXT NOT NULL,
  "actualQty" DECIMAL(15,6) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "MaterialScanProof_expiresAt_idx" ON "MaterialScanProof"("expiresAt");
CREATE INDEX "MaterialScanProof_workOrderId_materialId_idx" ON "MaterialScanProof"("workOrderId", "materialId");

CREATE TABLE "MaterialScanEvidence" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "materialInputId" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "materialId" TEXT NOT NULL,
  "actorSub" TEXT NOT NULL,
  "bomId" TEXT NOT NULL,
  "warehouseId" UUID NOT NULL,
  "wmsLotId" UUID NOT NULL,
  "lotNo" TEXT NOT NULL,
  "previousQty" DECIMAL(15,6) NOT NULL,
  "actualQty" DECIMAL(15,6) NOT NULL,
  "checkedAt" TIMESTAMP(3) NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "MaterialScanEvidence" ADD CONSTRAINT "MaterialScanEvidence_materialInputId_fkey" FOREIGN KEY ("materialInputId") REFERENCES "MaterialInput"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "MaterialScanEvidence_materialInputId_recordedAt_idx" ON "MaterialScanEvidence"("materialInputId", "recordedAt");
CREATE INDEX "MaterialScanEvidence_wmsLotId_idx" ON "MaterialScanEvidence"("wmsLotId");
