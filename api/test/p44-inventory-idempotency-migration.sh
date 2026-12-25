#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P44 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
p43='2cef061e7ef4a3a258002e24e5eb3c3e9831efa4'
git -C "${GITHUB_WORKSPACE:?}" fetch --no-tags --depth=1 origin "$p43"
git -C "$GITHUB_WORKSPACE" show "$p43:api/prisma/schema.prisma" > /tmp/p44-p43-schema.prisma
test_url="${DATABASE_URL}?schema=p44_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p44_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/p44-p43-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema /tmp/p44-p43-schema.prisma --stdin <<'SQL'
INSERT INTO "Item" ("id","itemCode","name","itemType","unit","createdAt","updatedAt")
VALUES ('P44-ITEM','P44-PRESERVE','P44 preserved stock item','RAW_MATERIAL','KG',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "InventoryStock" ("id","itemId","locationCode","lotNo","qtyOnHand","qtyAllocated","unitCode","createdAt","updatedAt")
VALUES ('P44-STOCK','P44-ITEM','P44-WH','P44-LOT',42.125,3,'KG',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO "StockMovement" ("id","stockId","movementType","qty","referenceNo","createdBy","createdAt")
VALUES ('P44-MOVE','P44-STOCK','RECEIPT',42.125,'P44-LEGACY','p44-test',CURRENT_TIMESTAMP);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225200000_inventory_movement_requests/migration.sql
DATABASE_URL="$test_url" npx prisma db push --schema prisma/schema.prisma --skip-generate
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{
 const stock=await db.inventoryStock.findUniqueOrThrow({where:{id:'P44-STOCK'}})
 assert.equal(Number(stock.qtyOnHand),42.125);assert.equal(Number(stock.qtyAllocated),3)
 const moves=await db.stockMovement.findMany({where:{stockId:'P44-STOCK'}})
 assert.equal(moves.length,1);assert.equal(moves[0].referenceNo,'P44-LEGACY')
 assert.equal(await db.inventoryMovementRequest.count(),0)
 await db.inventoryMovementRequest.create({data:{idempotencyKey:'P44-MIGRATION-KEY',payloadHash:'synthetic',response:{status:'accepted'}}})
 let conflict;try{await db.inventoryMovementRequest.create({data:{idempotencyKey:'P44-MIGRATION-KEY',payloadHash:'synthetic',response:{status:'accepted'}}})}catch(e){conflict=e}
 assert.equal(conflict?.code,'P2002')
 console.log('P44 migration preserved existing stock and ledger rows; idempotency table is additive and key-unique')
}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
