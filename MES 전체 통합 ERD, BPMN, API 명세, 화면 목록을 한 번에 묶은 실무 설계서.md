<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# MES 전체 통합 ERD, BPMN, API 명세, 화면 목록을 한 번에 묶은 실무 설계서 형태로 정리해줘

아래는 지금까지 조사한 MES 내용을 바탕으로 정리한 **실무 설계서 형태의 통합본**입니다. MES는 생산계획과 구매/자재 정보를 받아 **Choking \& Release, 우선순위 관리, 버퍼관리, 작업지시 실행, 실적 수집, 추적성, 품질, KPI**를 하나의 폐루프로 묶는 시스템으로 보는 것이 맞습니다.[^1][^2][^3]
설계의 핵심은 **ERD(데이터), BPMN(업무흐름), API(인터페이스), 화면 목록(UI)**을 따로 보지 말고, 같은 도메인 모델에서 연결되도록 만드는 것입니다.[^4][^5][^2]

## 1) 시스템 범위

MES 범위는 보통 ERP/MRP와 설비 사이의 실행 계층입니다. 생산계획 시스템에서 납기와 진척 우선순위를 판단하고, 구매/자재 시스템에서 Full Kitting 정보를 받아, MES가 생산오더 조회와 릴리즈, 현장 배정, 실행을 담당합니다.[^1]
핵심 목표는 생산 가시성, 추적성, 품질 안정성, 실시간 대응, 재계획 가능성입니다.[^6][^7]
이 설계서는 표준 운영 시나리오를 기준으로 작성했으며, 멀티사이트/멀티라인 확장도 고려합니다.[^5][^4]

## 2) 통합 ERD

MES ERD는 아래 6개 영역으로 구성하는 것이 가장 안정적입니다. 모델드리븐 MES도 작업지시와 작업실행, 자재추적, 생산결과를 재사용 가능한 워크플로우 모델로 묶는 방식을 권장합니다.[^2][^4]

### 2-1. 기준정보 영역

- `Item`
- `BOM`
- `Routing`
- `Operation`
- `WorkCenter`
- `Machine`
- `Operator`
- `Skill`
- `OperatorSkill`
- `ProcessParam`
- `InspectionPlan`
- `ShiftCalendar`
- `ProductionCalendar`
- `ReasonCode`


### 2-2. 계획/지시 영역

- `ProductionPlan`
- `ProductionOrder`
- `WorkOrder`
- `OperationDispatch`
- `DispatchQueue`
- `PriorityRule`
- `ChokingRule`
- `ReleaseApproval`


### 2-3. 실행/실적 영역

- `ProductionReport`
- `LaborReport`
- `TimeLog`
- `MaterialIssue`
- `MaterialReturn`
- `Lot`
- `Serial`
- `WipSnapshot`


### 2-4. 품질 영역

- `InspectionResult`
- `NCR`
- `Defect`
- `Rework`
- `Scrap`
- `CAPA`
- `HoldRelease`


### 2-5. 설비/이벤트 영역

- `MachineStatus`
- `DowntimeEvent`
- `AlarmEvent`
- `MaintenanceRequest`
- `MachineEvent`
- `SensorReading`


### 2-6. 추적성/KPI 영역

- `Genealogy`
- `TraceLink`
- `OEEFact`
- `KPIFact`
- `ShiftSummary`
- `LineSummary`

이 구조는 MES의 대표 기능인 생산실행, 자원배정, 실적수집, 품질, 자재, 설비, genealogy를 한 번에 커버합니다.[^7][^8][^2]

## 3) 주요 관계

아래 관계로 설계하면 실무에서 잘 굴러갑니다.

- `Item 1:N BOM`.
- `Item 1:N Routing`.
- `Routing 1:N Operation`.
- `ProductionPlan 1:N ProductionOrder`.
- `ProductionOrder 1:N WorkOrder`.
- `WorkOrder 1:N OperationDispatch`.
- `WorkOrder 1:N ProductionReport`.
- `WorkOrder 1:N InspectionResult`.
- `WorkOrder 1:N NCR`.
- `Machine 1:N MachineStatus`.
- `Machine 1:N DowntimeEvent`.
- `Lot 1:N Genealogy`.
- `Serial 1:N TraceLink`.
- `ProductionReport 1:1 OEEFact` 또는 집계형 `OEEFact`.

Traceability는 자재 LOT와 완제품 LOT의 상하위 연결이 핵심이며, AVEVA와 다른 MES 제품군도 genealogy와 material traceability를 중요한 기능으로 다룹니다.[^9][^4][^2]

## 4) BPMN 설계

MES BPMN은 `계획`, `릴리즈`, `현장실행`, `예외처리`, `완료/재계획`의 5개 메인 풀로 잡으면 됩니다.[^10][^1]
AVEVA Model Driven MES도 procedure-centric workflow template와 real-time model을 분리해 운영 모델과 자동수집 모델을 결합합니다.[^11][^2]

### 4-1. 메인 흐름

1. ERP/MRP 생산오더 수신.[^12][^1]
2. 기준정보 검증 및 자재 가용성 확인.[^1]
3. 우선순위 계산 및 Choking \& Release 판단.[^1]
4. 작업지시 생성 및 공정 분해.[^4][^2]
5. 설비/작업자/자재 배정.
6. 릴리즈 승인.
7. 작업 시작 및 실적 수집.
8. 품질검사 및 이상판정.
9. 완료/부분완료/재작업/폐기.
10. 재계획 또는 출하.

### 4-2. 예외 흐름

- 자재 부족.
- 설비 고장.
- 작업자 미배정.
- 품질 Hold.
- 긴급오더 삽입.
- 공정 스킵.
- 부분완료.
- 재작업.
- 폐기.
- 계획 재수립.

이 예외 흐름이 실제 운영에서 더 중요하며, MES는 “정상작동”보다 “복구능력”이 핵심입니다.[^10][^1]

## 5) API 명세

MES API는 `Master`, `Planning`, `Execution`, `Quality`, `Equipment`, `Dashboard`, `Realtime`의 7개 영역으로 나누는 것이 좋습니다.[^13][^14][^2]

### 5-1. Master API

- `GET /api/v1/master/items`
- `GET /api/v1/master/routings`
- `GET /api/v1/master/work-centers`
- `GET /api/v1/master/machines`
- `GET /api/v1/master/operators`
- `GET /api/v1/master/inspection-plans`


### 5-2. Planning API

- `GET /api/v1/plans`
- `POST /api/v1/plans`
- `GET /api/v1/production-orders`
- `POST /api/v1/production-orders`
- `GET /api/v1/work-orders`
- `POST /api/v1/work-orders`
- `POST /api/v1/work-orders/{id}/release`
- `POST /api/v1/work-orders/{id}/dispatch`


### 5-3. Execution API

- `POST /api/v1/reports/production`
- `POST /api/v1/reports/labor`
- `POST /api/v1/reports/material-issue`
- `POST /api/v1/reports/material-return`
- `POST /api/v1/reports/time-log`


### 5-4. Quality API

- `POST /api/v1/quality/inspection-results`
- `POST /api/v1/quality/ncr`
- `POST /api/v1/quality/rework`
- `POST /api/v1/quality/hold`
- `POST /api/v1/quality/release`


### 5-5. Equipment API

- `GET /api/v1/equipment/status`
- `POST /api/v1/equipment/downtime`
- `POST /api/v1/equipment/alarm`
- `POST /api/v1/equipment/events`


### 5-6. Dashboard API

- `GET /api/v1/dashboard/overview`
- `GET /api/v1/dashboard/line/{lineId}`
- `GET /api/v1/dashboard/machine/{machineId}`
- `GET /api/v1/dashboard/oee`
- `GET /api/v1/dashboard/downtime`
- `GET /api/v1/dashboard/wip`
- `GET /api/v1/dashboard/quality`
- `GET /api/v1/dashboard/trend`


### 5-7. Realtime API

- `WS /ws/mes`
- topics: `machine-status`, `production-report`, `downtime-event`, `alarm-event`, `quality-event`, `oee-update`, `shift-summary`

REST는 조회와 조작, WebSocket은 즉시 반영 이벤트에 쓰는 것이 가장 안정적입니다.[^15][^13]

## 6) 화면 목록

화면은 역할별로 나눠야 합니다. AVEVA model-driven MES도 web widget과 work task 기반 화면 모델을 재사용할 수 있게 제공합니다.[^14][^2]

### 6-1. 공통 화면

- 로그인.
- 공장 선택.
- 라인 선택.
- 교대 선택.
- 알림센터.
- 검색.


### 6-2. 기준정보 화면

- 품목 관리.
- BOM 관리.
- Routing 관리.
- 공정 파라미터 관리.
- 설비 관리.
- 작업자/스킬 관리.
- 검사기준 관리.
- 이유코드 관리.


### 6-3. 계획/지시 화면

- 생산계획 등록.
- 생산오더 목록.
- 작업지시 생성.
- 작업지시 릴리즈.
- 우선순위/Choking 관리.
- Dispatch Queue.


### 6-4. 실행 화면

- 작업지시 실행.
- 공정 시작/중지/완료.
- 자재투입.
- 생산실적 등록.
- 부분완료.
- 재작업.
- LOT/Serial 스캔.


### 6-5. 품질 화면

- 검사결과 등록.
- NCR 등록.
- Hold/Release.
- 재작업 승인.
- CAPA 연결.


### 6-6. 설비 화면

- 설비상태.
- 다운타임 등록.
- 알람 로그.
- 유지보수 요청.
- 가동/비가동 히스토리.


### 6-7. 추적성 화면

- LOT 조회.
- Serial 조회.
- Genealogy 트리.
- 자재-제품 이력.
- 출하추적.


### 6-8. 대시보드 화면

- 공장 요약.
- 라인별 OEE.
- 설비별 상태.
- 교대별 실적.
- 다운타임 파레토.
- 품질 추세.
- WIP 히트맵.


## 7) KPI/지표 정의

MES에서 반드시 봐야 하는 KPI는 다음입니다.

- OEE.
- Availability.
- Performance.
- Quality.
- Throughput.
- Cycle Time.
- Takt Time.
- WIP.
- Downtime.
- Scrap Rate.
- Rework Rate.
- OTD.
- FPY.
- Changeover Time.

OEE와 관련된 실시간 대시보드는 생산 이벤트, 다운타임 이벤트, 품질 이벤트를 기반으로 계산해야 합니다.[^16][^17]

## 8) 데이터 흐름

데이터 흐름은 `ERP/MRP → MES Planning → Work Order → Shop Floor Execution → Quality/Equipment Events → KPI/Traceability → Dashboard`입니다.[^2][^1]
현장 장비 연동은 `OPC UA / MQTT / REST / 파일드롭 / DB 연동`이 혼합될 수 있으며, 테스트 장비나 자동화 설비는 REST나 로컬 에이전트를 통해 MES에 결과를 전송하는 패턴이 흔합니다.[^18][^11]
실시간 시각화는 이벤트 스트림 기반으로 구성하고, 집계는 별도 배치/스트림 처리 계층에서 계산하는 것이 좋습니다.[^19][^20]

## 9) 구현 우선순위

바이브 코딩으로 만든다면 우선순위는 아래 순서가 좋습니다.

1. 기준정보 마스터.
2. 생산오더/작업지시.
3. 작업실행/실적수집.
4. 설비상태/다운타임.
5. 품질/NCR/Hold.
6. 추적성/Genealogy.
7. 대시보드/OEE.
8. WebSocket 실시간화.
9. 권한/감사로그.
10. 재계획/예외처리.

AVEVA와 SAP, Siemens 계열 MES도 결국 이 축을 중심으로 기능을 묶고 있습니다.[^8][^7][^14]

## 10) 권장 MVP

가장 현실적인 MVP는 다음 4개입니다.

- 생산오더/작업지시.
- 실적수집.
- 설비상태.
- OEE 대시보드.

그 다음 품질, 추적성, 자재투입, 교대집계를 붙이면 실무 사용성이 크게 올라갑니다.[^6][^2][^1]

원하시면 다음 단계로 바로 이어서 **이 설계서를 바탕으로 한 ERD 텍스트 다이어그램, BPMN Mermaid, OpenAPI 3.1 초안, 화면 IA 목록**까지 한 번에 작성해드리겠습니다.
<span style="display:none">[^21][^22]</span>

<div align="center">⁂</div>

[^1]: https://ai.hwacheon.com/modules/mes

[^2]: https://docs.aveva.com/bundle/model-driven-mes-7.0/page/494928.html

[^3]: https://www.gevernova.com/software/blog/manufacturing-execution-systems-mes-comprehensive-guide

[^4]: https://iamgroup.com.my/monitor-control/model-driven-mes/

[^5]: https://pinpointinfo.com/blog/mes-architecture-101-the-backbone-of-modern-manufacturing

[^6]: https://www.aveva.com/en/products/manufacturing-execution-system/

[^7]: https://www.siemens.com/en-us/solutions/manufacturing-execution-system-mes/

[^8]: https://www.sap.com/products/scm/execution-mes/features.html

[^9]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/194713.html

[^10]: https://www.munschek.com/en/blog/article/mes-implementation-developing-the-relevant-business-processes/

[^11]: https://aveva.levexsa.com/aveva-manufacturing-execution-system-model-drive

[^12]: https://patents.google.com/patent/EP1923760A2/en

[^13]: https://docs.aveva.com/bundle/mes-web-api-v3/page/topic1.html

[^14]: https://docs.aveva.com/bundle/model-driven-mes-7.0/page/1562760.html

[^15]: https://docs.recall.ai/docs/real-time-websocket-endpoints

[^16]: https://10in6.com/solutions/manufacturing-execution-system/oee-tracking/

[^17]: https://cast-hub.com/manufacturing-digital-signage/oee-production-boards/

[^18]: https://blog.naver.com/rohdeschwarzkorea/223900971814

[^19]: https://simplico.net/2026/03/09/building-a-real-time-oee-tracking-system-for-manufacturing-plants/

[^20]: https://arxiv.org/pdf/2201.06465.pdf

[^21]: https://www.sciencedirect.com/science/article/pii/S0166361520305340

[^22]: https://www.youtube.com/watch?v=irbXBbwC9ic

