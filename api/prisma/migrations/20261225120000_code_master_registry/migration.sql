CREATE TABLE "CodeMasterEntry" (
  "id" TEXT NOT NULL,
  "domainKey" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "effectiveFrom" TIMESTAMP(3),
  "effectiveTo" TIMESTAMP(3),
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CodeMasterEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CodeMasterEntry_domainKey_code_key" ON "CodeMasterEntry"("domainKey", "code");
CREATE INDEX "CodeMasterEntry_domainKey_isActive_sortOrder_idx" ON "CodeMasterEntry"("domainKey", "isActive", "sortOrder");

CREATE TABLE "CodeMasterHistory" (
  "id" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CodeMasterHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CodeMasterHistory_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CodeMasterEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CodeMasterHistory_entryId_createdAt_idx" ON "CodeMasterHistory"("entryId", "createdAt");
