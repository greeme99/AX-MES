# P54 출하 HOLD 기본안 및 검증 범위

## 승인된 기본안

- 품질 담당자는 기존 출하 계획, 작업지시, 출하검사를 정확한 품목·LOT 키로 연결해 사유가 포함된 HOLD 기록을 등록합니다.
- 관리자 또는 별도 품질관리 책임자가 등록자와 다른 사용자일 때만 해제할 수 있습니다. 등록·해제 사유, actor, 시각을 이력으로 보존합니다.
- 출하 품목 ID와 작업지시 품목 ID, 출하 LOT와 작업지시 LOT가 각각 정확히 일치해야 합니다. 연결 검사는 동일 작업지시의 OUTGOING 검사여야 합니다.
- 완료·취소 출하에는 새 HOLD를 등록하지 않습니다. 동일 연결 키의 활성 HOLD 중복 및 동시 해제를 거부합니다.
- 검사 FAIL이나 NCR만으로 자동 HOLD를 만들지 않습니다. 검사/NCR 판정은 기존 담당 업무와 분리합니다.

## 구현 범위와 제한

P53에서 확인한 Shipment 모델에는 상태 전이 API가 없고, 출하 LOT는 nullable 문자열입니다. Inspection은 Operation을 통해 WorkOrder에만 연결됩니다. 이 변경은 Shipment/WO/OUTGOING Inspection 사이를 확인한 내부 HOLD 관리 원장을 추가하며 Shipment status, shippedQty, 재고, ERP, 회계 데이터를 수정하지 않습니다.

현재 AX-MES 출하 전송/완료 command가 확인되지 않아 이 HOLD 대장은 물리 출하나 외부 출하 전송을 차단한다고 보장하지 않습니다. 운영 차단은 별도 API/프로세스 연결과 책임자 승인이 필요합니다. 잘못된 품목/LOT, 누락 LOT, 다른 WO 검사, 부적격 shipment status는 fail closed. HOLD 이유·해제 이유는 5자 이상입니다.

## 합성 검증

mes-p54-shipment-hold.test.cjs는 loopback 전용 PostgreSQL에서 인증, role scope, key mismatch, unique active key race, non-self release, concurrent/double release, released history 유지 및 Shipment status/quantity 불변을 확인합니다. migration script는 P53 base schema의 합성 기존 행을 만든 다음 additive migration 적용 전후를 비교합니다. Portal flow는 별도 Chromium workflow에서 normal, denied/release, demo read-only 경로를 확인합니다.

어떠한 실운영 DB, 출하, 재고, ERP, 전표, 배포도 변경하지 않았습니다.