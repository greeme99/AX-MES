CREATE TABLE "OperatorBadgeCredential" (
  "operatorId" TEXT NOT NULL PRIMARY KEY,
  "pinHash" TEXT NOT NULL,
  "mustChange" BOOLEAN NOT NULL DEFAULT true,
  "failedAttempts" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OperatorBadgeCredential_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "OperatorBadgeProof" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "credentialHash" TEXT NOT NULL,
  "operatorId" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "actorSub" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OperatorBadgeProof_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "OperatorBadgeProof_expiresAt_idx" ON "OperatorBadgeProof"("expiresAt");
CREATE INDEX "OperatorBadgeProof_operationId_actorSub_idx" ON "OperatorBadgeProof"("operationId", "actorSub");
