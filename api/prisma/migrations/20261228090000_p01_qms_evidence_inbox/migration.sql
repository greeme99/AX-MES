CREATE TABLE "QmsEvidenceInbox" (
  "eventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadHash" VARCHAR(64) NOT NULL,
  "payload" JSONB NOT NULL,
  "inspectionLotId" TEXT,
  "productionResultId" TEXT,
  "specificationId" TEXT,
  "status" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QmsEvidenceInbox_pkey" PRIMARY KEY ("eventId")
);
CREATE INDEX "QmsEvidenceInbox_productionResultId_idx" ON "QmsEvidenceInbox"("productionResultId");
CREATE INDEX "QmsEvidenceInbox_specificationId_idx" ON "QmsEvidenceInbox"("specificationId");
CREATE UNIQUE INDEX "QmsEvidenceInbox_inspectionLotId_key" ON "QmsEvidenceInbox"("inspectionLotId");
