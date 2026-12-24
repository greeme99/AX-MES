CREATE TABLE "QualityImprovementCase" (
"id" TEXT NOT NULL,"caseCode" TEXT NOT NULL,"title" TEXT NOT NULL,"description" TEXT,"workCenterId" TEXT NOT NULL,"ownerId" TEXT NOT NULL,"ownerName" TEXT NOT NULL,"dueAt" TIMESTAMP(3),"sourceNcrId" TEXT,"evidenceDocumentId" TEXT,"status" TEXT NOT NULL DEFAULT 'OPEN',"revision" INTEGER NOT NULL DEFAULT 1,"createdById" TEXT NOT NULL,"createdByName" TEXT NOT NULL,"updatedById" TEXT NOT NULL,"updatedByName" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "QualityImprovementCase_pkey" PRIMARY KEY ("id"),
CONSTRAINT "QualityImprovementCase_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "WorkCenter"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementCase_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementCase_sourceNcrId_fkey" FOREIGN KEY ("sourceNcrId") REFERENCES "NonConformanceReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementCase_evidenceDocumentId_fkey" FOREIGN KEY ("evidenceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE UNIQUE INDEX "QualityImprovementCase_caseCode_key" ON "QualityImprovementCase"("caseCode");
CREATE INDEX "QualityImprovementCase_workCenterId_status_dueAt_idx" ON "QualityImprovementCase"("workCenterId","status","dueAt");
CREATE INDEX "QualityImprovementCase_ownerId_status_idx" ON "QualityImprovementCase"("ownerId","status");
CREATE INDEX "QualityImprovementCase_sourceNcrId_idx" ON "QualityImprovementCase"("sourceNcrId");
CREATE TABLE "QualityImprovementActivity" (
"id" TEXT NOT NULL,"caseId" TEXT NOT NULL,"activityCode" TEXT NOT NULL,"title" TEXT NOT NULL,"description" TEXT,"ownerId" TEXT NOT NULL,"ownerName" TEXT NOT NULL,"dueAt" TIMESTAMP(3),"evidenceDocumentId" TEXT,"status" TEXT NOT NULL DEFAULT 'OPEN',"revision" INTEGER NOT NULL DEFAULT 1,"createdById" TEXT NOT NULL,"createdByName" TEXT NOT NULL,"updatedById" TEXT NOT NULL,"updatedByName" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "QualityImprovementActivity_pkey" PRIMARY KEY ("id"),
CONSTRAINT "QualityImprovementActivity_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "QualityImprovementCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementActivity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementActivity_evidenceDocumentId_fkey" FOREIGN KEY ("evidenceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE UNIQUE INDEX "QualityImprovementActivity_caseId_activityCode_key" ON "QualityImprovementActivity"("caseId","activityCode");
CREATE INDEX "QualityImprovementActivity_ownerId_status_dueAt_idx" ON "QualityImprovementActivity"("ownerId","status","dueAt");
CREATE TABLE "QualityImprovementHistory" ("id" TEXT NOT NULL,"caseId" TEXT,"activityId" TEXT,"action" TEXT NOT NULL,"revision" INTEGER NOT NULL,"actorId" TEXT NOT NULL,"actorName" TEXT NOT NULL,"beforeJson" JSONB,"afterJson" JSONB NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "QualityImprovementHistory_pkey" PRIMARY KEY ("id"),
CONSTRAINT "QualityImprovementHistory_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "QualityImprovementCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementHistory_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "QualityImprovementActivity"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "QualityImprovementHistory_one_parent_check" CHECK (("caseId" IS NOT NULL)::int + ("activityId" IS NOT NULL)::int = 1));
CREATE INDEX "QualityImprovementHistory_caseId_createdAt_idx" ON "QualityImprovementHistory"("caseId","createdAt");
CREATE INDEX "QualityImprovementHistory_activityId_createdAt_idx" ON "QualityImprovementHistory"("activityId","createdAt");
