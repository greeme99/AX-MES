#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing P39 migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected isolated mes_e2e database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p38-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p39_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p39_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p38-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "WorkCenter" ("id","code","name","updatedAt") VALUES ('P39-PRESERVE-WC','P39-PRESERVE-WC','P39 preserved synthetic line',CURRENT_TIMESTAMP);
INSERT INTO "Role" ("id","code","name","permissions","updatedAt") VALUES ('P39-PRESERVE-ROLE','P39-PRESERVE-ROLE','P39 preserved synthetic role',ARRAY['quality:*'],CURRENT_TIMESTAMP);
INSERT INTO "User" ("id","username","email","passwordHash","name","roleId","updatedAt") VALUES ('P39-PRESERVE-USER','p39-preserve','p39-preserve@example.invalid','unused','P39 preserved user','P39-PRESERVE-ROLE',CURRENT_TIMESTAMP);
INSERT INTO "Document" ("id","docNumber","title","type","updatedAt") VALUES ('P39-PRESERVE-DOC','P39-PRESERVE-DOC','P39 preserved synthetic evidence','FORM',CURRENT_TIMESTAMP);
SQL
{ printf 'SET search_path TO p39_migration;\n'; cat prisma/migrations/20261225153000_line_audit_observation_drafts/migration.sql; } > /tmp/p39-line-audit-observation-migration.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p39-line-audit-observation-migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const db=new PrismaClient();try{assert.equal((await db.workCenter.findUnique({where:{id:'P39-PRESERVE-WC'}}))?.code,'P39-PRESERVE-WC');assert.equal((await db.user.findUnique({where:{id:'P39-PRESERVE-USER'}}))?.name,'P39 preserved user');assert.equal((await db.document.findUnique({where:{id:'P39-PRESERVE-DOC'}}))?.docNumber,'P39-PRESERVE-DOC');assert.equal(await db.lineAuditObservationDraft.count(),0);assert.equal(await db.lineAuditObservationHistory.count(),0);console.log('P39 additive migration preserved existing synthetic WorkCenter/User/Document rows and created empty draft/history tables')}finally{await db.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
