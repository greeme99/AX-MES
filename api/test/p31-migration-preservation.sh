#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P31 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p30-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p31_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p31_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p30-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id","code","name","updatedAt") VALUES ('P31-PRESERVE-WC','P31-PRESERVE-WC','P31 preserved work center',CURRENT_TIMESTAMP);
INSERT INTO "Role" ("id","code","name","permissions","updatedAt") VALUES ('P31-PRESERVE-ROLE','P31-PRESERVE-ROLE','P31 preservation role',ARRAY['planning:*'],CURRENT_TIMESTAMP);
INSERT INTO "User" ("id","username","email","passwordHash","name","roleId","updatedAt") VALUES ('P31-PRESERVE-USER','p31-preserve','p31-preserve@example.invalid','unused','P31 preserved user','P31-PRESERVE-ROLE',CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id","itemCode","name","itemType","updatedAt") VALUES ('P31-PRESERVE-ITEM','P31-PRESERVE-ITEM','P31 preserved item','PRODUCT',CURRENT_TIMESTAMP);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225170000_demand_forecast_drafts/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const p=new PrismaClient();try{assert.equal((await p.workCenter.findUnique({where:{id:'P31-PRESERVE-WC'}}))?.code,'P31-PRESERVE-WC');assert.equal((await p.user.findUnique({where:{id:'P31-PRESERVE-USER'}}))?.name,'P31 preserved user');assert.equal((await p.item.findUnique({where:{id:'P31-PRESERVE-ITEM'}}))?.itemType,'PRODUCT');assert.equal(await p.demandForecastModelDraft.count(),0);assert.equal(await p.demandForecastSnapshotDraft.count(),0);console.log('P31 additive migration preserved synthetic P30 records and created empty draft tables')}finally{await p.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
