#!/usr/bin/env bash
set -euo pipefail

# Run only against this workflow's ephemeral PostgreSQL service.
case "${DATABASE_URL:-}" in *127.0.0.1*|*localhost*) ;; *) echo 'Refusing migration test outside loopback PostgreSQL'; exit 2;; esac
case "${DATABASE_URL:-}" in */mes_e2e*) ;; *) echo 'Expected the isolated mes_e2e CI database'; exit 2;; esac
git -C "$GITHUB_WORKSPACE" fetch --no-tags --depth=1 origin "$GITHUB_BASE_REF"
git -C "$GITHUB_WORKSPACE" show "FETCH_HEAD:api/prisma/schema.prisma" > /tmp/ax-mes-p25-prisma-schema.prisma
test_url="${DATABASE_URL}?schema=p26_migration"

npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
CREATE SCHEMA IF NOT EXISTS p26_migration;
SQL
DATABASE_URL="$test_url" npx prisma db push --schema /tmp/ax-mes-p25-prisma-schema.prisma --skip-generate
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --stdin <<'SQL'
INSERT INTO "Item" ("id", "itemCode", "name", "itemType", "updatedAt")
VALUES ('P26-MIGRATION-PRESERVE', 'P26-MIGRATION-PRESERVE', 'P26 synthetic preserved item', 'COMPONENT', CURRENT_TIMESTAMP);
SQL
{ printf 'SET search_path TO p26_migration;\n'; cat prisma/migrations/20261225120000_code_master_registry/migration.sql; } > /tmp/p26-code-master-registry.sql
DATABASE_URL="$test_url" npx prisma db execute --schema prisma/schema.prisma --file /tmp/p26-code-master-registry.sql
DATABASE_URL="$test_url" node <<'NODE'
const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
;(async () => {
  const prisma = new PrismaClient()
  try {
    const item = await prisma.item.findUnique({ where: { id: 'P26-MIGRATION-PRESERVE' } })
    assert.equal(item?.itemCode, 'P26-MIGRATION-PRESERVE')
    assert.equal(item?.itemType, 'COMPONENT')
    const entries = await prisma.codeMasterEntry.count()
    assert.equal(entries, 0)
    console.log('P26 additive migration preserved the pre-existing synthetic P25 Item and created empty registry tables')
  } finally { await prisma.$disconnect() }
})().catch(error => { console.error(error); process.exitCode = 1 })
NODE
