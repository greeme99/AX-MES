# Wave 3 C3 PLM→MES Design-to-Release E2E 증적

## 실행 정보

- 실행일시. 2026-07-21 KST
- 실행 명령. `bash wave3-e2e-plm-mes.sh`
- 결과. **PASS 27 · FAIL 0 · SKIP 0**
- 상관 식별자. 품목 `ITEM-C3-1784728984`, 작업지시 `cmrw5k27z007mh1l1tezjhz7j`(IN_PROGRESS)·`cmrw5k2hi007vh1l1g3nbe73f`(PLANNED), Event `b68d488f-f6d2-4156-abd5-c9226d37fd3b`, 릴레이 품목 `ITEM-C3R-1784728984`

## 관통 경로 (전 구간)

**PLM Revision 릴리즈 → PLM Outbox → 릴레이 발행 → MES 수신 → 품목 개정 → 진행 중 작업지시 통지**

### 1~7단계. MES 수신 구간 (계약 원문 직접 전달)

- Revision Event 수신 후 `APPLIED`, 영향 작업지시 2건
- `Item.revision` A→B, `drawingNo` 갱신
- Alert 2건. **IN_PROGRESS=CRITICAL, PLANNED=WARNING** 심각도 분기
- 동일 Event 재전송 `DUPLICATE`, Alert 중복 없음
- 미매핑 `UNMAPPED`, 미구독 type `IGNORED`

### 8단계. PLM 릴레이 발행 구간 (실런타임)

- PLM Outbox에 `revision.released` CloudEvent 봉투 적재
- **PLM 릴레이 → MES 품목 개정 자동 반영 (A → C)**
- 도면번호 자동 반영
- MES Inbox 기록 (릴레이 발행 Event id 확인)
- PLM Outbox `publishedAt` 갱신 (전달 완료 표시)

## W3-2 릴레이 검증 방식

PLM은 직무분리(SoD)를 강제한다. 작성자·제출자·리뷰어·승인자가 모두 달라야 릴리즈된다(`assertRevisionReleasable`, `product-revision.policy.ts`). 이는 품질경영의 정당한 통제다.

dual 인증 모드는 claims를 설정하지 않아 actor가 항상 `dual-mode`로 고정되므로, UI 워크플로(create→submit→review→release)로는 SoD를 만족시킬 수 없다. **우회하지 않고**, 릴레이 경로 자체를 PLM Outbox 직접 주입으로 실증했다. release 서비스가 성공하면 동일한 Outbox 행을 만들므로 릴레이 이후 경로는 완전히 동일하다.

## 완전 SoD 워크플로 검증 (후속)

작성자·제출자·리뷰어·승인자 4개 서로 다른 주체의 JWT가 필요하다. Keycloak realm에 4개 역할 계정을 만들고 `AUTH_MODE=oidc`로 재검증하는 것을 후속 과제로 남긴다. W3-4로 추적한다.

## 부수 확인

- 개발 환경 Postgres 이중화가 §4-1 구조 조치로 해소된 뒤 첫 완전 관통이다. 정본 마커 검사가 0단계에서 PASS했다.
- PLM은 모든 쓰기에 Idempotency-Key를 요구한다(ADR-004). 스크립트가 PLM 쓰기에 헤더를 붙인다.
