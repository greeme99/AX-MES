#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P30 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p29-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p30_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p30_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p29-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id","code","name","updatedAt") VALUES ('P30-PRESERVE-WC','P30-PRESERVE-WC','P30 preserved work center',CURRENT_TIMESTAMP);
INSERT INTO "Role" ("id","code","name","permissions","updatedAt") VALUES ('P30-PRESERVE-ROLE','P30-PRESERVE-ROLE','P30 preservation role',ARRAY['planning:*'],CURRENT_TIMESTAMP);
INSERT INTO "User" ("id","username","email","passwordHash","name","roleId","updatedAt") VALUES ('P30-PRESERVE-USER','p30-preserve','p30-preserve@example.invalid','unused','P30 preserved user','P30-PRESERVE-ROLE',CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id","itemCode","name","itemType","updatedAt") VALUES ('P30-PRESERVE-ITEM','P30-PRESERVE-ITEM','P30 preserved item','COMPONENT',CURRENT_TIMESTAMP);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225160000_plan_exception_control/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const p=new PrismaClient();try{assert.equal((await p.workCenter.findUnique({where:{id:'P30-PRESERVE-WC'}}))?.code,'P30-PRESERVE-WC');assert.equal((await p.user.findUnique({where:{id:'P30-PRESERVE-USER'}}))?.name,'P30 preserved user');assert.equal((await p.item.findUnique({where:{id:'P30-PRESERVE-ITEM'}}))?.itemType,'COMPONENT');assert.equal(await p.planException.count(),0);assert.equal(await p.planControlDraft.count(),0);console.log('P30 additive migration preserved synthetic P29 records and created empty tracking tables')}finally{await p.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
