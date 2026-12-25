CREATE TABLE "PlanException" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "causeEvidence" TEXT NOT NULL,
  "actionText" TEXT,
  "ownerId" TEXT NOT NULL,
  "ownerName" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "productionOrderId" TEXT,
  "workOrderId" TEXT,
  "alertId" TEXT,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlanException_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlanControlDraft" (
  "id" TEXT NOT NULL,
  "draftCode" TEXT NOT NULL,
  "exceptionId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "justification" TEXT NOT NULL,
  "proposedStart" TIMESTAMP(3),
  "proposedEnd" TIMESTAMP(3),
  "targetWorkOrderId" TEXT,
  "calendarId" TEXT,
  "resourceBaselineId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlanControlDraft_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlanExceptionHistory" (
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
  CONSTRAINT "PlanExceptionHistory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlanException_code_key" ON "PlanException"("code");
CREATE UNIQUE INDEX "PlanControlDraft_draftCode_key" ON "PlanControlDraft"("draftCode");
CREATE INDEX "PlanException_status_dueAt_idx" ON "PlanException"("status","dueAt");
CREATE INDEX "PlanException_ownerId_status_idx" ON "PlanException"("ownerId","status");
CREATE INDEX "PlanException_productionOrderId_idx" ON "PlanException"("productionOrderId");
CREATE INDEX "PlanException_workOrderId_idx" ON "PlanException"("workOrderId");
CREATE INDEX "PlanException_alertId_idx" ON "PlanException"("alertId");
CREATE INDEX "PlanControlDraft_exceptionId_status_idx" ON "PlanControlDraft"("exceptionId","status");
CREATE INDEX "PlanControlDraft_targetWorkOrderId_idx" ON "PlanControlDraft"("targetWorkOrderId");
CREATE INDEX "PlanExceptionHistory_targetType_targetId_createdAt_idx" ON "PlanExceptionHistory"("targetType","targetId","createdAt");
ALTER TABLE "PlanException" ADD CONSTRAINT "PlanException_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanException" ADD CONSTRAINT "PlanException_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanException" ADD CONSTRAINT "PlanException_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanException" ADD CONSTRAINT "PlanException_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanControlDraft" ADD CONSTRAINT "PlanControlDraft_exceptionId_fkey" FOREIGN KEY ("exceptionId") REFERENCES "PlanException"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanControlDraft" ADD CONSTRAINT "PlanControlDraft_targetWorkOrderId_fkey" FOREIGN KEY ("targetWorkOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanControlDraft" ADD CONSTRAINT "PlanControlDraft_calendarId_fkey" FOREIGN KEY ("calendarId") REFERENCES "WorkCalendar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanControlDraft" ADD CONSTRAINT "PlanControlDraft_resourceBaselineId_fkey" FOREIGN KEY ("resourceBaselineId") REFERENCES "ResourceBaseline"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
