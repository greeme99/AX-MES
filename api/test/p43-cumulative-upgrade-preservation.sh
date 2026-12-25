#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P43 cumulative migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
p37='f7fd1c8ddb8d28d7abf222baf4c2cf702af7865b'
git -C "${GITHUB_WORKSPACE:?}" fetch --no-tags --depth=1 origin "$p37"
git -C "$GITHUB_WORKSPACE" show "$p37:api/prisma/schema.prisma" > /tmp/p43-p37-schema.prisma
test_url="${DATABASE_URL}?schema=p43_upgrade"

npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p43_upgrade;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/p43-p37-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema /tmp/p43-p37-schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id","code","name","createdAt","updatedAt") VALUES ('P43-WC','P43-WC','P43 preserved work center',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Role" ("id","code","name","permissions","createdAt","updatedAt") VALUES ('P43-ROLE','P43-ROLE','P43 preserved role',ARRAY['quality:*'],CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "User" ("id","username","email","passwordHash","name","roleId","createdAt","updatedAt") VALUES ('P43-USER','p43-preserve','p43-preserve@example.invalid','unused','P43 preserved user','P43-ROLE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Document" ("id","docNumber","title","type","createdAt","updatedAt") VALUES ('P43-DOC','P43-DOC','P43 preserved evidence','FORM',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id","itemCode","name","itemType","createdAt","updatedAt") VALUES ('P43-ITEM','P43-ITEM','P43 legacy item','PRODUCT',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "WorkOrder" ("id","woNumber","itemId","plannedQty","plannedStart","plannedEnd","createdAt","updatedAt") VALUES ('P43-WO','P43-WO','P43-ITEM',10,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + INTERVAL '1 day',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Operation" ("id","workOrderId","workCenterId","sequence","plannedQty","createdAt","updatedAt") VALUES ('P43-OP','P43-WO','P43-WC',1,10,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "ProductionResult" ("id","operationId","goodQty","defectQty") VALUES ('P43-RESULT-1','P43-OP',7,1),('P43-RESULT-2','P43-OP',2,0);
SQL
{
  printf 'SET search_path TO p43_upgrade;\n'
  cat prisma/migrations/20261225153000_line_audit_observation_drafts/migration.sql
} > /tmp/p43-p39-migration.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p43-p39-migration.sql
{
  printf 'SET search_path TO p43_upgrade;\n'
  cat prisma/migrations/20261225190000_production_result_submission_keys/migration.sql
} > /tmp/p43-p42-migration.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p43-p42-migration.sql
# Complete the candidate schema after the exact P39 then P42 additive migrations.
DATABASE_URL="$test_url" npx prisma db push --schema prisma/schema.prisma --skip-generate
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{
 assert.equal((await db.workCenter.findUnique({where:{id:'P43-WC'}}))?.code,'P43-WC')
 assert.equal((await db.user.findUnique({where:{id:'P43-USER'}}))?.name,'P43 preserved user')
 assert.equal((await db.document.findUnique({where:{id:'P43-DOC'}}))?.docNumber,'P43-DOC')
 assert.equal((await db.productionOrder.count({where:{id:'P43-WO'}})),0)
 const rows=await db.productionResult.findMany({where:{operationId:'P43-OP'},orderBy:{id:'asc'}})
 assert.deepEqual(rows.map(r=>[r.id,Number(r.goodQty),Number(r.defectQty),r.submissionKey]),[['P43-RESULT-1',7,1,null],['P43-RESULT-2',2,0,null]])
 assert.equal(await db.lineAuditObservationDraft.count(),0);assert.equal(await db.lineAuditObservationHistory.count(),0)
 await db.productionResult.create({data:{operationId:'P43-OP',goodQty:1,submissionKey:'p43-unique-key'}})
 let conflict;try{await db.productionResult.create({data:{operationId:'P43-OP',goodQty:1,submissionKey:'p43-unique-key'}})}catch(e){conflict=e}
 assert.equal(conflict?.code,'P2002')
 console.log('P43 upgrade: P37 synthetic rows preserved through P39 then P42; P39 tables present and per-operation submission key uniqueness enforced')
}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
