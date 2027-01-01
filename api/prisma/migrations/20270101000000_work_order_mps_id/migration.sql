-- schema.prisma의 WorkOrder.mpsId에 대한 누락 마이그레이션.
ALTER TABLE "WorkOrder" ADD COLUMN IF NOT EXISTS "mpsId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "WorkOrder_mpsId_key" ON "WorkOrder"("mpsId");
