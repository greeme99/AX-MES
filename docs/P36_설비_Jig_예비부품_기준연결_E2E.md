# P36 설비·Jig·예비부품 기준 연결 E2E

## 계약 범위
- 신규 additive `EquipmentItemReference`는 실제 `Machine`, `Item`, 선택적 동일 설비 `MaintenanceRequest`를 연결한다. 작업장/사업장 context는 Machine의 실제 WorkCenter 관계에서 표시한다.
- 유형은 `JIG`와 `SPARE_PART`; 한 설비·품목·유형 조합에는 한 기준 연결만 허용한다. 사용자는 기존 연결을 개정 이력과 함께 비활성화하거나 재활성화한다.
- 활성 기준 연결은 활성 설비, 그 설비의 활성 WorkCenter, 활성 Item만 참조할 수 있다. 선택한 정비 요청은 동일 설비에 속해야 한다.
- 정비 요청 연결은 참고 관계다. 기존 `partsUsed`, PM 상태/작업 기록, ERP 품목마스터, InventoryStock 및 수불/사용실적을 쓰거나 산출하지 않는다.
- `EquipmentItemReferenceHistory`는 생성/수정 revision, 인증 actor와 before/after snapshot을 append-only로 보존한다. 동시 수정은 revision 조건으로 한 요청만 성공한다.

## E2E 검증
- `api/test/mes-p36-equipment-items.test.cjs`: 합성 PostgreSQL/Nest에서 정상 연결, 중복 409, 미등록·비활성·타 설비 PM 참조 거부, 무권한/무인증, optimistic concurrency, history revisions, legacy Item/PM 및 InventoryStock 보존 확인.
- `mes-portal/e2e/live-p36-equipment-items-flow.cjs`: Chromium에서 mrm-011 Jig 및 mrm-012 예비부품 연결, 동일 item의 서로 다른 유형, WorkCenter/PM 참조, history 조회, 비활성화/재활성화, viewer read-only와 partsUsed/재고 불변 확인.
- Demo menu probe는 신규 경로에서 실제 API 호출이나 mutation action이 노출되지 않는지 확인한다.

## 메뉴 상태와 보류
P35 뒤 85/164 구현·79/164 placeholder에서 P36은 mrm-011/012 두 경로를 실제로 연결해 87/164 구현·77/164 placeholder다. 중복 별칭은 별도 기능으로 계산하지 않는다. eqp-001/eqp-010/eqp-012의 별도 업무 의미가 기존 데이터 계약과 다르면 추가 연결하지 않고 후속 분류한다. 예비부품 재고와 사용실적은 전용 수불/사용 원장이 없어 제공하지 않는다.

운영 ERP/DB·재고·전표, main 병합, 운영 배포는 변경하지 않는다.
