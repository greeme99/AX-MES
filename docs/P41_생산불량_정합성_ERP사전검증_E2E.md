# P41 생산 불량 입력과 ERP 전송 전 정합성 E2E

## 확인한 계약과 범위

`ProductionResult`는 특정 `Operation`에 귀속된 양품·불량 보고 원문이고, `Operation.actualQty/defectQty`는 같은 보고의 누적 카운터다. 각 Operation에는 `plannedQty`가 있다. 이전 입력 경로는 각 요청 수량의 양수/정수 여부와 진행 중 상태는 검사했지만, 누적 양품+불량이 `plannedQty`를 넘는지 검사하지 않았다. 따라서 계획 100에 양품 60·불량 40을 보고한 뒤 다시 1개를 보고하는 요청이 서비스 경계에서 차단되지 않았다.

MES는 두 불변조건을 추가했다.

1. 새 보고를 저장하기 전 같은 트랜잭션에서 `Operation.actualQty + Operation.defectQty + 새 보고 수량 <= Operation.plannedQty`를 보장한다. Serializable 재시도 뒤에도 최신 카운터로 다시 검사하므로 동시 보고로 초과할 수 없다.
2. ERP 연계 WO 완료 이벤트를 적재하기 전에 최종 Operation의 `ProductionResult` 합계와 `Operation` 누적 카운터가 각각 일치하고, 양품+불량 합계가 WO 계획수량 이내인지 확인한다. 불일치하면 완료 트랜잭션을 거부하며 ERP 이벤트를 적재하지 않는다.

`Inspection.failQty`와 `ProductionResult.defectQty`는 서로 다른 레코드이며, 스키마에 공통 검사/생산 대사키가 없다. 본 변경은 두 수량을 합산하거나 NCR을 자동 생성하지 않는다. 요청 재시도와 정상적인 여러 부분 보고도 구분할 저장 키가 없으므로 임의 idempotency 정책을 추가하지 않았다. `mfgq-023`은 별도 화면/승인 기능으로 만들지 않고 이번 검증 가능한 서버 불변조건에만 반영했다.

## 합성 검증

기존 `api/test/mes-workflow.test.cjs` 통합 suite에 추가했다.

- 계획 수량 100에서 누적 양품 60+불량 40은 승인되고 추가 1개는 거부되며 DB 원장/카운터가 그대로 유지됨
- 계획 100에 동시에 60개 보고 두 건을 제출하면 한 건만 성공하고 한 건은 거부되며 ProductionResult 한 행과 누적량 60만 남음
- 최종 생산실적 원문과 Operation 누적 카운터를 합성 DB에서 어긋나게 한 뒤 ERP 연계 WO 완료를 요청하면 요청이 거부되고 WO가 미완료로 남으며 완료 이벤트가 0건임
- 기존 정상 흐름은 같은 ProductionResult와 Operation counters를 사용하므로 계속 통과해야 함

검증은 격리 합성 PostgreSQL/HTTP만 사용한다. ERP 실운영 endpoint, 운영 DB, 재고와 전표는 변경하지 않는다. 품질검사 수량·판정과 생산불량의 공식 대사, defect code 매핑 및 재작업 귀속은 공통키와 현업 정책이 확인될 때까지 보류한다.
