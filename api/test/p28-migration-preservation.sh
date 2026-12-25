#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P28 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p27-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p28_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p28_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p27-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id","code","name","updatedAt") VALUES ('P28-PRESERVE-WC','P28-PRESERVE-WC','P28 synthetic preserved work center',CURRENT_TIMESTAMP);
INSERT INTO "Role" ("id","code","name","permissions","updatedAt") VALUES ('P28-PRESERVE-ROLE','P28-PRESERVE-ROLE','P28 preservation role',ARRAY['quality:*'],CURRENT_TIMESTAMP);
INSERT INTO "User" ("id","username","email","passwordHash","name","roleId","updatedAt") VALUES ('P28-PRESERVE-USER','p28-preserve','p28-preserve@example.invalid','unused','P28 preserved user','P28-PRESERVE-ROLE',CURRENT_TIMESTAMP);
INSERT INTO "Item" ("id","itemCode","name","itemType","updatedAt") VALUES ('P28-PRESERVE-ITEM','P28-PRESERVE-ITEM','P28 preserved synthetic item','COMPONENT',CURRENT_TIMESTAMP);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225140000_quality_improvement_tracker/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const prisma=new PrismaClient();try{assert.equal((await prisma.workCenter.findUnique({where:{id:'P28-PRESERVE-WC'}}))?.code,'P28-PRESERVE-WC');assert.equal((await prisma.user.findUnique({where:{id:'P28-PRESERVE-USER'}}))?.name,'P28 preserved user');assert.equal((await prisma.item.findUnique({where:{id:'P28-PRESERVE-ITEM'}}))?.itemType,'COMPONENT');assert.equal(await prisma.qualityImprovementCase.count(),0);console.log('P28 additive migration preserved synthetic P27 records and created empty improvement tracking tables')}finally{await prisma.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
