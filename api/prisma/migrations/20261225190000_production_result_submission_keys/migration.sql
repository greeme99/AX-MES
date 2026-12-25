-- P42: additive retry identity; all existing reports remain valid with a null key.
ALTER TABLE "ProductionResult"
  ADD COLUMN "submissionKey" VARCHAR(64);

CREATE UNIQUE INDEX "ProductionResult_operationId_submissionKey_key"
  ON "ProductionResult"("operationId", "submissionKey");
