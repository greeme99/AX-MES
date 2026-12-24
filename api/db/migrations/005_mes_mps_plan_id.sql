-- Additive. Do not infer historic MPS identities from prior timestamp-derived work order numbers.
ALTER TABLE "WorkOrder" ADD COLUMN IF NOT EXISTS "mpsId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "WorkOrder_mpsId_key" ON "WorkOrder" ("mpsId");
