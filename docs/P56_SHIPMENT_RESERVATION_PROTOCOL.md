# P56 출하 라인·LOT 예약 프로토콜 초안

## 범위와 기준

P56은 P55에서 확정한 다섯 업무 결정을 바꾸지 않고 안전한 연계 기반을 정한다. 확인된 기준 소스는 MES P54/P55 head 61a830f8d7318a7c19d68033f0cf9cb41f98179a / 9710f2963c4bd2f3d6b15a8ab9fc3e83b4942149, ERP main 328840b4b5d2ded4a764e2375ad3daef775c750d 이다.

현재 MES Shipment은 itemId 및 nullable lotId를 갖고, P54 ShipmentHold는 local shipment/WO/outgoing inspection를 참조한다. ERP shipment_instruction_lines는 UUID, item, instructed quantity, UOM을 갖지만 LOT 배정은 확인되지 않았다. ERP의 /internal/events/wms-goods-issue는 WMS 출고 완료 이벤트를 받은 뒤 원장을 처리한다. 이 endpoint만으로 물리 출하 전 차단을 보증할 수 없다.

## 데이터 모델 제안

ERP shipment line UUID는 외부 불변 키다. MES는 이를 local ID로 추측하거나 단순 item/LOT 조합으로 자동 매칭하지 않는다. 하나의 ERP 라인이 여러 MES Shipment/LOT에 할당될 수 있도록 별도 allocation 관계를 둔다.

- ShipmentLineAllocation:
  - erpShipmentLineId (UUID from ERP), mesShipmentId (FK), itemId, lotNo, uom, allocatedQty
  - unique (erpShipmentLineId, mesShipmentId); line ID, itemId, UOM must agree with ERP; lotNo must agree with MES Shipment/WO
  - one ERP line → many allocations/LOTs; allocation totals are bounded by ERP instructedQty
  - allocation is established only from an authenticated ERP shipment instruction/assignment flow; no unverified free-text line ID
- ShipmentIssueReservation:
  - requestId (idempotency key), allocationId, canonical payload hash, quantity, UOM, status
  - reservationToken (opaque random ID), createdAt, leaseExpiresAt, committedAt/cancelledAt/expiredAt, ERP goods-issue reference
  - unique requestId; a reused requestId with changed allocation/quantity/UOM is conflict
  - quantity must be positive and use the allocation UOM; UOM conversion is rejected unless ERP supplies a verified conversion contract
- Keep P54 ShipmentHold as the quality history ledger. Do not mutate it into stock or shipment accounting.

ERP remains authoritative for shipment instruction and posted goods issue totals. MES is the atomic arbiter for HOLD-versus-reservation on each verified allocation. The ERP transaction must independently lock its line and guarantee cumulative goods issue <= instructedQty. This is a coordinated protocol, not a distributed database transaction.

## Atomic state transitions

All reservation and HOLD-create operations for an allocation must lock the same MES allocation row in a serializable transaction (or use an equivalent advisory lock keyed by allocation ID). The transaction reads active HOLD and active reservation then changes state. A plain HTTP check followed later by an ERP write is not safe.

1. Reserve(requestId, allocationId, qty, uom)
   - Validate allocation identity and units; lock allocation; reject if active HOLD exists or another live reservation conflicts.
   - Insert RESERVED with a unique requestId and an opaque token. Identical replay returns the existing reservation; changed payload returns conflict.
   - If the line mapping, item/LOT relation, quantity, or service identity is unknown, reject.
2. Hold create
   - Lock the same allocation row. If RESERVED or RECONCILIATION_REQUIRED exists, reject HOLD creation as a concurrent transition; otherwise create the P54 HOLD record.
   - If a HOLD is ACTIVE, reserve is rejected.
3. ERP/WMS issue
   - WMS must obtain RESERVED token before physical movement. Without a valid token, dispatch must stop.
   - ERP rechecks and locks its own line, applies idempotency and quantity cap in one DB transaction, records the goods issue, and calls MES Confirm with the same requestId/token.
4. Confirm, cancel, and expiry
   - Confirm changes RESERVED → COMMITTED and is idempotent for the same ERP issue reference. Conflicting references fail closed.
   - Cancel is allowed only with positive evidence that WMS did not move goods and ERP did not post an issue.
   - Lease elapsed alone is not proof of no physical issue. An unresolved outcome becomes RECONCILIATION_REQUIRED and remains blocking until an authorized reconciliation confirms no issue or confirms/records the issue. Only verified no-issue may transition to EXPIRED/CANCELLED.
   - Re-HOLD and future reservation are blocked while the prior result is unresolved.

P54's existing HOLD create/release transactions must use the shared allocation lock; otherwise the hold-reservation race remains. Multi-lot requests lock allocations in stable ID order to avoid deadlock. API operations and state changes need a per-request audit trail with actor/service, requestId, allocation key, result, and time, without secrets or quality reason text in unrelated ERP logs.

## Failure and retry behavior

- Same requestId + same canonical payload: return the stored state/token and do not create another reservation or ERP posting.
- Same requestId + changed payload: 409 conflict.
- HOLD active, mapping missing, item/LOT/UOM mismatch, quantity over cap, invalid token, or contract-version mismatch: deny.
- MES unavailable before reservation: deny; no WMS dispatch.
- ERP result unknown after reservation: keep the allocation blocked as RECONCILIATION_REQUIRED; do not infer cancellation from timeout.
- ERP posted issue but MES confirm unavailable: ERP must preserve its committed idempotent receipt and retry MES confirm with same requestId; do not repost goods issue.
- Demo mode never invokes real ERP/MES/WMS endpoints.

## 운영 데이터 흐름 선행 조건

Safe physical prevention requires a WMS/dispatch caller to ask for reservation before goods move. The current post-issue WMS event cannot provide that guarantee. A new integration must also provide verified line-to-LOT allocation and internal service identity. Without those pieces, the protocol may be exercised only as a synthetic isolated state machine; it must not be described as active shipment blocking.

## 검증 계획

The targeted synthetic PostgreSQL/HTTP suite should cover:
- one ERP line allocated to two LOTs; correct item/UOM and per-LOT allocation; unknown/wrong key rejection
- reserve vs HOLD create concurrent race; exactly one transition wins under the shared lock
- two concurrent reservations and partial quantities; ERP instructed quantity is never exceeded
- same request ID replay, changed-payload conflict, ERP post retry, MES confirm retry
- cancel with verified no-issue; timeout/unknown outcome remains blocking; expiry after positive reconciliation only
- active HOLD blocks reserve; authorized non-self release permits a later reservation while retaining history
- unauthenticated/service-auth failure, demo no-network path, and unchanged ERP inventory before a synthetic committed issue

The user selected all three recommendations above: mTLS; a 2-minute lease for synthetic tests only; and blocking reconciliation for unknown issue outcomes. Production lease duration still requires measured WMS timing and explicit rollout configuration. This PR remains a document-only protocol; no schema/API code or runtime E2E pass is claimed. No local tests, migrations, ERP writes, physical issue, production data, merge, or deployment were performed.

## 세 결정을 위한 권고와 옵션

1. **서비스 인증**
   - 권고: ERP↔MES mTLS service identity, endpoint-scoped authorization, certificate rotation.
   - 대안: TLS plus a dedicated per-environment shared secret with rotation and constant-time comparison. Do not reuse user JWT or expose credentials to browser.
2. **예약 lease**
   - 권고: 2-minute synthetic default only, configurable; before production select using measured WMS p95 plus retry margin. Expiry by itself never releases an ambiguous physical issue.
   - 대안: 5-minute default to accommodate slower dispatch; this blocks HOLD/other reservations longer.
3. **Unknown issue outcome**
   - 권고: keep RECONCILIATION_REQUIRED and block the allocation until ERP/WMS evidence or authorized manual reconciliation proves no issue/records the issue.
   - 대안: after lease, auto-cancel only when ERP/WMS positively confirms no physical movement and no ERP post. A timeout alone never qualifies.


## Decision record

The user approved the recommended options for service authentication, synthetic lease, and unknown outcomes on 2026-12-26: use mTLS; use a 2-minute synthetic-only lease; keep an unknown physical/ERP outcome blocked for authorized reconciliation. This approval does not authorize production endpoint configuration, physical dispatch, database migration, or deployment. The 2-minute value must not be copied into production without observed WMS p95/retry data.
