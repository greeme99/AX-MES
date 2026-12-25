#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P29 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p28-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p29_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p29_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p28-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id","code","name","updatedAt") VALUES ('P29-PRESERVE-WC','P29-PRESERVE-WC','P29 preserved work center',CURRENT_TIMESTAMP);
INSERT INTO "Role" ("id","code","name","permissions","updatedAt") VALUES ('P29-PRESERVE-ROLE','P29-PRESERVE-ROLE','P29 preservation role',ARRAY['planning:*'],CURRENT_TIMESTAMP);
INSERT INTO "User" ("id","username","email","passwordHash","name","roleId","updatedAt") VALUES ('P29-PRESERVE-USER','p29-preserve','p29-preserve@example.invalid','unused','P29 preserved user','P29-PRESERVE-ROLE',CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id","itemCode","name","itemType","updatedAt") VALUES ('P29-PRESERVE-ITEM','P29-PRESERVE-ITEM','P29 preserved item','COMPONENT',CURRENT_TIMESTAMP);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225150000_resource_work_calendar/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const p=new PrismaClient();try{assert.equal((await p.workCenter.findUnique({where:{id:'P29-PRESERVE-WC'}}))?.code,'P29-PRESERVE-WC');assert.equal((await p.user.findUnique({where:{id:'P29-PRESERVE-USER'}}))?.name,'P29 preserved user');assert.equal((await p.item.findUnique({where:{id:'P29-PRESERVE-ITEM'}}))?.itemType,'COMPONENT');assert.equal(await p.workCalendar.count(),0);assert.equal(await p.resourceBaseline.count(),0);console.log('P29 additive migration preserved synthetic P28 records and created empty baseline tables')}finally{await p.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
