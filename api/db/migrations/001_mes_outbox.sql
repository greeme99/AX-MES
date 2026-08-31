-- MES Transactional Outbox (06 ADR-005·020, Wave 2 W2-1). ERP·WMS와 동일 패턴.
CREATE TABLE IF NOT EXISTS "MesOutbox" (
    "id"          TEXT PRIMARY KEY,
    "type"        TEXT NOT NULL,
    "source"      TEXT NOT NULL DEFAULT '/domains/mes',
    "time"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payload"     JSONB NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),
    "attempts"    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "MesOutbox_publishedAt_idx" ON "MesOutbox"("publishedAt");
