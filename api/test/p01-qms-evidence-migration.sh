#!/usr/bin/env bash
set -euo pipefail

# Disposable schema: this migration must add an inbox without changing old production facts.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'DROP SCHEMA IF EXISTS p01_qms_evidence CASCADE; CREATE SCHEMA p01_qms_evidence;'
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
SET search_path TO p01_qms_evidence;
CREATE TABLE "ProductionResult" ("id" TEXT PRIMARY KEY, "goodQty" NUMERIC(15,3) NOT NULL);
INSERT INTO "ProductionResult" VALUES ('existing-result', 7);
\i prisma/migrations/20261228090000_p01_qms_evidence_inbox/migration.sql
DO $$ BEGIN
  IF (SELECT "goodQty" FROM "ProductionResult" WHERE "id"='existing-result') <> 7 THEN
    RAISE EXCEPTION 'Existing production result changed';
  END IF;
  IF to_regclass('"QmsEvidenceInbox"') IS NULL THEN
    RAISE EXCEPTION 'QMS evidence inbox not created';
  END IF;
END $$;
DROP SCHEMA p01_qms_evidence CASCADE;
SQL
