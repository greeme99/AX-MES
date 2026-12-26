#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P57 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p56-schema.prisma
DATABASE_URL="$DATABASE_URL" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p57_migration;
SQL
test_url="${DATABASE_URL}?schema=p57_migration"
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p56-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema /tmp/ax-mes-p56-schema.prisma --stdin <<'SQL'
INSERT INTO "Item" ("id","itemCode","name","itemType","unit","revision","isActive","createdAt","updatedAt") VALUES ('P57-MIG-ITEM','P57-MIG-ITEM','P57 retained item','PRODUCT','EA','A',true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "WorkCenter" ("id","code","name","capacity","isActive","createdAt","updatedAt") VALUES ('P57-MIG-WC','P57-MIG-WC','P57 retained center',1,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "WorkOrder" ("id","woNumber","itemId","status","plannedQty","completedQty","defectQty","plannedStart","plannedEnd","lotNo","priority","createdAt","updatedAt") VALUES ('P57-MIG-WO','P57-MIG-WO','P57-MIG-ITEM','IN_PROGRESS',10,0,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + interval '1 hour','P57-MIG-LOT',5,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Operation" ("id","workOrderId","workCenterId","sequence","status","plannedQty","actualQty","defectQty","createdAt","updatedAt") VALUES ('P57-MIG-OP','P57-MIG-WO','P57-MIG-WC',1,'IN_PROGRESS',10,0,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "Inspection" ("id","operationId","inspectionType","inspectedAt","inspectedQty","passQty","failQty","result") VALUES ('P57-MIG-INSP','P57-MIG-OP','OUTGOING',CURRENT_TIMESTAMP,10,10,0,'PASS');
INSERT INTO "Shipment" ("id","shipmentId","shipDate","customer","itemId","lotId","plannedQty","shippedQty","status","createdAt","updatedAt") VALUES ('P57-MIG-SHP','P57-MIG-SHP',CURRENT_TIMESTAMP,'Synthetic','P57-MIG-ITEM','P57-MIG-LOT',10,2,'PARTIAL',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "ShipmentHold" ("id","shipmentId","workOrderId","inspectionId","lotNo","status","activeKey","reason","createdBySub","createdByName","createdByRole","createdAt") VALUES ('P57-MIG-HOLD','P57-MIG-SHP','P57-MIG-WO','P57-MIG-INSP','P57-MIG-LOT','ACTIVE','P57-MIG-SHP:P57-MIG-WO:P57-MIG-INSP','P57 retained hold reason','synthetic-quality','P57 quality','QUALITY',CURRENT_TIMESTAMP);
SQL
{ printf 'SET search_path TO p57_migration;\n'; cat prisma/migrations/20261226030000_shipment_issue_reservations/migration.sql; } > /tmp/p57-shipment-reservation.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p57-shipment-reservation.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{const [item,shipment,hold,allocations,reservations,history]=await Promise.all([db.item.findUnique({where:{id:'P57-MIG-ITEM'}}),db.shipment.findUnique({where:{id:'P57-MIG-SHP'}}),db.shipmentHold.findUnique({where:{id:'P57-MIG-HOLD'}}),db.shipmentLineAllocation.count(),db.shipmentIssueReservation.count(),db.shipmentIssueReservationHistory.count()]);assert.equal(item.itemCode,'P57-MIG-ITEM');assert.equal(shipment.lotId,'P57-MIG-LOT');assert.equal(Number(shipment.shippedQty),2);assert.equal(hold.status,'ACTIVE');assert.equal(hold.reason,'P57 retained hold reason');assert.equal(allocations,0);assert.equal(reservations,0);assert.equal(history,0);console.log('P57 additive migration preserved existing P54 Shipment/HOLD evidence and created empty reservation ledgers')}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
DATABASE_URL="$test_url" npx prisma db push --schema prisma/schema.prisma --skip-generate
