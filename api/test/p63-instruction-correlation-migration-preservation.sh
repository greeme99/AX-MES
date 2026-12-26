#!/usr/bin/env bash
set -euo pipefail

# Run the P63 additive SQL in a disposable schema with a pre-existing legacy Shipment row.
# This does not touch the public CI schema used by the HTTP E2E.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'DROP SCHEMA IF EXISTS p63_migration CASCADE; CREATE SCHEMA p63_migration;'
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
SET search_path TO p63_migration;
CREATE TABLE "Shipment" (
  "id" TEXT PRIMARY KEY,
  "shipmentId" TEXT NOT NULL UNIQUE,
  "status" TEXT NOT NULL
);
INSERT INTO "Shipment" ("id", "shipmentId", "status")
VALUES ('pre-p63-legacy-row', 'SHP-P63-PRESERVE', 'PLANNED');
\i prisma/migrations/20261226170000_p63_erp_shipment_instruction_correlation/migration.sql
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Shipment"
    WHERE "id" = 'pre-p63-legacy-row'
      AND "shipmentId" = 'SHP-P63-PRESERVE'
      AND "status" = 'PLANNED'
  ) THEN
    RAISE EXCEPTION 'P63 additive migration changed the legacy Shipment row';
  END IF;
  IF to_regclass('"ErpShipmentInstructionCorrelation"') IS NULL
     OR to_regclass('"ErpShipmentInstructionCorrelationLine"') IS NULL THEN
    RAISE EXCEPTION 'P63 correlation tables were not created';
  END IF;
END $$;
DROP SCHEMA p63_migration CASCADE;
SQL
