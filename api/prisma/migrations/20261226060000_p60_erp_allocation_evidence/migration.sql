-- P60: preserve exact ERP allocation evidence on the MES internal allocation snapshot.
-- Legacy P57 rows remain present but have NULL evidence and are rejected by reserve().
ALTER TABLE "ShipmentLineAllocation"
  ADD COLUMN "erpReservationId" UUID,
  ADD COLUMN "erpLotAllocationId" UUID,
  ADD COLUMN "erpLotId" UUID,
  ADD COLUMN "erpItemId" UUID,
  ADD COLUMN "erpWarehouseCode" TEXT,
  ADD COLUMN "erpLotReservedQty" DECIMAL(15,3);

CREATE UNIQUE INDEX "ShipmentLineAllocation_erpLotAllocationId_key"
  ON "ShipmentLineAllocation" ("erpLotAllocationId");
CREATE INDEX "ShipmentLineAllocation_erpReservationId_idx"
  ON "ShipmentLineAllocation" ("erpReservationId");

ALTER TABLE "ShipmentLineAllocation"
  ADD CONSTRAINT "ShipmentLineAllocation_erpEvidence_complete_check"
  CHECK (
    (
      "erpReservationId" IS NULL AND "erpLotAllocationId" IS NULL AND
      "erpLotId" IS NULL AND "erpItemId" IS NULL AND
      "erpWarehouseCode" IS NULL AND "erpLotReservedQty" IS NULL
    ) OR (
      "erpReservationId" IS NOT NULL AND "erpLotAllocationId" IS NOT NULL AND
      "erpLotId" IS NOT NULL AND "erpItemId" IS NOT NULL AND
      NULLIF(BTRIM("erpWarehouseCode"), '') IS NOT NULL AND "erpLotReservedQty" IS NOT NULL AND
      "erpLotReservedQty" > 0
    )
  );
