#!/usr/bin/env bash
set -euo pipefail

case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing cumulative migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac

repo="${GITHUB_WORKSPACE:-$(git rev-parse --show-toplevel)}"
git -C "$repo" fetch --no-tags --depth=1 origin main
git -C "$repo" show 'origin/main:api/prisma/schema.prisma' > /tmp/ax-mes-main-p33-schema.prisma
test_url="${DATABASE_URL}?schema=p33_release_candidate"

# Build a clean synthetic schema from the current main contract, then preserve
# representative records while each additive P26-P32 migration is applied.
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-main-p33-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "Item" ("id","itemCode","name","itemType","updatedAt")
VALUES ('P33-BASE-ITEM','P33-BASE-ITEM','P33 synthetic preserved item','PRODUCT',CURRENT_TIMESTAMP);
INSERT INTO "Alert" ("id","alertType","severity","sourceType","sourceId","message","status")
VALUES ('P33-BASE-ALERT','EQUIPMENT','WARNING','MACHINE','P33-BASE-MACHINE','P33 synthetic preserved alert','OPEN');
SQL

migrations=(
  20261225120000_code_master_registry
  20261225130000_inspection_mapping_draft
  20261225140000_quality_improvement_tracker
  20261225150000_resource_work_calendar
  20261225160000_plan_exception_control
  20261225170000_demand_forecast_drafts
  20261225180000_durable_alert_contract
)
for migration in "${migrations[@]}"; do
  echo "Applying ${migration}"
  DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma \
    --file "prisma/migrations/${migration}/migration.sql"
done

DATABASE_URL="$test_url" node <<'NODE'
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
(async () => {
  const p = new PrismaClient();
  try {
    const item = await p.item.findUnique({ where: { id: 'P33-BASE-ITEM' } });
    assert.equal(item?.itemCode, 'P33-BASE-ITEM');
    assert.equal(item?.itemType, 'PRODUCT');
    const alert = await p.alert.findUnique({ where: { id: 'P33-BASE-ALERT' } });
    assert.equal(alert?.message, 'P33 synthetic preserved alert');
    assert.equal(alert?.status, 'OPEN');
    assert.equal(alert?.code, null);
    assert.equal(alert?.title, null);
    assert.equal(alert?.sourceRef, null);
    for (const [name, count] of Object.entries({
      codeMasterEntry: await p.codeMasterEntry.count(),
      inspectionMappingDraft: await p.inspectionMappingDraft.count(),
      qualityImprovementCase: await p.qualityImprovementCase.count(),
      workCalendar: await p.workCalendar.count(),
      resourceBaseline: await p.resourceBaseline.count(),
      planException: await p.planException.count(),
      demandForecastModelDraft: await p.demandForecastModelDraft.count(),
      demandForecastSnapshotDraft: await p.demandForecastSnapshotDraft.count(),
    })) assert.equal(count, 0, `${name} must start empty after additive migration`);
    const tables = await p.$queryRaw`SELECT to_regclass('"p33_release_candidate"."CodeMasterHistory"')::text AS code_history, to_regclass('"p33_release_candidate"."InspectionMappingHistory"')::text AS inspection_history, to_regclass('"p33_release_candidate"."QualityImprovementHistory"')::text AS improvement_history, to_regclass('"p33_release_candidate"."WorkCalendarInterval"')::text AS calendar_interval, to_regclass('"p33_release_candidate"."PlanningBaselineHistory"')::text AS planning_history, to_regclass('"p33_release_candidate"."PlanExceptionHistory"')::text AS exception_history, to_regclass('"p33_release_candidate"."DemandForecastDraftHistory"')::text AS forecast_history`;
    for (const key of Object.keys(tables[0])) assert.ok(tables[0][key], `${key} table must exist`);
    console.log('P33 cumulative P26-P32 additive migrations preserved main-baseline synthetic Item/Alert and created empty draft tables/history');
  } finally { await p.$disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
NODE
