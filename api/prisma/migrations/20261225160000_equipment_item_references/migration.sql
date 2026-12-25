CREATE TYPE "EquipmentItemReferenceKind" AS ENUM ('JIG', 'SPARE_PART');

CREATE TABLE "EquipmentItemReference" (
  "id" TEXT NOT NULL,
  "machineId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "kind" "EquipmentItemReferenceKind" NOT NULL,
  "maintenanceRequestId" TEXT,
  "note" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EquipmentItemReference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EquipmentItemReference_machineId_itemId_kind_key" ON "EquipmentItemReference"("machineId", "itemId", "kind");
CREATE INDEX "EquipmentItemReference_machineId_kind_isActive_idx" ON "EquipmentItemReference"("machineId", "kind", "isActive");
CREATE INDEX "EquipmentItemReference_itemId_kind_idx" ON "EquipmentItemReference"("itemId", "kind");
CREATE INDEX "EquipmentItemReference_maintenanceRequestId_idx" ON "EquipmentItemReference"("maintenanceRequestId");

ALTER TABLE "EquipmentItemReference" ADD CONSTRAINT "EquipmentItemReference_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EquipmentItemReference" ADD CONSTRAINT "EquipmentItemReference_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EquipmentItemReference" ADD CONSTRAINT "EquipmentItemReference_maintenanceRequestId_fkey" FOREIGN KEY ("maintenanceRequestId") REFERENCES "MaintenanceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "EquipmentItemReferenceHistory" (
  "id" TEXT NOT NULL,
  "referenceId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EquipmentItemReferenceHistory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EquipmentItemReferenceHistory_referenceId_createdAt_idx" ON "EquipmentItemReferenceHistory"("referenceId", "createdAt");
ALTER TABLE "EquipmentItemReferenceHistory" ADD CONSTRAINT "EquipmentItemReferenceHistory_referenceId_fkey" FOREIGN KEY ("referenceId") REFERENCES "EquipmentItemReference"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
