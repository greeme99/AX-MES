#!/usr/bin/env bash
set -euo pipefail

# Disposable schema only: prove that old result rows are not silently backfilled.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'DROP SCHEMA IF EXISTS p01_lot_migration CASCADE; CREATE SCHEMA p01_lot_migration;'
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
SET search_path TO p01_lot_migration;
CREATE TABLE "WorkOrder" ("id" TEXT PRIMARY KEY);
CREATE TABLE "Item" ("id" TEXT PRIMARY KEY);
CREATE TABLE "ProductionResult" ("id" TEXT PRIMARY KEY);
INSERT INTO "WorkOrder" VALUES ('existing-wo');
INSERT INTO "Item" VALUES ('existing-item');
INSERT INTO "ProductionResult" VALUES ('existing-result');
\i prisma/migrations/20261227120000_p01_production_lot_identity/migration.sql
DO $$
BEGIN
  IF (SELECT count(*) FROM "ProductionResult" WHERE "id" = 'existing-result' AND "productionLotId" IS NULL) <> 1 THEN
    RAISE EXCEPTION 'P01 migration changed a legacy result';
  END IF;
  IF to_regclass('"ProductionLot"') IS NULL THEN
    RAISE EXCEPTION 'P01 production LOT table is absent';
  END IF;
END $$;
DROP SCHEMA p01_lot_migration CASCADE;
SQL
