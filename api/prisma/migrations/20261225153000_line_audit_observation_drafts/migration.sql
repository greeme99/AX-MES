CREATE TABLE "LineAuditObservationDraft" (
  "id" TEXT NOT NULL,
  "observationCode" TEXT NOT NULL,
  "workCenterId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "observation" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "ownerName" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "evidenceDocumentId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LineAuditObservationDraft_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LineAuditObservationDraft_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "WorkCenter"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "LineAuditObservationDraft_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "LineAuditObservationDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "LineAuditObservationDraft_evidenceDocumentId_fkey" FOREIGN KEY ("evidenceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LineAuditObservationDraft_observationCode_key" ON "LineAuditObservationDraft"("observationCode");
CREATE INDEX "LineAuditObservationDraft_workCenterId_createdAt_idx" ON "LineAuditObservationDraft"("workCenterId", "createdAt");
CREATE INDEX "LineAuditObservationDraft_ownerId_createdAt_idx" ON "LineAuditObservationDraft"("ownerId", "createdAt");

CREATE TABLE "LineAuditObservationHistory" (
  "id" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LineAuditObservationHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LineAuditObservationHistory_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "LineAuditObservationDraft"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "LineAuditObservationHistory_draftId_createdAt_idx" ON "LineAuditObservationHistory"("draftId", "createdAt");
