# P16 설계 검토: 출하 HOLD/RELEASE 및 LOT 검사결과

기준: AX-MES P15 #23 head `d6a59def5786b93201fd028794132eca23b25d30`. 본 문서는 설계 초안이다. 출하 차단 정책/권한은 현업 승인 전에 구현하지 않는다.

## 현재 실제 데이터 계약

|모델/API|확인된 데이터 관계와 기능|설계상 제한|
|---|---|---|
|Shipment / `GET /api/shipments`, `/summary`, `/by-item`|Shipment는 Item FK, `lotId String?`, 계획/출하 수량, status(`PLANNED, IN_PROGRESS, PARTIAL, COMPLETED, CANCELLED`) 보유|lotId가 문자열이며 WorkOrder/검사/NCR FK가 아니다. Controller는 조회 전용. 상태 변경 endpoint나 hold 상태 없음|
|WorkOrder / `GET /api/work-orders/lot/search?q=...`, `GET /api/work-orders/lot/trace/:lotNo`|WO는 nullable `lotNo`; trace는 Operation, 생산실적, Inspection 이력 제공|Shipment.lotId와 WO.lotNo가 실제로 같은 식별자라는 보장/고유성·정규화 계약 없음|
|Inspection / `GET/POST /api/inspections`|Inspection은 Operation FK, `INCOMING/IN_PROCESS/FINAL/OUTGOING`, inspected/pass/fail 수량, 결과를 저장. 서버에서 수량 합계와 범위를 검증|Shipment FK 없음. OUTGOING 검사 기록 자체는 Shipment 차단/출하 허용 판정이 아님|
|NCR / `GET/POST /api/ncr`, `PATCH /:id/rework-wo`, `PATCH /:id/close`|NCR은 필수 WorkOrder FK, 선택 Operation FK, disposition/status/재작업 WO/종결 정보|Shipment FK가 없고 NCR 생성/종결이 Shipment 상태를 바꾸지 않음|

### 필요한 정책 결정 (운영 승인 전제)

1. **식별 연결:** 한 shipment에 LOT가 하나인지 여러 개인지, shipment lotId와 WO lotNo의 공식 매핑 키·유효성·기존 데이터 정리 방식.
2. **차단 기준:** 출하 검사 필수 여부/검사 유형, 합격·조건부·불합격의 출하 가능 기준, 검사 수량 대 shipment 수량 관계, 검사 누락·중복·재검 허용.
3. **예외 처리:** open/rework NCR, 폐기/특채/반품 disposition, 재작업 후 재검 및 기존 불합격 이력 처리, 부분 출하와 부분 HOLD 범위.
4. **차단 지점:** 출하계획 등록, picking/packing, 출하실적 입력, 완료 처리 중 어느 API에서 차단할지. UI 버튼만 숨기지 말고 서버 트랜잭션에서 enforce해야 한다.
5. **해제 통제:** HOLD 등록 역할, RELEASE 역할, 이중 승인/자기 해제 금지 여부, 강제 override 역할·필수 사유, 긴급 해제의 만료 정책.
6. **감사/보존:** 요청자/승인자, 이유, 이전·새 상태, 관련 검사/NCR snapshot 또는 참조, 버전, 시각, 중복 요청 키와 감사 event 보존 기간.

## 구현 제안 (정책 승인 후에만)

- Shipment에 단일 boolean을 추가하는 대신 additive `ShipmentHold` 또는 hold-event 테이블과 현재 active state를 두고, shipment/lot/inspection/NCR 참조와 immutable audit event를 남긴다. 여러 LOT/부분 수량이 가능하면 shipment 전체 boolean으로 축약하지 않는다.
- 출하 실행 endpoint에서 Shipment + active hold + 검사/LOT/NCR 자격을 같은 DB 트랜잭션에서 검증한다. 클라이언트 조회 후 별도 쓰기 방식은 race를 허용하므로 차단 불가.
- HOLD/RELEASE 요청은 expected revision 및 idempotency key를 사용한다. DB row lock 또는 version compare-and-swap으로 동시 HOLD/RELEASE 및 출하완료 race 중 하나만 성공하게 하고 stale revision은 409으로 반환한다.
- 기존 shipment 데이터는 자동으로 LOT 매핑·hold 해제·검사 합격으로 추정하지 않는다. migration 사전 집계, orphan/중복 보고, additive migration, 검증된 FK/인덱스 적용, migration 전후 row-count 및 기존 필드 불변 검증 계획을 제출한다.
- 권한 최소화: 품질 사용자는 근거 생성/hold 요청, 출하 책임자는 승인된 규칙에 따른 release, 별도 override 권한은 사유+감사 필수. 최종 역할 분리는 현업 결정이 필요하다.
- 검증 계획: 합격/불합격/미검사/조건부/NCR open/재작업 후 재검, partial shipment, 잘못 연결된 LOT, viewer/품질/출하/override 역할, 중복 요청, stale revision, 동시 release와 출하완료, demo read-only, migration 보존.

## P16 구현 범위: mfgq-012 LOT 검사결과 조회

기존 API/DB 계약에서 가능한 독립 조회 화면만 구현한다. `GET /work-orders/lot/search`로 LOT/WO를 찾고 `GET /work-orders/lot/trace/:lotNo`의 WorkOrder → Operation → Inspection 관계로 검사 유형·판정·수량·검사 시각·비고를 조회한다. 이 화면은 shipment hold/release, 출하 적격 판정, 재고/전표를 변경하지 않는다.

합성 E2E 예정/CI: 실제 Shipment와 독립된 synthetic WO/Operation/OUTGOING Inspection을 DB에 기록하고, 품질 사용자 조회, unknown LOT empty 결과 및 이전 결과 stale 표시 방지, Viewer read-only 조회, demo read-only를 확인한다. 운영 데이터는 사용하지 않는다.
