-- MES 수신 Event 멱등 처리용 Inbox (06 ADR-005, Wave 3 W3-1).
CREATE TABLE IF NOT EXISTS "MesInboxEvent" (
    "eventId"    TEXT PRIMARY KEY,
    "type"       TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "MesInboxEvent_type_idx" ON "MesInboxEvent"("type");
