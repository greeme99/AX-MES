# P43 누적 생산실적 및 ERP 수신 E2E

## 검증 범위

- 기준 코드: P37 MES `f7fd1c8ddb8d28d7abf222baf4c2cf702af7865b`, P42 제출키 변경을 포함한 이 브랜치 후보, ERP main `8c9bf264d489cb77573c30c814ddce04fa6e670f`.
- 마이그레이션 보존 검사: 새 PostgreSQL DB의 별도 `p43_upgrade` schema에 P37 schema를 만들고 합성 WorkCenter, User, Document, Item, WorkOrder, Operation, 구형 ProductionResult 행을 넣은 다음 P39 Line Audit migration, P42 제출키 migration 순으로 적용합니다. 보존된 행, 신규 P39 테이블, 기존 결과의 null 제출키, 제출키 유일성을 확인합니다.
- HTTP 검사: 같은 테스트 전용 PostgreSQL 서비스 안에서 ERP main FastAPI와 MES Nest를 loopback으로만 연결합니다. ERP fixture는 `P11-RACE`와 `ERP-P7-ITEM` 합성 값을 씁니다. HTTP E2E는 빈 별도 `p43_runtime` schema에서 실행해 보존 fixture의 사용자 계정과 테스트 인증 설정이 충돌하지 않게 합니다.
- P42 제출 계약: 동일 키/동일 payload 재시도는 기존 결과를 반환, 동일 키/변경 payload는 409, 다른 키는 별도 부분실적으로 기록합니다. WO 완료 뒤 재시도도 기존 결과를 반환하고 중복 outbox를 만들지 않는지 확인합니다.
- 완료/ERP 계약: 최종 Operation 집계와 WO 완료 이벤트 수량·공정 증거를 비교합니다. 실재고 트랜잭션은 변경하지 않습니다. ERP durable inbox에 완료 이벤트 1회 접수, 동일 이벤트 ID 재송신 뒤에도 1건 유지되는지 확인합니다. 합성 counter와 ProductionResult가 어긋난 WO는 완료 이벤트를 내보내지 않는지 검사합니다.

## 안전 범위

모든 URL은 loopback의 새 `mes_e2e`/`erp_e2e` 데이터베이스로 제한되고 별도 test-only API key를 씁니다. 운영 ERP/DB, 운영 MES, 실제 재고·전표, main 병합 및 배포를 사용하지 않습니다. ERP #6/#7 draft 조합은 이 P43 검증에 포함하지 않습니다.

## CI 결과

PR #51 head `7913bd5f2753dfc1af343afd7848a401db01bd7e` 기준 API run [51764801188](https://github.com/greeme99/AX-MES/actions/runs/51764801188)와 Portal run [51764801139](https://github.com/greeme99/AX-MES/actions/runs/51764801139)가 모두 성공했습니다. P43 누적 migration 및 cross-app HTTP job은 성공했고, keyed production report 시나리오는 1/1 통과했습니다. Portal E2E 전체 30개 job도 모두 성공했습니다.
