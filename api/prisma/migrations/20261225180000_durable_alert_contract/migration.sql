-- P32: preserve every existing alert while making MES-generated alerts fully restart-safe.
ALTER TABLE "Alert" ADD COLUMN IF NOT EXISTS "code" TEXT;
ALTER TABLE "Alert" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "Alert" ADD COLUMN IF NOT EXISTS "sourceRef" TEXT;

CREATE INDEX IF NOT EXISTS "Alert_sourceType_sourceId_createdAt_idx"
  ON "Alert" ("sourceType", "sourceId", "createdAt");
