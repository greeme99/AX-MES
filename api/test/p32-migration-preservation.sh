#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P32 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p31-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p32_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p32_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p31-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "Alert" ("id","alertType","severity","sourceType","sourceId","message")
VALUES ('P32-PRESERVE-ALERT','MACHINE','WARNING','MACHINE','P32-PRESERVE-SOURCE','P31 alert preserved');
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225180000_durable_alert_contract/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const p=new PrismaClient();try{const row=await p.alert.findUnique({where:{id:'P32-PRESERVE-ALERT'}});assert.ok(row);assert.equal(row.message,'P31 alert preserved');assert.equal(row.code,null);assert.equal(row.title,null);assert.equal(row.status,'OPEN');console.log('P32 additive migration preserved existing P31 alert data and left new display fields nullable')}finally{await p.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
