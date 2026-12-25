-- Optional idempotency receipts for retried MES warehouse commands.
-- Existing InventoryStock and StockMovement rows remain untouched.
CREATE TABLE "InventoryMovementRequest" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "response" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InventoryMovementRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InventoryMovementRequest_idempotencyKey_key"
  ON "InventoryMovementRequest"("idempotencyKey");
