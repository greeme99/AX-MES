-- 003. MES Item에 MDM 품목 UUID 이중 키 추가 (ADR-025 Layer 2 불변식 2). 멱등 DDL.
ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "mdmItemId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Item_mdmItemId_key" ON "Item" ("mdmItemId");
