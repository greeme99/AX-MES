# P24 placeholder 100개 메뉴 분류

P23 #31 head `88bde4133c9c5c43a89a54fb1828b9c46f3efb90`에서 placeholder였던 고유 메뉴 ID 100개를 모두 분류했다. **A**는 현재 AX-MES API/DB 계약으로 구현 가능, **B**는 내부 스키마 또는 업무 규칙 추가 설계 필요, **C**는 외부 연계 또는 현업/공장 정책 합의 필요다. 분류는 운영 데이터 접근이나 업무정책 승인으로 간주하지 않는다.

## A — 현 계약으로 구현 가능 (8)

| ID | 메뉴 | 현 계약 / 범위 |
|---|---|---|
| `mfgq-030` | 공정품질 운영정보 | Inspection/Operation 조회 가능. qa-002와 중복되어 별도 화면은 보류 |
| `mfgq-031` | 출하품질 운영정보 | OUTGOING Inspection/WO/Item. P24에서 검사기록 집계 구현, 출하 승인 아님 |
| `qa-002` | 공정품질 현황 모니터링 | IN_PROCESS 검사 업무일 집계 구현 |
| `qa-003` | 공정품질 비교 모니터링 | IN_PROCESS 검사 작업장 비교 구현 |
| `qa-020` | 모델별 생산 계통도 | P25에서 품목코드/품목명으로 해당 품목의 최근 최대 20개 LOT/WO를 찾아 선택 추적. BOM 계보/ERP model mapping은 아님 |
| `qa-031` | 도착검사 결과 | P25에서 INCOMING 검사 행을 WO/품목별 조회. 실물 입고/구매전표 연결은 데이터 계약 없음 |
| `mrm-004` | 다능공관리 | P25에서 저장된 Operator.skills 문자열만 읽기 조회. 자격·숙련 인증 또는 만료 판단 불가 |
| `mrm-013` | 설비관리 | P25에서 기존 PM/BM MaintenanceScreen의 동일 기능 별칭. 별도 기능/검증 수에 중복 산입 안 함 |

## B — 내부 계약/업무정의 선행 (47)

| ID | 메뉴 | 선행 조건 |
|---|---|---|
| `prod-001` | Resource Plan Simulator | 자원 가용시간·제약·시뮬레이션 원천 |
| `prod-002` | Resource Plan Master | 자원 master 범위·승인·유효기간 |
| `prod-003` | Plan Control | 통제 상태전이·권한·변경이력 |
| `prod-004` | Problem List | 예외 코드·귀책·조치 workflow |
| `prod-040` | LOB 분석 | LOB 분모·품목 mapping/집계 정책 |
| `prod-042` | 생산성 저조인지 분석 | 임계값 및 작업시간 귀속 |
| `prod-050` | 카테고리 기준정보 | 코드·유효기간·참조 무결성 |
| `prod-051` | 생산 제약 관리 | 제약유형·정량 정의·승인 workflow |
| `prod-052` | 생산 공통 코드 관리 | 코드 lifecycle/사용처 정책 |
| `mfgq-004` | LCM 총불량률 | 분모·cohort·기간 정의 |
| `mfgq-005` | 통계적 공정관리 | 측정값/subgroup/관리한계 계약 |
| `mfgq-011` | Lot 구성/판정 | LOT 구성·판정 기준 schema |
| `mfgq-014` | 출하 중지/해제 관리 | HOLD 정책 승인 및 Shipment-LOT-NCR 계약 |
| `mfgq-020` | 라인 Audit | **부분 구현 P39:** 수동 질문/관찰 초안만 가능. 공식 checklist·결과·조치 이력은 정책·계약 미정으로 보류 |
| `mfgq-021` | PL 개선과제 | owner·기한·상태 workflow |
| `mfgq-023` | 불량입력 정합성 관리 | 불량 수량 원천·중복 대사키 (P41은 Operation 계획 한도/원장 일치만 보강; 검사-Fail 대사키와 독립 화면은 미확정) |
| `mfgq-024` | 개선활동 관리 | 시정조치 승인/검증 lifecycle |
| `eqp-001` | SMD Tool | tool master 및 사용상태 규칙 |
| `eqp-010` | Spare Parts 재고 | 설비-예비부품 연결 및 수불 계약 |
| `eqp-012` | 사용현황 | 부품·설비 사용 이력 관계 |
| `eqp-033` | 가동 현황 | 계획/교대시간 분모 정책 |
| `eqp-051` | Global 설비 관리 | 사이트 범위/권한 계약 |
| `log-020` | 이동지시 속성 등록 | 속성 master schema/참조 규칙 |
| `log-073` | 이동지시 준수율 | 계획/완료시각과 정시 허용오차 |
| `log-091` | 반제품 재고 예측 관리 | 모델/snapshot/오차 기준 |
| `qa-010` | 제조공정 계측 이상감지 | 원시값·단위·한계치 계약 |
| `qa-011` | 공정 산포 분석/이상감지 | 계측 시계열 및 SPC subgroup |
| `qa-012` | 계측 유의차 이상감지 | 비교군·통계정의·측정 mapping |
| `qa-040` | 출하 Gate Keeper | 차단/해제 정책 및 권한 |
| `qa-060` | 나의 품질이슈 | 담당자-사용자 연결 field |
| `qa-061` | 품질이슈 개선 현황 | owner·기한·개선 workflow |
| `qa-070` | 검사항목 Mapping 정보 | 검사 항목-공정/품목 mapping |
| `qa-071` | TSI 기준정보 | 규격·개정·적용범위 |
| `qa-072` | CTQ Sampling 기준정보 | sampling 계획/실적 schema |
| `mrm-011` | Jig 정보 | Jig-설비/공정 관계 |
| `mrm-012` | 설비부품 | 설비-부품 BOM/사용 수량 관계 |
| `mrm-023` | 자재조립 | 조립 구성·실적/LOT 귀속 |
| `mrm-024` | Identity No 관리 | identity/serial 발번 및 중복 규칙 |
| `mrm-030` | 작업달력 | 교대·휴일 calendar schema |
| `mrm-040` | 시스템 운영 | 설정 도메인·관리자 권한 |
| `mrm-041` | 기준정보 운영 | 기준정보 owner/승인 정책 |
| `mrm-042` | 자원 운영 | 자원 종류·용량·할당 schema (P40에서 기존 계획 초안 참조만 조회; 운영 용량/상태는 미지원) |
| `scm-fc-002` | 모델별 수요예측 | 모델 예측 결과 및 snapshot schema |
| `scm-fc-003` | 예측 정확도 관리 | 예측-실적 공통 대사키/기간 정의 |
| `sys-cfg-001` | 공장 기준정보 | 공장 scope 및 ERP 식별키 |
| `sys-cfg-002` | 코드 마스터 | 도메인별 호환성/폐기정책 |
| `sys-cfg-003` | 알람 임계값 설정 | 단위·적용범위·임계값 승인 |

## C — 외부 연계/현업 정책 합의 선행 (45)

| ID | 메뉴 | 선행 조건 |
|---|---|---|
| `mfgq-006` | Foolproof 현황 | PLC/interlock 이벤트 계약 및 적용 승인 |
| `mfgq-015` | IBI 실시 | IBI 시스템 연계 및 현업 절차 |
| `mfgq-022` | 클린룸 운영관리 | 센서/환경 기준 및 운영정책 |
| `eqp-003` | 설비 MFM | MFM 장치 데이터 connector/식별 계약 |
| `eqp-030` | 품질 현황 | AOI 검사 결과 연계 |
| `eqp-031` | AOI 불량 분석 | AOI 결함 코드/검사 데이터 연계 |
| `eqp-032` | Mounter 누점 분석 | Mounter telemetry |
| `eqp-034` | Mounter 효율 분석 | telemetry 및 효율 정의 승인 |
| `log-021` | 물류 자동화 관리 대상 | 자동화 장치 registry/연결 |
| `log-022` | 물류기기 상태 정보 | 기기 heartbeat/state telemetry |
| `log-042` | Non-DO 출하 실적 | 외부 문서/주문 출처 연계 |
| `log-043` | DO 출하 실적 | DO 및 ERP/WMS 출하원장 |
| `log-044` | 정구 출하 실적 | 정구 출하 시스템 데이터 계약 |
| `log-046` | 생산 대비 출하실적 조회 | 생산-출하 공통 대사키 및 정책 |
| `log-050` | EDF 데이터 조회 | EDF 제공 시스템 연계 |
| `log-051` | EDF 데이터 조회(NW) | NW EDF 연계/권한 |
| `log-052` | NPC Tracking Data | NPC tracking provider/식별키 |
| `log-053` | 입망증 사용 현황 관리 | 입망증 외부 발급/사용 원장 |
| `log-054` | NPC Asset Tag 데이터 조회 | NPC 자산 식별 연계 |
| `log-055` | 상자 세부 정보 등록 | 포장 식별/WMS 계약 |
| `log-061` | Set List 조회 | Set master/출하 구성 연계 |
| `log-063` | 출하진행 Set Tracking | 외부 출하 이벤트 |
| `log-070` | 물류 자동화 적용 현황 | 자동화 설비 및 운영시스템 |
| `log-071` | 물류 자동화율 Report | 자동화 분모/실적 원천 |
| `log-072` | 물류기기 가동률 | 장치 telemetry/가동시간 원천 |
| `log-074` | 공장자동화율 물류기기관리 | 공장 자동화 inventory/운영계약 |
| `log-075` | 물류기기 등록현황 | 외부 자산 master/현장 승인 |
| `log-080` | 물류 인력 관리 | HR 원천/개인정보 권한 |
| `log-081` | 월별 물류인력 현황 | HR 월별 snapshot |
| `log-082` | 물류도급인력관리 | 도급사 계약/HR 데이터 |
| `qa-001` | Global 품질 모니터링 | site/factory dimension 및 비교 권한 |
| `qa-030` | 도착검사 등록/판정 | 구매입고/공급사 검사 연계 |
| `qa-032` | 검사제품 매칭검사 | 수입품 라벨/serial 매칭 시스템 |
| `qa-050` | 시장품질 현황 | claim/반품/warranty 데이터 |
| `qa-051` | 시장불량 유형 상세 분석 | 시장불량 분류/증거 원천 |
| `qa-052` | 생산/부품별 시장품질 | claim과 genealogy 공통키 |
| `mrm-001` | 공통조직 | GHRP/HR 조직 원천 및 owner |
| `mrm-002` | 로컬조직 | 공장 local 조직 원천/권한 |
| `mrm-003` | GHRP I/F 정보 | GHRP endpoint/message contract |
| `mrm-022` | 업체정보 | ERP supplier master/식별키 |
| `mrm-043` | BCR Port 정보 | BCR Port 외부 시스템 계약 |
| `scm-col-001` | S&OP 합의계획 | 참여자 합의 workflow 및 수요/공급 연계 |
| `wp-001` | 공지사항 | 사내 공지 서비스/게시 권한 |
| `wp-002` | 업무 게시판 | 게시판 사용자/보존 정책 |
| `wp-003` | 이슈 트래커 | 외부 tracker 상태 동기화 |

합계 **A 8 + B 47 + C 45 = 100 ID**.

> P26 current delta: `prod-050`, `prod-052`, `sys-cfg-002` moved from B to contract-backed A after implementing the isolated registry. Current readiness totals are **A 11 / B 44 / C 45**. This P24 table remains the original classification snapshot; P26 boundaries and evidence are documented in `P26_코드_마스터_계약.md`.
> P27 current delta: `qa-070` now has a draft-only Item/RoutingStep mapping contract, so current totals are **A 12 / B 43 / C 45**. `qa-071` and `qa-072` remain B because the source design has no executable TSI or CTQ sampling semantics.

## P24 구현 정의와 검증 한계

- 검사유형은 qa-002/qa-003 `IN_PROCESS`, mfgq-031 `OUTGOING`으로 고정한다. 날짜는 업무시간대 기준 시작/종료일 포함, 최대 31일이다. 잘못된 날짜/역순/미지원 파라미터는 400이다.
- 기록 수는 중복 제거하지 않은 검사 DB 행 수다. 검사 결과별 행 수와 `failQty / inspectedQty`를 계산한다. 단위별 그룹으로 분리하여 서로 다른 EA/KG 등의 수량을 더하지 않으며 분모 0은 `null`, 데이터 없음은 빈 목록/0건이다.
- mfgq-031은 OUTGOING 검사 모니터링만 제공하고 출하 승인·출고 완료를 뜻하지 않는다. qa-001 Global은 site 차원/권한 미확정으로 보류한다. LCM/SPC/계측값은 데이터와 정의가 없어서 추정하지 않는다.
- P24 합성 E2E는 기간 경계, 검사유형, 작업장/WO 그룹, 단위 분리, 빈 데이터, 권한 및 브라우저 표시를 검증한다. 운영 ERP/DB, 재고·전표, main, 배포는 변경하지 않는다.


## P25 A 후보 종료 상태

| ID | 결과 | 근거 및 범위 |
|---|---|---|
| `mfgq-030` | 별칭 | qa-002 공정 품질 일별 모니터링 route 재사용. 추가 화면/업무 집계 없음 |
| `qa-020` | 구현 | 품목코드/품목명으로 최근 최대 20개 LOT/WO 검색, 선택 행의 기존 trace 상세 표시. BOM 계보/ERP model mapping은 아님 |
| `qa-031` | 구현 | INCOMING Inspection 레코드만 작업지시별 집계. 실물/ERP 구매입고는 구분 |
| `mrm-004` | 구현 | 저장된 Operator.skills 문자열만 활성 작업자 조회 및 skill별 인원 집계. 자격·숙련 인증이나 만료 판단 없음 |
| `mrm-013` | 별칭 | 기존 PM/BM MaintenanceScreen 그대로 재사용. 별도 기능/검증 수에 중복 산입 안 함 |

Residual A candidates: **0**. A/B/C 분류 총량은 **A 8 / B 47 / C 45** 그대로다(분류는 contract readiness 범주라 구현 완료 후에도 바뀌지 않는다). P24 이후 추가한 고유 기능 화면은 qa-020, qa-031, mrm-004 3개다. mfgq-030과 mrm-013은 기존 화면 별칭으로 별도 기능 수에 더하지 않는다.

P40 current delta: `mrm-042` has a read-only projection of existing resource/calendar/work-order references on plan-control drafts. It does not close the B-class resource operations contract: live state, capacity, allocation, and ownership policy remain undefined. `prod-051` remains B because no constraint type, unit, threshold, validity, or approval contract exists. Latest CI menu smoke reports 164 tested, 89 mapped routes, 75 placeholders, and 0 errors. This is the direct menu-ID route count (aliases included), not the count of unique operational functions. Earlier 84/80 prose was stale relative to the current smoke output and is superseded. No alias was added or recounted as a new function in P40.

## P25 short follow-up plan

1. 내부 schema/workflow를 설계할 수 있는 우선 후보: prod-050/052 code/category master, qa-070/071/072 검사 매핑/TSI/CTQ master, mfgq-020/021/024 audit·개선 조치. 먼저 owner, version/effective-date, audit columns를 정의하고 권한을 설계한다.
2. 도메인 결정을 먼저 받아야 하는 B: LCM/SPC 및 계측(mfgq-004/005, qa-010/011/012), shipment HOLD/Gatekeeper(mfgq-014, qa-040), resource/efficiency and on-time denominator(prod-001~004, eqp-033, log-073), forecast accuracy(scm-fc-003). 현업이 분모·상태전이·대사 기준을 승인하기 전 수치 계산이나 상태 변경을 하지 않는다.
3. C45는 ERP/WMS/PLC/AOI/MFM/HR/GHRP/NPC/BCR/market-claim/workplace owner 및 source-of-truth 계약이 선행되어야 한다. P25에서는 이를 연결했다고 주장하지 않는다.
