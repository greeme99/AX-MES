#!/usr/bin/env bash
set -euo pipefail

case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P42 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected the isolated mes_e2e CI database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show 'FETCH_HEAD:api/prisma/schema.prisma' > /tmp/p42-p41-schema.prisma
test_url="${DATABASE_URL}?schema=p42_migration"

npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p42_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/p42-p41-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema /tmp/p42-p41-schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id", "code", "name", "createdAt", "updatedAt")
VALUES ('P42-MIG-WC', 'P42-MIG-WC', 'P42 legacy center', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id", "itemCode", "name", "itemType", "createdAt", "updatedAt")
VALUES ('P42-MIG-ITEM', 'P42-MIG-ITEM', 'P42 legacy item', 'PRODUCT', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "WorkOrder" ("id", "woNumber", "itemId", "plannedQty", "plannedStart", "plannedEnd", "createdAt", "updatedAt")
VALUES ('P42-MIG-WO', 'P42-MIG-WO', 'P42-MIG-ITEM', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "Operation" ("id", "workOrderId", "workCenterId", "sequence", "plannedQty", "createdAt", "updatedAt")
VALUES ('P42-MIG-OP', 'P42-MIG-WO', 'P42-MIG-WC', 1, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "ProductionResult" ("id", "operationId", "goodQty", "defectQty")
VALUES ('P42-MIG-RESULT-1', 'P42-MIG-OP', 7, 1), ('P42-MIG-RESULT-2', 'P42-MIG-OP', 2, 0);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225190000_production_result_submission_keys/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict')
const {PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{const rows=await db.productionResult.findMany({where:{operationId:'P42-MIG-OP'},orderBy:{id:'asc'}});assert.equal(rows.length,2);assert.deepEqual(rows.map(r=>[r.id,Number(r.goodQty),Number(r.defectQty),r.submissionKey]),[['P42-MIG-RESULT-1',7,1,null],['P42-MIG-RESULT-2',2,0,null]]);await db.productionResult.create({data:{operationId:'P42-MIG-OP',goodQty:1,submissionKey:'04052d60-1a8f-4e3e-b7f4-1742978aa8ef'}});await db.productionResult.create({data:{operationId:'P42-MIG-OP',goodQty:1,submissionKey:'548cfece-a257-4ad8-a5e8-348d8e3d6831'}});let conflict;try{await db.productionResult.create({data:{operationId:'P42-MIG-OP',goodQty:1,submissionKey:'04052d60-1a8f-4e3e-b7f4-1742978aa8ef'}})}catch(e){conflict=e}assert.equal(conflict?.code,'P2002');console.log('P42 additive migration preserved both pre-key ProductionResult rows as null-key legacy reports and enforced per-operation keyed uniqueness')}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
DATABASE_URL="$test_url" npx prisma db push --schema prisma/schema.prisma --skip-generate
