#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P54 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p53-schema.prisma
test_url="${DATABASE_URL}?schema=p54_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p54_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p53-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema /tmp/ax-mes-p53-schema.prisma --stdin <<'SQL'
INSERT INTO "Item" ("id","itemCode","name","itemType","unit","revision","isActive","createdAt","updatedAt") VALUES ('P54-MIG-ITEM','P54-MIG-ITEM','P54 pre-existing item','PRODUCT','EA','A',true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "WorkCenter" ("id","code","name","capacity","isActive","createdAt","updatedAt") VALUES ('P54-MIG-WC','P54-MIG-WC','P54 pre-existing center',1,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "WorkOrder" ("id","woNumber","itemId","status","plannedQty","completedQty","defectQty","plannedStart","plannedEnd","lotNo","priority","createdAt","updatedAt") VALUES ('P54-MIG-WO','P54-MIG-WO','P54-MIG-ITEM','IN_PROGRESS',10,0,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + interval '1 hour','P54-MIG-LOT',5,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Operation" ("id","workOrderId","workCenterId","sequence","status","plannedQty","actualQty","defectQty","createdAt","updatedAt") VALUES ('P54-MIG-OP','P54-MIG-WO','P54-MIG-WC',1,'IN_PROGRESS',10,0,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Inspection" ("id","operationId","inspectionType","inspectedAt","inspectedQty","passQty","failQty","result") VALUES ('P54-MIG-INSP','P54-MIG-OP','OUTGOING',CURRENT_TIMESTAMP,10,10,0,'PASS');
INSERT INTO "Shipment" ("id","shipmentId","shipDate","customer","itemId","lotId","plannedQty","shippedQty","status","createdAt","updatedAt") VALUES ('P54-MIG-SHP','P54-MIG-SHP',CURRENT_TIMESTAMP,'Synthetic','P54-MIG-ITEM','P54-MIG-LOT',10,2,'PARTIAL',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
SQL
{ printf 'SET search_path TO p54_migration;
'; cat prisma/migrations/20261225210000_shipment_hold_records/migration.sql; } > /tmp/p54-shipment-hold.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p54-shipment-hold.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{const [item,wo,op,insp,ship,holds]=await Promise.all([db.item.findUnique({where:{id:'P54-MIG-ITEM'}}),db.workOrder.findUnique({where:{id:'P54-MIG-WO'}}),db.operation.findUnique({where:{id:'P54-MIG-OP'}}),db.inspection.findUnique({where:{id:'P54-MIG-INSP'}}),db.shipment.findUnique({where:{id:'P54-MIG-SHP'}}),db.shipmentHold.count()]);assert.equal(item.itemCode,'P54-MIG-ITEM');assert.equal(wo.lotNo,'P54-MIG-LOT');assert.equal(op.workOrderId,wo.id);assert.equal(insp.operationId,op.id);assert.equal(ship.lotId,wo.lotNo);assert.equal(Number(ship.shippedQty),2);assert.equal(holds,0);console.log('P54 additive migration preserved pre-existing Item/WO/Operation/Inspection/Shipment and created no hold records')}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
DATABASE_URL="$test_url" npx prisma db push --schema prisma/schema.prisma --skip-generate
