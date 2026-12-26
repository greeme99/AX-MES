CREATE TYPE "ShipmentIssueReservationStatus" AS ENUM ('RESERVED', 'DISPATCH_STARTED', 'COMMITTED', 'CANCELLED', 'EXPIRED', 'RECONCILIATION_REQUIRED');

CREATE TABLE "ShipmentLineAllocation" (
  "id" TEXT NOT NULL,
  "erpShipmentLineId" UUID NOT NULL,
  "shipmentId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "lotNo" TEXT NOT NULL,
  "uom" TEXT NOT NULL,
  "allocatedQty" DECIMAL(15,3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentLineAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShipmentLineAllocation_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ShipmentLineAllocation_positive_qty" CHECK ("allocatedQty" > 0),
  CONSTRAINT "ShipmentLineAllocation_nonempty_keys" CHECK (length(trim("itemId")) > 0 AND length(trim("lotNo")) > 0 AND length(trim("uom")) > 0)
);
CREATE UNIQUE INDEX "ShipmentLineAllocation_erpShipmentLineId_shipmentId_key" ON "ShipmentLineAllocation"("erpShipmentLineId", "shipmentId");
CREATE INDEX "ShipmentLineAllocation_shipmentId_lotNo_idx" ON "ShipmentLineAllocation"("shipmentId", "lotNo");
CREATE INDEX "ShipmentLineAllocation_erpShipmentLineId_idx" ON "ShipmentLineAllocation"("erpShipmentLineId");

CREATE TABLE "ShipmentIssueReservation" (
  "id" TEXT NOT NULL,
  "allocationId" TEXT NOT NULL,
  "requestId" UUID NOT NULL,
  "requestPayloadHash" CHAR(64) NOT NULL,
  "reservationToken" UUID NOT NULL,
  "quantity" DECIMAL(15,3) NOT NULL,
  "uom" TEXT NOT NULL,
  "status" "ShipmentIssueReservationStatus" NOT NULL DEFAULT 'RESERVED',
  "leaseExpiresAt" TIMESTAMP(3) NOT NULL,
  "dispatchStartedAt" TIMESTAMP(3),
  "committedAt" TIMESTAMP(3),
  "issueReference" TEXT,
  "cancelledAt" TIMESTAMP(3),
  "cancellationReason" TEXT,
  "cancelledBySub" TEXT,
  "resolutionEvidenceRef" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentIssueReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShipmentIssueReservation_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "ShipmentLineAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ShipmentIssueReservation_positive_qty" CHECK ("quantity" > 0),
  CONSTRAINT "ShipmentIssueReservation_nonempty_uom" CHECK (length(trim("uom")) > 0)
);
CREATE UNIQUE INDEX "ShipmentIssueReservation_requestId_key" ON "ShipmentIssueReservation"("requestId");
CREATE UNIQUE INDEX "ShipmentIssueReservation_reservationToken_key" ON "ShipmentIssueReservation"("reservationToken");
CREATE UNIQUE INDEX "ShipmentIssueReservation_issueReference_key" ON "ShipmentIssueReservation"("issueReference");
CREATE INDEX "ShipmentIssueReservation_allocationId_status_idx" ON "ShipmentIssueReservation"("allocationId", "status");
CREATE INDEX "ShipmentIssueReservation_status_leaseExpiresAt_idx" ON "ShipmentIssueReservation"("status", "leaseExpiresAt");

CREATE TABLE "ShipmentIssueReservationHistory" (
  "id" TEXT NOT NULL,
  "reservationId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "actorType" TEXT NOT NULL,
  "actorId" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentIssueReservationHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShipmentIssueReservationHistory_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "ShipmentIssueReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ShipmentIssueReservationHistory_reservationId_createdAt_idx" ON "ShipmentIssueReservationHistory"("reservationId", "createdAt");
