CREATE TABLE "InspectionMappingDraft" (
  "id" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "routingStepId" TEXT NOT NULL,
  "inspectionType" "InspectionType" NOT NULL,
  "inspectionItemCode" TEXT NOT NULL,
  "inspectionItemName" TEXT NOT NULL,
  "unitCode" TEXT NOT NULL,
  "version" TEXT NOT NULL DEFAULT '1',
  "effectiveFrom" TIMESTAMP(3),
  "effectiveTo" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "reviewerId" TEXT,
  "reviewerName" TEXT,
  "reviewerAssignedAt" TIMESTAMP(3),
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InspectionMappingDraft_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InspectionMappingDraft_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InspectionMappingDraft_routingStepId_fkey" FOREIGN KEY ("routingStepId") REFERENCES "RoutingStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InspectionMappingDraft_itemId_routingStepId_inspectionType_inspectionItemCode_version_key"
  ON "InspectionMappingDraft"("itemId", "routingStepId", "inspectionType", "inspectionItemCode", "version");
CREATE INDEX "InspectionMappingDraft_itemId_routingStepId_isActive_idx" ON "InspectionMappingDraft"("itemId", "routingStepId", "isActive");
CREATE INDEX "InspectionMappingDraft_status_reviewerId_idx" ON "InspectionMappingDraft"("status", "reviewerId");

CREATE TABLE "InspectionMappingHistory" (
  "id" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InspectionMappingHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InspectionMappingHistory_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "InspectionMappingDraft"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "InspectionMappingHistory_entryId_createdAt_idx" ON "InspectionMappingHistory"("entryId", "createdAt");
