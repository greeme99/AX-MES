# P41 생산 불량 입력과 ERP 전송 전 정합성 E2E

## 확인한 계약과 범위

`ProductionResult`는 특정 `Operation`에 귀속된 양품·불량 보고 원문이고, `Operation.actualQty/defectQty`는 같은 보고의 누적 카운터다. 각 Operation에는 `plannedQty`가 있다. P41은 최종 공정 원장 합계와 누적 카운터의 일치를 ERP 완료 이벤트 전에 검증한다.

ERP 연계 WO 완료 이벤트를 적재하기 전에 최종 Operation의 `ProductionResult` 합계와 `Operation` 누적 카운터가 각각 일치하는지 확인한다. 불일치하면 완료 트랜잭션을 거부하며 ERP 이벤트를 적재하지 않는다.

`Inspection.failQty`와 `ProductionResult.defectQty`는 서로 다른 레코드이며, 스키마에 공통 검사/생산 대사키가 없다. 본 변경은 두 수량을 합산하거나 NCR을 자동 생성하지 않는다. P42에서 생산실적 제출 재시도를 위한 별도 키를 추가했지만, 검사와 생산 사이의 대사키를 의미하지 않는다. `mfgq-023`은 별도 화면/승인 기능으로 만들지 않았다.

## 후속 검토 (P42)

초기 P41 구현에는 작업계획량을 생산 실적의 hard cap으로 쓰는 검사가 있었으나, 기존 P8 계약 문서에서는 실제 양품량이 계획량보다 많을 수 있고 달성률도 100% 초과가 가능하다고 명시한다. 계획 변경·초과 생산·재작업 정책은 별도 승인된 규칙으로 확인되지 않아 P42에서 해당 hard cap을 제거한다. ERP 완료 이벤트는 계획량과 무관하게 원장 합계가 Operation 카운터와 일치하는지 계속 확인한다.

## 합성 검증

기존 `api/test/mes-workflow.test.cjs` 통합 suite에 추가했다.

- 계획 수량을 넘는 실제 생산량도 입력/전달할 수 있고, ERP 이벤트는 ProductionResult 원장 수량과 동일함
- 최종 생산실적 원문과 Operation 누적 카운터를 합성 DB에서 어긋나게 한 뒤 ERP 연계 WO 완료를 요청하면 요청이 거부되고 WO가 미완료로 남으며 완료 이벤트가 0건임
- 기존 정상 흐름은 같은 ProductionResult와 Operation counters를 사용하므로 계속 통과해야 함

검증은 격리 합성 PostgreSQL/HTTP만 사용한다. ERP 실운영 endpoint, 운영 DB, 재고와 전표는 변경하지 않는다. 품질검사 수량·판정과 생산불량의 공식 대사, defect code 매핑 및 재작업 귀속은 공통키와 현업 정책이 확인될 때까지 보류한다.
