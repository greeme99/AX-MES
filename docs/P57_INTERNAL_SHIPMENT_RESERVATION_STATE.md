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

## HOLD와 WMS handoff 경합: 정책 결정 필요

WMS가 실물 이동 전에 dispatch-start handshake를 보내야 MES가 RESERVED와 실물 착수 경계를 구분할 수 있다. 현재 그런 WMS caller/API는 확인되지 않았으므로 구현하거나 물리 차단을 주장하지 않는다. DISPATCH_STARTED 전후의 신규 품질 HOLD 우선순위는 아직 현업 결정 전이다.

**권고안 A (기본 제안)**: RESERVED 상태이고 dispatch-start가 아직 없을 때 새 HOLD 요청이 오면, 같은 transaction에서 reservation을 취소하고 HOLD 사유를 보존해 등록한다. 이후 dispatch-start는 거부된다. 이미 DISPATCH_STARTED인 요청에는 HOLD 요청을 별도 보류 상태로 기록하고 즉시 신규/추가 출고를 막으며, 진행 중 물량은 ERP/WMS 대사 대상으로 남긴다. 물리 이동이 이미 시작된 건을 취소했다고 표시하지 않는다.

**옵션 B**: 진행 중 reservation이 있는 allocation에 대한 새 HOLD는 즉시 HOLD ledger에 추가하지 않고, 별도 pending-request로 보존해 dispatch-start/취소 결과를 확인한 뒤 활성 HOLD로 승격한다. 처리 지연은 늘지만 동시에 active HOLD와 이미 시작된 출고가 공존하는 의미를 줄인다.

A/B 중 실제 운영 우선순위를 확정하지 않은 상태에서는 이 경합을 기능으로 구현하지 않는다. 기존 P54 hold를 숨기거나 reservation token만 믿고 dispatch를 승인하지 않는다.

## 합성 PostgreSQL targeted E2E 계획

1. ERP line UUID 하나가 서로 다른 LOT의 두 MES Shipment allocation으로 연결; 정확한 item/UOM/LOT만 통과, mismatch/unknown mapping 거부.
2. 같은 requestId와 payload 2개 동시 reserve → 단일 reservation/token; 같은 requestId의 수량/UOM 변경 → conflict.
3. 서로 다른 requestId가 동일 allocation을 동시에 reserve → 승인된 active reservation 하나만, 나머지 conflict.
4. active HOLD가 있으면 reserve 차단; active reservation과 HOLD 요청 경합에서 최종 선택을 위 정책 A 또는 B로 검증.
5. reserved quantity와 committed quantity가 allocatedQty를 넘지 않으며, ERP line instructedQty는 ERP synthetic transaction 쪽에서 별도로 검사.
6. 예약 lease를 DB에서 과거 시각으로 이동한 뒤 재요청 → RECONCILIATION_REQUIRED 및 차단 유지; timeout alone으로 취소하지 않음.
7. positive no-issue evidence를 가진 cancel은 idempotent; confirm은 ERP issue reference에 대해 idempotent.
8. demo/read-only에는 실제 서비스 호출 없음; 본 PR에는 HTTP route 및 실제 WMS integration 없음.

## 현재 결과

이 PR은 정책 선택 전의 설계 문서만 포함한다. PostgreSQL schema, TypeScript service, migrations, runtime tests는 아직 변경하지 않았고 targeted E2E를 실행하지 않았다. 승인된 안전 구현을 위해서는 HOLD-vs-dispatch-start A/B 결정을 먼저 확정해야 한다. 운영 DB·WMS·ERP·재고·전표·배포·main은 변경하지 않았다.
