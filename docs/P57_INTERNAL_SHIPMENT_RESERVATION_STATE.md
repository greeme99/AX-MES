# P57 내부 출고예약 상태 전이 기반 — 설계 검토

## P57에서 고정된 안전 경계

- 기존 ERP 출고, 재고, 청구, 전표 경로에는 연결하지 않는다.
- 미인증 HTTP endpoint나 WMS/ERP 실제 연계는 추가하지 않는다.
- 신규 상태 전이는 격리 합성 PostgreSQL에서만 검증한다.
- 인증 기본은 ERP↔MES mTLS, 합성 예약 lease는 2분, 결과 불명은 대사 완료까지 차단으로 승인됐다.
- 2분은 운영값이 아니다. 운영 lease는 측정된 WMS 처리시간과 재시도 여유로 다시 정해야 한다.
- 확인 소스: MES P54/P56 branch, P56 exact head d3f7b88465fe26dbb9600d17aa04c3c15aa5eed4; ERP main 328840b4b5d2ded4a764e2375ad3daef775c750d.

현재 P54 ShipmentHold.create는 shipment/WO/inspection 조회 뒤 insert한다. 공통 allocation 잠금 및 reservation 검사는 아직 없다. 두 연산을 독립 transaction으로 둔 채 테스트만 추가하면 경합을 검증한 것이 아니다.

## 제안 모델

- ShipmentLineAllocation: ERP 출하 지시 라인 UUID, MES Shipment FK, itemId, lotNo, uom, allocatedQty. 한 ERP 라인에서 LOT별 복수 MES Shipment allocation을 허용한다. 라인 키와 품목/UOM은 ERP 지시와 검증되어야 하며 LOT는 해당 MES Shipment/WO와 일치해야 한다.
- ShipmentIssueReservation: requestId unique, allocation FK, canonical payload hash, quantity/UOM, opaque token, 상태, createdAt/leaseExpiresAt, ERP issue reference, cancel/reconciliation evidence.
- requestId가 같고 payload가 같으면 기존 결과를 돌려준다. payload가 다르면 충돌. ERP는 자신의 DB transaction에서 instructedQty 누계를 별도로 제한한다.
- 두 모델 모두 내부 DB 모델뿐이다. 생산에서는 검증된 ERP 할당 입력 경로가 구성되기 전까지 allocation row를 임의 생성하지 않는다.

## 로컬 원자성 및 상태

MES의 allocation row와 parent Shipment row를 같은 순서로 잠가 HOLD 및 예약 연산을 직렬화한다.

- reserve: allocation, item, UOM, LOT 및 양수 수량 확인 → active HOLD/경합 예약 검사 → RESERVED 기록; lease 2분(합성만)
- same requestId/payload: 기존 state/token 반환; changed payload: conflict
- confirm: 같은 request/token + ERP goods issue reference면 RESERVED 또는 RECONCILIATION_REQUIRED를 COMMITTED로 바꿈; 동일 참조 재시도는 idempotent
- cancel: WMS 미이동 및 ERP 미반영을 가리키는 양의 증거 참조를 요구
- lease 만료 또는 응답 불명: 자동 해제·재사용 금지; RECONCILIATION_REQUIRED로 잠그고, 권한 있는 대사만 COMMITTED 또는 취소/EXPIRED로 결정
- multi-LOT lock은 allocation ID 정렬 순서로 취득해 교착을 줄인다.
- 예약·취소·확정·거절은 actor/request/allocation/result/time을 기록한다. secret이나 외부로 보낼 품질 사유 원문은 기록하지 않는다.

## 승인안 A와 WMS handoff 한계

사용자가 승인한 우선순위는 A다. WMS가 실물 이동 전에 dispatch-start handshake를 보내야 MES가 RESERVED와 실물 착수 경계를 구분할 수 있지만, 현재 WMS caller/API는 확인되지 않았다.

- RESERVED 상태에서 새 HOLD 요청이 오면 같은 transaction에서 예약을 취소하고 HOLD 사유를 기록한다. 이후 beginDispatch는 거부된다.
- DISPATCH_STARTED 이후 새 HOLD 요청은 active HOLD 원장에 기록하고 reservation을 RECONCILIATION_REQUIRED로 바꾼다. 재시도/후속 출고는 차단하며, 이미 시작된 물리 이동을 취소했다고 표시하지 않는다.
- 결과 불명은 대사 전까지 차단한다. ERP issue reference가 확인되면 confirm, WMS 미이동과 ERP 미반영이 모두 확인되면 양의 증거 참조를 갖고 cancel/expire한다.

이 상태 전이는 WMS의 물리 호출과 원자적이지 않다. 따라서 실제 물리 차단을 주장하려면 pre-dispatch WMS caller와 handoff 확인이 필요하다. 기존 P54 hold를 숨기거나 예약 token만으로 출고를 승인하지 않는다.

## 합성 PostgreSQL targeted E2E 계획

1. ERP line UUID 하나가 서로 다른 LOT의 두 MES Shipment allocation으로 연결; 정확한 item/UOM/LOT만 통과, mismatch/unknown mapping 거부.
2. 같은 requestId와 payload 2개 동시 reserve → 단일 reservation/token; 같은 requestId의 수량/UOM 변경 → conflict.
3. 서로 다른 requestId가 동일 allocation을 동시에 reserve → 승인된 active reservation 하나만, 나머지 conflict.
4. active HOLD가 있으면 reserve 차단; active reservation과 HOLD 요청 경합에서 최종 선택을 위 정책 A 또는 B로 검증.
5. reserved quantity와 committed quantity가 allocatedQty를 넘지 않으며, ERP line instructedQty는 ERP synthetic transaction 쪽에서 별도로 검사.
6. 예약 lease를 DB에서 과거 시각으로 이동한 뒤 재요청 → RECONCILIATION_REQUIRED 및 차단 유지; timeout alone으로 취소하지 않음.
7. positive no-issue evidence를 가진 cancel은 idempotent; confirm은 ERP issue reference에 대해 idempotent.
8. demo/read-only에는 실제 서비스 호출 없음; 본 PR에는 HTTP route 및 실제 WMS integration 없음.

## 구현 및 검증 상태

P57 branch에 additive Prisma 모델/migration, reservation service, P54 HOLD create와 공유하는 parent Shipment row lock, append-only transition history, synthetic PostgreSQL targeted E2E를 추가했다. 새 HTTP route와 실제 ERP/WMS/재고/전표 경로 연결은 없다. 본문에 적은 runtime 시나리오는 PR CI 검증 중이며 성공 확인 전까지 통과로 보고하지 않는다. 운영 DB·WMS·ERP·재고·전표·배포·main은 변경하지 않았다.

## P60 verified ERP evidence snapshot

- The existing MDM consumer stores event `data.id` in MES `Item.mdmItemId`; ERP's MDM consumer stores the same canonical UUID in `erp.item_references.item_id`. MES `Item.id` is a separate local CUID and must not be used as ERP `item_id`.
- P60 adds nullable, all-or-none evidence columns to `ShipmentLineAllocation`: ERP reservation header UUID, per-LOT allocation UUID, ERP LOT UUID, ERP item UUID, warehouse code and child allocation quantity. Existing rows remain unchanged and remain visibly unverified.
- MES reserve checks the stored ERP item UUID against the locked Item's current `mdmItemId`, exact MDM/local UOM and child quantity against the allocation amount. It includes the immutable ERP evidence in the idempotency hash. Missing or inconsistent evidence is rejected; same-key evidence changes conflict.
- No HTTP/import endpoint accepts these values. Allocation evidence remains internal and must come from a future authenticated service handoff. Synthetic tests seed an isolated row; they do not prove that an external caller authenticated or that a real ERP response was received.
- P60 still does not establish mTLS, compare the ERP warehouse against an MES warehouse master (none exists on Shipment), or bridge ERP HOLD state to physical WMS dispatch. Those require an authenticated caller and integration protocol before production use.


## P61 synthetic mutual-TLS transport boundary

- Added an opt-in Node HTTPS server factory that requires a supplied server key/certificate and trusted CA, requests and validates client certificates, enforces TLS 1.2 or newer, and authorizes only the exact ERP reservation-evidence SPIFFE URI from the TLS peer certificate SAN.
- Identity is read from the TLS socket, never from forwarded headers. Missing credentials fail configuration; missing/untrusted/expired client certificates fail the TLS handshake; a different identity from the trusted CA is denied before the handler is called.
- The factory is not registered in Nest `AppModule` or the main HTTP listener and does not persist P60 evidence. It is a synthetic transport primitive only. No production mTLS identity, route, certificate path, WMS call, or ERP/Shipment mapping is configured.
- CI generates short-lived synthetic CA/server/client keys under the OS temporary directory and removes them after the test. No key or certificate is stored in source, logs, or artifacts.
- P61 proves transport authentication behavior only. It does not prove a real ERP→MES exchange, ERP HOLD attestation, MES warehouse mapping, WMS pre-dispatch, or physical shipment safety.

Before enabling a production listener, the ERP and MES owners still need to decide who issues and rotates the service certificates, how the ERP shipment line and per-LOT allocation bind to a MES Shipment/allocation, what MES warehouse key is authoritative, which listener/network path is used, and how WMS confirms pre-dispatch. Until those contracts exist, the production evidence import and dispatch path remain unavailable and fail closed.


## P62 approved warehouse and shipment binding decisions

The user approved both P62 recommendations. These decisions define the next connection contract; they do not enable production access or a guessed MES shipment link.

### Warehouse identity

- AX-Platform MDM has company, plant and item masters, but no warehouse master model. The accessible standalone repository list did not contain an AX-MDM repository; the MDM source is in AX-Platform `platform/apps/mdm`.
- AX-WMS is the warehouse source of truth. Its `Warehouse.id` is a UUID and the database uniquely scopes business codes by `(companyCode, warehouseCode)`.
- The existing central ERP ShipmentInstruction v1 carries `companyCode` and `warehouseCode`. The central WMS event schema defines a `warehouse.synced.v1` payload with `id`, `companyCode`, `warehouseCode`, name and status, and AX-ERP has a read-only warehouse projection keyed by UUID and unique company/code. Read-only source review found no WMS warehouse-sync event producer in the accessible AX-WMS or AX-Platform WMS code, so this is a contract/consumer path, not a verified current delivery path.
- Approved direction: preserve the WMS UUID as canonical identity and validate the company/code pair alongside it. MES must receive the mapping through an authenticated WMS-owned projection/sync; it cannot infer UUID identity from code alone. No MES Warehouse projection or external mapping importer is implemented yet.

### ERP line and LOT allocation binding

- The ERP line UUID is `shipment_instruction_lines.id`; the central ERP ShipmentInstruction event carries it as `lines[].lineId`.
- ERP draft reservation work (#10/#11) produces a reservation-header UUID and distinct per-LOT allocation UUIDs. WMS preserves ERP `lineId` as `sourceLineId`; its goods-issue binding returns that exact key as `refId`.
- MES Shipment has no ERP shipment-instruction ID, company code or warehouse key. P60's internal allocation row can store the line/header/child allocation evidence but there is no trusted event consumer or existing path that tells ERP which MES Shipment corresponds to the ERP line/LOT child allocation.
- Approved direction: ERP should transactionally publish a versioned reservation-evidence outbox event containing the instruction ID, line UUID, reservation UUID, per-LOT allocation UUID, MDM item UUID, WMS warehouse UUID plus company/code, ERP LOT UUID/number, exact base UOM and allocated quantity. MES should persist the event idempotently only against an explicit, previously established MES Shipment correlation and verify every field against its warehouse projection and shipment allocation. Missing, ambiguous or conflicting shipment mapping rejects the evidence.
- The exact correlation-creation handshake remains an implementation prerequisite: there is no current ERP→MES event/API that creates or returns the MES Shipment key. Item/LOT/quantity similarity is not sufficient to select a shipment. No arbitrary auto-match or manual mapping authority is enabled by this approval.

### Remaining deployment and dispatch gates

- ERP reservation outbox production, MES authenticated ingestion and WMS UUID projection are not wired across repositories. P61's synthetic mTLS helper is not registered as an application listener.
- Certificate issuer/identity and rotation, listener ownership/network placement, WMS pre-dispatch acknowledgment, and unknown-outcome/reconciliation policy require the service/platform owners.
- ERP #11's JWT-only `begin-dispatch` remains fail-closed. No WMS physical operation, ERP inventory/ledger, operational certificate, DB, deployment or main branch was changed.
