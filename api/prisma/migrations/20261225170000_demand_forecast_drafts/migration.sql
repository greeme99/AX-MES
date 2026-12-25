CREATE TABLE "DemandForecastModelDraft" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DemandForecastModelDraft_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DemandForecastSnapshotDraft" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "modelId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "targetYear" INTEGER NOT NULL,
  "targetWeek" INTEGER NOT NULL,
  "quantity" DECIMAL(15,3) NOT NULL,
  "unit" TEXT NOT NULL,
  "asOfAt" TIMESTAMP(3) NOT NULL,
  "sourceNote" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DemandForecastSnapshotDraft_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DemandForecastDraftHistory" (
  "id" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DemandForecastDraftHistory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DemandForecastModelDraft_code_key" ON "DemandForecastModelDraft"("code");
CREATE UNIQUE INDEX "DemandForecastSnapshotDraft_code_key" ON "DemandForecastSnapshotDraft"("code");
CREATE UNIQUE INDEX "DemandForecastSnapshotDraft_modelId_itemId_targetYear_targetWeek_asOfAt_key" ON "DemandForecastSnapshotDraft"("modelId","itemId","targetYear","targetWeek","asOfAt");
CREATE INDEX "DemandForecastModelDraft_status_updatedAt_idx" ON "DemandForecastModelDraft"("status","updatedAt");
CREATE INDEX "DemandForecastSnapshotDraft_modelId_targetYear_targetWeek_status_idx" ON "DemandForecastSnapshotDraft"("modelId","targetYear","targetWeek","status");
CREATE INDEX "DemandForecastSnapshotDraft_itemId_targetYear_targetWeek_idx" ON "DemandForecastSnapshotDraft"("itemId","targetYear","targetWeek");
CREATE INDEX "DemandForecastDraftHistory_targetType_targetId_createdAt_idx" ON "DemandForecastDraftHistory"("targetType","targetId","createdAt");
ALTER TABLE "DemandForecastModelDraft" ADD CONSTRAINT "DemandForecastModelDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DemandForecastSnapshotDraft" ADD CONSTRAINT "DemandForecastSnapshotDraft_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "DemandForecastModelDraft"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DemandForecastSnapshotDraft" ADD CONSTRAINT "DemandForecastSnapshotDraft_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DemandForecastSnapshotDraft" ADD CONSTRAINT "DemandForecastSnapshotDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
