#!/usr/bin/env bash
set -euo pipefail
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected the isolated mes_e2e CI database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p26-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p27_migration"
npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p27_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p26-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "Item" ("id", "itemCode", "name", "itemType", "updatedAt")
VALUES ('P27-MIGRATION-PRESERVE', 'P27-MIGRATION-PRESERVE', 'P27 synthetic preserved item', 'COMPONENT', CURRENT_TIMESTAMP);
INSERT INTO "CodeMasterEntry" ("id", "domainKey", "code", "name", "createdById", "createdByName", "updatedById", "updatedByName", "updatedAt")
VALUES ('P27-CODE-PRESERVE', 'SYS_COMMON', 'P27-PRESERVE', 'P27 preserved code', 'synthetic', 'Synthetic', 'synthetic', 'Synthetic', CURRENT_TIMESTAMP);
SQL
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261225130000_inspection_mapping_draft/migration.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client')
;(async()=>{const prisma=new PrismaClient();try{const item=await prisma.item.findUnique({where:{id:'P27-MIGRATION-PRESERVE'}});const code=await prisma.codeMasterEntry.findUnique({where:{id:'P27-CODE-PRESERVE'}});assert.equal(item?.itemType,'COMPONENT');assert.equal(code?.code,'P27-PRESERVE');assert.equal(await prisma.inspectionMappingDraft.count(),0);console.log('P27 additive migration preserved synthetic P26 Item/CodeMaster records and created empty mapping tables')}finally{await prisma.$disconnect()}})().catch(e=>{console.error(e);process.exitCode=1})
NODE
