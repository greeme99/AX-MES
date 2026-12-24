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

## P17 구현 수 및 신규 현장 업무 정합성

메뉴 전체 164개 기준 P13의 45 구현/119 placeholder inventory에서 P15 mfgq-010, P16 mfgq-012, P17 prod-032/prod-033/eqp-022를 실제 API-backed 화면으로 연결했다. P17 후 route inventory는 50 구현 / 114 placeholder였고, P18 prod-034/prod-041 추가 후 **52 구현 / 112 placeholder**다. 기존 route aliases는 고유 메뉴 item 수 계산에서 한 번만 센다. `menu-probe.cjs`의 required ID 목록과 demo job이 이를 보호한다.

|화면|실제 계약과 화면 책임|보이지 않거나 추정하지 않는 데이터|P17 E2E|
|---|---|---|---|
|prod-032 생산 유실 분석|기존 `GET /api/kpi/production-analysis?days=`가 Operation→WorkOrder→Item 및 ProductionResult의 최종 공정 보고 goodQty/defectQty를 단위별 집계. 불량수량이 있는 품목만 표시|중간 공정 불량누계를 최종 생산손실에 더하지 않는다. 원인/시간/금액은 이 응답에 없어 만들지 않는다.|합성 final operation 보고 8 good/2 defect → 화면 2 EA/20%; 미일치 검색 empty; Viewer read-only|
|prod-033 Line Stop 현황|MachineStatusLog의 DOWN status, startedAt, endedAt, 입력된 reason. 실제 PATCH status transition 및 DB history 사용|PLC 실시간 이벤트·정지 원인 자동 추정·생산주문 영향은 화면/API에서 조회하지 않는다.|maintenance 사용자가 실제 DOWN 상태 로그 생성, 필수 사유, 예외 transition 400|
|eqp-022 설비 유실 등록/분석|동일 설비 statusHistory의 실제 DOWN 시작/종료/이유. 가동복귀는 기존 DOWN→IDLE 상태머신을 호출|설비 API가 반환하는 최근 10개 status log만 표시. 사유 미입력은 “사유 미입력”, 종료 전 interval은 “진행 중”으로만 표시.|실제 DOWN interval 종료/IDLE 복귀 기록 및 유지, Viewer의 UI/API 변경 차단, demo mutation control 없음|

P17 E2E는 `live-p17-loss-stop-flow.cjs`로 합성 PostgreSQL과 실제 브라우저에서 실행한다. 생산유실 KPI는 보고된 최종 공정 결과만 쓴다. 설비 다운타임은 상태 로그 interval에서만 계산하며 장치 이벤트/운영 라인 stop 감지로 확대 해석하지 않는다. 기존 P16 출하-HOLD 승인 전제는 별도 미결 범위로 유지한다.

## P18 생산이력·Lead Time 지표 정의

|화면|원자료와 정의|정책/계산 한계|P18 E2E|
|---|---|---|---|
|prod-034 생산이력관리|기존 `GET /api/work-orders/lot/search` 및 `/lot/trace/:lotNo`의 WorkOrder → Operation → ProductionResult. 실제 lot/work-order 키를 선택해 결과를 추적|완료/진행 상태, LOT, 보고된 양품/불량을 기록대로 표시. rework relation은 현재 search/trace payload에 없으므로 rework 판정/원생산과 재작업 수량 통합은 하지 않음|합성 LOT의 실제 trace·ProductionResult note/수량 확인, Viewer read-only|
|prod-041 Lead Time 분석|WorkOrder `plannedStart/plannedEnd`, `actualStart/actualEnd`. 계획기간=end-start; 완료 lead time=actualEnd-actualStart; 모든 차이는 ISO timestamp의 epoch milliseconds로 계산하고 UI 시각은 브라우저 locale로 표시|actualEnd 없는 WO는 lead time 완료값이 아니라 진행 중 경과. 종료만 있고 시작 없음, 역전/동일 계획 시각은 오류/비교불가. 항목별/단위별 집계 없이 각각의 unique WO row 유지. rework 여부는 목록 API에서 확인되지 않아 별도 WO로 유지하며 합치지 않음|완료 120분 vs 계획 180분, 진행 중 WO, 동일 시각 0분모, 동일 품목 3개 WO 분리, 빈 검색|
|eqp-021 가동효율 분석 (보류)|현재 `GET /api/machines/:id/oee`는 server-local 오늘 자정부터 elapsed wall-clock를 분모로 하고 오늘 내 시작된 RUNNING 로그만 합산|생산 계획/교대 calendar 분모가 없어 계획 대비 가동효율/OEE로 표현 불가. 자정 전에 시작해 자정 후에도 지속되는 RUNNING interval도 현재 query에서 빠질 수 있어 단순 값 노출도 하지 않음. 별도 승인/계약 개선 후 재검토|미구현 유지, menu probe에서 placeholder로 구분|

P18 suite `live-p18-history-leadtime-flow.cjs`는 합성 DB와 실제 브라우저에서 생산이력 조회, 고정 timestamp 시간 차이, 미완료·0분모, 같은 품목의 복수 WO 분리, viewer 권한/읽기 전용을 검증한다. KPI의 계획시간/OEE/Line Stop 원인 또는 rework 관계를 추정하지 않는다.


## P19 설비 상태시간·최종공정 품질 범위

|화면|실제 원자료/계산|표현 한계|E2E|
|---|---|---|---|
|eqp-021 설비 관측 상태시간|`MachineStatusLog`의 `startedAt/endedAt/status`를 Asia/Seoul 업무일 자정~현재 구간과 교차 절단. 하루 경계를 넘어 열린 로그를 포함하고, 다음 상태 시작 시각에서 앞 로그를 잘라 겹친 구간을 이중 합산하지 않는다. 미관측 시간도 별도로 표시|계획/교대시간 분모가 없으므로 OEE나 계획 대비 가동률이 아니다. 호환을 위해 이전 `/machines/:id/oee` 경로는 유지하지만 응답 설명 및 화면 명칭을 관측 상태시간으로 바꾼다. 기본 업무 시간대는 `MES_BUSINESS_TIME_ZONE` 설정, 미설정 시 Asia/Seoul|P19-01 자정 전 시작 열린 RUNNING, 동일 상태 중첩 로그, 관측 합계 상한·연속시간, 실제 브라우저 화면|
|mfgq-003 최종공정 불량률|기존 `GET /api/kpi/production-analysis?days=`의 마지막 routing operation `ProductionResult` 양품/불량 실적. 같은 단위 내 집계만 가능|이 데이터는 생산보고이며 `Inspection` 누계가 아니다. 작업지시별 마지막 공정만 조회하므로 전체 공정 불량률로 일반화하지 않는다. 품목 단위별 그룹을 분리하고 분모 0은 계산하지 않는다|P19-02 동일 최종공정 partial report 합산, EA/KG 그룹 분리, 실제 브라우저 확인; P19-03 viewer read-only|

P19 후 메뉴 inventory는 164개 중 54개 구현 / 110개 placeholder다. 추가 구현은 eqp-021 관측 상태시간 및 mfgq-003 최종공정 불량률 두 화면이다. CI suite `live-p19-runtime-quality-flow.cjs`는 격리 PostgreSQL·Nest API·Chromium에서 합성 데이터만 사용한다. 설비 상태는 읽기 전용이며 viewer 직접 상태 변경은 403을 기대한다. `mfgq-014` 출하중지 정책과 운영 전표/재고 반영에는 영향을 주지 않는다.


## P20 반제품 재고·MRM 기준정보

### 계약 및 선택

|화면|채택 계약|표시/권한 경계|
|---|---|---|
|log-090 반제품 재고 통합 관리|기존 `GET /api/inventory/stocks` 응답의 `InventoryStock.itemType/locationCode/lotNo/qtyOnHand/qtyAllocated/unitCode`|`SEMI_PRODUCT`만 포함. 동일 itemId와 unitCode 안에서 위치/LOT 행을 합쳐 현재고·할당·가용을 표시한다. 서로 다른 품목 또는 단위는 절대 합산하지 않는다. 조회 전용이며 원장 변경을 수행하지 않는다. 데모에서는 로컬 예시 행을 사용한다.|
|mrm-031 공정정보|기존 `GET /api/routings`와 routing detail의 Routing/Step|Routing·공정 코드·순서·작업장 관계를 조회한다. 별도 공정 사전의 계약은 추가하지 않았다.|
|mrm-032 BOM 정보|기존 `GET /api/boms`, detail의 Bom/BomLine/Item FK|활성 BOM 버전, 자재 구성, 수량, 스크랩율을 조회한다. 실제 저장 데이터만 표시한다. 설계 변경 업무정책을 새로 정의하지 않는다.|
|mrm-033 작업표준시간|RoutingStep `standardTimeMin/setupTimeMin` 및 기존 `GET /api/kpi/tact-time`|라우팅별 설정 표준시간과 실측 데이터 존재 여부를 보여준다. 실적이 없으면 `no_data`로 유지하고 추정 cycle time을 만들지 않는다. |

P20 후 menu inventory는 164개 중 **58 구현 / 106 placeholder**다. 신규 합성 suite `live-p20-inventory-mrm-flow.cjs`는 PostgreSQL 16, 실제 MES API, Chromium을 사용한다. 수량 및 단위 분리, 여러 위치/LOT 행 통합, BOM line 관계, routing 순서/표준시간, 빈 검색, viewer 조회 전용을 확인한다. demo menu probe는 이 네 화면에서 POST/PATCH/DELETE 요청과 명시적 쓰기 동작이 없는지 확인한다.

### 보류 메뉴와 계약 공백

- `log-073 이동지시 준수율`: `LogisticsMove`에 `moveDate/completedTime/status`는 있으나 계획 완료시각/요청 due time, 허용 지연 범위의 정의가 없다. 이동 날짜와 완료시각만으로 준수율을 계산하면 임의 KPI가 되어 미구현 유지한다.
- `log-046 생산 대비 출하실적 조회`: 생산은 최종 공정 `ProductionResult.reportedAt`와 `WorkOrder`를, 출하는 `Shipment.shipDate/plannedQty/shippedQty`를 사용한다. 항목 단위 비교는 가능하지만 두 기록의 동일 오더/LOT 대사키가 보장되지 않아 “생산 대비” 일치율로 묶지 않았다. 별도 관계 키·기간 규칙·부분출하 의미 정의 후 진행한다.
- `mrm-031/032/033`는 각 Routing, Bom/BomLine, RoutingStep 데이터가 확인되어 별도 마스터 테이블이나 새 서버 계약 없이 기존 API 화면으로 연결했다.

합성 테스트는 실제 재고수량/이동·출하를 생성하거나 변경하지 않고 `InventoryStock` 조회 fixture만 사용한다. 운영 ERP/DB·재고원장·전표·main·배포는 변경하지 않는다.

## P21 자재분류·이동요청 조회

|화면|실제 계약 및 범위|제외/제약|합성 E2E|
|---|---|---|---|
|mrm-021 자재분류정보|`Item.itemType/unit/revision/isActive`와 기존 `GET /api/items` 검색·분류 필터. 활성 품목의 코드·이름·유형·단위·리비전 조회|분류 생성/변경/업체 매핑은 기존 화면/계약에 없으므로 제공하지 않는다. 서로 다른 단위는 집계하지 않는다.|RAW_MATERIAL만 반환, EA/KG 구분, 반제품 제외, 검색 empty, viewer 조회-only|
|log-001 이동지시 계획|기존 `LogisticsMove` 및 `GET /api/shipments/moves`의 저장된 PENDING 이동요청 조회. 수량과 uom을 원문 단위대로 표시|이 화면은 계획 생성/확정이나 예약이 아니다. 별도 계획 레코드, 계획 시각/납기, write API가 없으므로 기존 대기 요청만 조회하며 재고/전표를 변경하지 않는다.|합성 PENDING 이동 1건의 코드·LOT·1.75 KG, API/UI 중복 1건, manager/viewer 조회, viewer write 403|

`scm-fc-002 모델별 수요예측`과 `scm-fc-003 예측정확도 관리`는 실제 모델 실행/버전 및 시점별 forecast snapshot과 actual-order 대사 키 계약이 확인되지 않았다. 기존 `DemandForecastScreen`의 임의 데이터/MAPE를 운영 예측처럼 재사용하지 않는다. 모델별 예측과 MAPE는 해당 계약이 생길 때까지 placeholder다. `log-001`도 독립 계획 API가 제공되기 전에는 조회 전용 기존 요청 범위만 구현 상태로 센다.

P21 후 menu inventory는 164개 중 **60 구현 / 104 placeholder**다. `live-p21-material-move-plan-flow.cjs`는 합성 PostgreSQL·실제 Item/LogisticsMove API·Chromium에서 분류/단위/빈 검색·pending 이동요청 수량/단위·role-based 조회를 검증한다. Demo menu probe는 두 신규 화면에 POST/PATCH/DELETE 요청과 쓰기 action이 없는지 확인한다.

P22 후 menu inventory는 164개 중 **61 구현 / 103 placeholder**다. 신규 `mfgq-013 재작업 의뢰`는 기존 NCR/Rework WorkOrder 계약에 연결한다. `live-p22-ncr-rework-flow.cjs`는 합성 PostgreSQL·실제 MES API·Chromium에서 인증 사용자 보고자 강제, 종결/자기연계/품목불일치/비-REWORK 차단, 단일 WO 중복·동시 경쟁, 권한 및 실제 브라우저 의뢰 연결을 검증한다. 데모 화면은 쓰기 요청 없이 생성 동작이 비활성인지 확인한다. `qa-060 나의 이슈`는 NCR에 담당자 계약이 없어, `qa-061 개선현황`은 시정조치 owner/due-date/closure 계약이 없어 placeholder 유지한다. `mfgq-014 출하 HOLD/해제`는 승인된 정책·출하 차단 지점 계약이 없으므로 별도 보류하며 P22 변경은 이에 영향이 없다.

P23 후 menu inventory는 164개 중 **64 구현 / 100 placeholder**다. `eqp-050 설비 기준정보`와 `mrm-010 장비`는 동일 Machine/WorkCenter 기준정보 계약 화면을 공유한다. `prod-031 장치/성능 관리`는 저장된 `/api/machines/events` 이벤트만 조회하고, 성능/OEE 값이나 PLC 실연동을 만들지 않는다. `live-p23-equipment-flow.cjs`는 합성 PostgreSQL·실제 API·Chromium에서 중복 코드(경합 포함), 누락/비활성 작업장 및 비활성 설비 재활성화 차단, 가동 설비 비활성화 차단, 동시 상태전이 잠금, viewer 권한, UI 생성/수정/비활성화 및 실제 이벤트 조회를 확인한다. Demo에서는 세 화면 모두 mutation이 없고 기준정보 쓰기 동작이 감춰진다.

## P24 품질 모니터링 및 100개 placeholder 분류

P24는 P23의 100개 placeholder ID를 모두 단위별로 분류했다. 상세 ID와 선행 조건은 [P24_100개_placeholder_분류.md](P24_100개_placeholder_분류.md)에 있다. qa-002는 IN_PROCESS 검사 일별, qa-003은 IN_PROCESS 작업장별, mfgq-031은 OUTGOING 검사 WO별 집계다. 세 화면은 실제 Inspection/Operation/WorkOrder/Item/WorkCenter만 사용하며 mfgq-031은 출하검사 기록 조회로서 출하 승인/출고를 의미하지 않는다. 수량은 품목 단위별 그룹 안에서만 합산되고, 행 수는 중복 제거되지 않은 검사 레코드 수다. rate 분모가 0이면 null, 빈 조회는 0건/빈 그룹이다. P24 합성 E2E는 기간 경계·유형·작업장/WO 집계·단위 분리·빈 데이터·권한·브라우저 화면을 검증한다. 실제 운영 데이터는 사용하지 않는다.


## P25 잔여 A 후보 coverage

P25는 A 분류의 남은 5개 메뉴를 마무리했다. qa-020은 품목코드/품목명 검색으로 실제 WO/LOT 다중 결과를 조회하고 기존 trace API에서 선택 LOT의 계보를 연다(최신 20건 범위만 표시). qa-031은 INCOMING 검사 레코드만 표시하며 구매입고/실물 영수증과 대사하지 않는다. mrm-004는 Operator.skills 문자열만 활성 작업자별로 보여주며 qualification/certification 판단을 하지 않는다. mfgq-030은 qa-002의 alias, mrm-013은 기존 PM/BM screen alias로 별도 신규기능 수에 더하지 않는다. live-p25-quality-contracts-flow.cjs는 모델 검색 다중 LOT/빈 결과, incoming type, saved skills 및 권한, 세 브라우저 뷰, alias와 demo read-only를 합성 DB/API/Chromium에서 확인한다. 후속 B47 내부 schema/master 후보와 승인 선행 항목, C45 external integration 전제는 P24_100개_placeholder_분류.md의 P25 계획에 기록했다.
