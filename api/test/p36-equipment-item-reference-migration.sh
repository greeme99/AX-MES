#!/usr/bin/env bash
set -euo pipefail

case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P36 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected the isolated mes_e2e CI database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p35-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p36_migration"

npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p36_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p35-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema /tmp/ax-mes-p35-prisma-schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id", "code", "name", "capacity", "isActive", "createdAt", "updatedAt")
VALUES ('P36-MIG-WC', 'P36-MIG-WC', 'P36 legacy workcenter', 1, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "Machine" ("id", "machineCode", "name", "workCenterId", "isActive", "createdAt", "updatedAt")
VALUES ('P36-MIG-MACHINE', 'P36-MIG-MACHINE', 'P36 legacy machine', 'P36-MIG-WC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id", "itemCode", "name", "itemType", "unit", "revision", "isActive", "createdAt", "updatedAt")
VALUES ('P36-MIG-ITEM', 'P36-MIG-ITEM', 'P36 legacy item', 'COMPONENT', 'EA', 'A', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "MaintenanceRequest" ("id", "pmNumber", "machineId", "title", "partsUsed", "createdAt", "updatedAt")
VALUES ('P36-MIG-PM', 'P36-MIG-PM', 'P36-MIG-MACHINE', 'P36 legacy maintenance', 'legacy unstructured use note', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
SQL
{ printf 'SET search_path TO p36_migration;\n'; cat prisma/migrations/20261225160000_equipment_item_references/migration.sql; } > /tmp/p36-equipment-item-references.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p36-equipment-item-references.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict')
const {PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{const [wc,machine,item,pm,refs]=await Promise.all([db.workCenter.findUnique({where:{id:'P36-MIG-WC'}}),db.machine.findUnique({where:{id:'P36-MIG-MACHINE'}}),db.item.findUnique({where:{id:'P36-MIG-ITEM'}}),db.maintenanceRequest.findUnique({where:{id:'P36-MIG-PM'}}),db.equipmentItemReference.count()]);assert.equal(wc?.code,'P36-MIG-WC');assert.equal(machine?.workCenterId,'P36-MIG-WC');assert.equal(item?.itemCode,'P36-MIG-ITEM');assert.equal(pm?.partsUsed,'legacy unstructured use note');assert.equal(refs,0);console.log('P36 additive migration preserved existing synthetic Machine/WorkCenter/Item/MaintenanceRequest rows and left reference tables empty')}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
DATABASE_URL="$test_url" npx prisma db push --schema prisma/schema.prisma --skip-generate
