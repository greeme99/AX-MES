# P15 현장업무 E2E 커버리지 및 출하검사

기준 head: P14 #22 `8875440264c47f543fbdd61436b589d84837862a`  
테스트 범위: CI 격리 PostgreSQL 16, synthetic MES users/WO/routing only. 운영 DB, ERP, 재고/회계 전표, 배포를 사용하지 않는다.

## 구현 화면 업무 커버리지 매트릭스

45개 구현 화면 inventory를 업무 화면군으로 묶었다. “직접 E2E”는 실제 브라우저·API·합성 DB에서 관련 업무 경로가 검증된 근거를 뜻한다. 메뉴 렌더만 확인된 것은 업무 완료로 세지 않는다.

|업무 흐름 / 화면군|화면 ID 범위|기존 실제 근거|P15 상태 / 남은 갭|
|---|---|---|---|
|작업지시·공정실적·생산|mes-wo-001, mes-op-001, mes-db-001, prod-010/011/020/021/030|live-operation-flow, live-orders-flow, live-planning-flow; P9/P11 cross-app 계약 테스트|작업지시/실적 및 계획 경로 검증. 생산 KPI 집계는 역할별 운영 기준 대조 남음|
|설비·PM|mes-mc-001, eqp-002/004/011/020|live-p14-ops-flow (PM 상태전이, 설비 조회)|합성 상태전이·권한 검증. 실운영 알림 및 정비 마감 정책 미검증|
|품질·NCR·LOT|mfgq-001/002, mfgq-ncr-001, mes-ncr-001, trace-001/mes-trace-001/eqp-040|live-quality-flow (검사수량, 불합격, NCR, trace), P13 라우팅 계약|기존 공정검사·NCR 검증. P15 mfgq-010 출하검사 추가; 실 출하 HOLD 계약은 없음|
|자재·재고|mes-mat-001, mrm-mat-001, mrm-020, log-060|live-material-flow 및 live-logistics-flow|합성 자재 투입/재고 조회 경로 검증. 실 재고 반영은 별도 업무 승인 필요|
|물류·출하 조회|log-010/011/012/030/031/040/041/045/062|live-logistics-flow, live-operation-flow|이동/출하 조회·LOT 기록 경로 검증. 출하중지/해제의 영속 상태/명령 API 없음|
|제조설계·기준정보|mes-item-001, mes-wc-001, mes-op-wc-001, design-001/002/003/004|live-design-flow (P13 보완 포함)|품목/BOM/routing/작업장 경로 검증; 변경 승인·현장 기준정보 대사는 남음|
|문서·권한|sys-user-001, sys-role-001, sys-doc-001, mes-doc-001|live-bootstrap-role-flow, live-p14-ops-flow|합성 사용자 역할/문서 상태 전이 검증. 실 문서 보존·승인 정책 미검증|
|AI 품질·알람|ai-quality-001, mes-alarm-001|live-p14-ops-flow (provider fallback, 알람 조회)|합성 fallback/권한/오류 경로 검증. 모델 정확도와 현장 판정 효력은 미검증|
|수주·수요|scm-ord-001/002, scm-fc-001|live-orders-flow, live-planning-flow|합성 수주/주차 수요 조회·분석 검증. ERP 실데이터 동기화는 미검증|

P13/P14의 각 기존 suite 근거는 같은 checkout에서 API와 브라우저가 실제 합성 DB를 사용했다. 구체 실행 수와 commit은 P13/P14 PR 및 workflow artifact를 기준으로 하며, 이 표는 화면별 모든 권한 조합/장애 조합의 완전 검증을 주장하지 않는다.

## 119개 placeholder 우선순위

|우선순위|먼저 검토할 업무군|선행 데이터 계약|권한/차단 기준|현재 상태|
|---|---|---|---|---|
|P0|품질 판정 → 출하 적격성/중지·해제|Shipment ↔ LOT ↔ 검사 결과/NCR의 명시 관계와 hold 사유·해제 감사이력 필요|품질 담당 판정, 별도 출하 관리자 해제, 자기 승인 금지|mfgq-014에는 대응 필드·endpoint가 없어 구현 보류. mfgq-010은 현 계약으로 구현|
|P1|출하 검사 및 LOT 대사|Operation/WO, OUTGOING 검사 수량·결과, LOT 완결성|quality:* 작성, viewer 읽기 전용, demo read-only|P15 구현 및 격리 E2E 추가|
|P1|생산→품질 예외 및 재작업|NCR-WorkOrder/Operation, disposition, rework WO 및 종료 이력|ncr:* 작성, 읽기 사용자 변경 금지|기존 NCR E2E 근거 있음; 출하 hold와 동일 개념으로 취급하지 않음|
|P2|설비 다운타임에서 생산계획 영향 분석|Machine/Maintenance/Operation의 시간 구간 연결|설비 담당 입력, 계획 담당 조정|기존 화면/API 계약을 확인한 뒤 착수|
|P2|문서 개정 승인 및 현장 열람 추적|문서 revision, 승인자/시각, 배포 대상|작성·검토·승인 분리, demo read-only|현재 문서 상태 E2E 일부; 배포/회수 추적 확인 필요|
|P3|AI 품질 추천의 근거/사람 판정|예측 입력 시점, 모델 버전, 검사 결과/NCR outcome|AI는 권고만, 최종 판정은 품질 사용자|fallback 경로 검증됨; 모델 효력은 미검증|
|P3|KPI/대시보드 정의 일치|WO/Operation/Inspection/Shipment 기준과 업무일|조회 전용 및 역할별 row scope|현재 집계 화면 검증 일부; 공식 지표 정의 대조 필요|

## P15 선택 및 검증 계약

`mfgq-014 출하 중지/해제`는 이름만으로 연결하지 않았다. 현재 `Shipment` schema에는 `PLANNED/IN_PROGRESS/PARTIAL/COMPLETED/CANCELLED` 상태만 있고 hold 필드가 없다. shipment controller/service는 조회 전용이며 shipment와 NCR/inspection을 묶는 API도 확인되지 않았다. NCR은 WO/공정 단위 부적합이며 출하 shipment와 연결되지 않는다. 임의로 이를 출하 hold로 취급하면 출하 차단이 보장되지 않으므로 mfgq-014는 보류한다.

`mfgq-010 출하검사 실시`는 기존 `POST/GET /api/inspections` 계약으로 실행 가능하다. Operation FK, `OUTGOING` 타입, 검사/합격/불합격 수량, 결과 및 `quality:*` 권한이 저장된다. 이 화면은 Shipment 상태/출하 허용을 바꾸지 않는다. 따라서 출하검사 기록을 실제 hold/unhold 처리로 보고하지 않는다.

P15 브라우저 시나리오:
1. 품질 사용자 로그인 → 특정 합성 WO/Operation 선택 → 출하검사 유형 고정 확인 → 10 검사/8 합격/2 불합격 저장 → PostgreSQL 행 및 UI 행에서 OUTGOING/수량 확인.
2. 합격 5 > 검사 4 입력은 요청 전 UI에서 차단되고 DB 행이 늘지 않는지 확인.
3. Viewer는 쓰기 버튼 비활성, API 직접 쓰기 403인지 확인.
4. demo 전용 job은 NEXT_PUBLIC_DEMO_MODE=true에서 별도 CI 흐름으로 기존 read-only 검증을 유지한다. P15 real-API job은 false 합성 모드로 분리한다.

검증 범위는 synthetic only다. 운영 검사기준/LOT 완결 조건/출하 release 책임자는 본 PR로 결정하지 않는다.
