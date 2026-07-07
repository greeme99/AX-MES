<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 이 설계서를 바탕으로 한 ERD 텍스트 다이어그램, BPMN Mermaid, OpenAPI 3.1 초안, 화면 IA 목록까지 한 번에 작성해

아래는 앞서 정리한 MES 설계서를 바탕으로 만든 **실무형 초안 패키지**입니다.
구성은 `ERD 텍스트 다이어그램`, `BPMN Mermaid`, `OpenAPI 3.1 초안`, `화면 IA 목록` 순서로 정리했습니다. 생산오더를 MES에 배포하고, 작업지시를 릴리즈한 뒤, 실적·자재·품질·설비 이벤트를 수집해 ERP로 확정 반영하는 구조는 SAP MES 통합과도 일치합니다.[^1][^2]
genealogy는 완제품에서 원자재까지, 또는 반대로 원자재에서 영향을 받은 완제품까지 추적해야 하며, AVEVA MES도 이 역추적/정추적을 공식적으로 지원합니다.[^3]

## 1) ERD 텍스트 다이어그램

```text
[Item]
- item_id (PK)
- item_code
- item_name
- item_type
- uom
- status
- version

[Bom]
- bom_id (PK)
- parent_item_id (FK -> Item.item_id)
- component_item_id (FK -> Item.item_id)
- qty_per
- scrap_rate
- effective_from
- effective_to
- version
- status

[Routing]
- routing_id (PK)
- item_id (FK -> Item.item_id)
- routing_code
- version
- status
- effective_from
- effective_to

[Operation]
- operation_id (PK)
- routing_id (FK -> Routing.routing_id)
- seq_no
- operation_code
- operation_name
- work_center_id (FK -> WorkCenter.work_center_id)
- standard_cycle_time_sec
- setup_time_sec
- qc_required_yn
- status

[WorkCenter]
- work_center_id (PK)
- work_center_code
- work_center_name
- line_code
- plant_code
- capacity_per_hour
- status

[Machine]
- machine_id (PK)
- machine_code
- machine_name
- machine_type
- work_center_id (FK -> WorkCenter.work_center_id)
- status
- vendor
- model

[Operator]
- operator_id (PK)
- operator_code
- operator_name
- shift_code
- status

[Skill]
- skill_id (PK)
- skill_code
- skill_name
- status

[OperatorSkill]
- operator_skill_id (PK)
- operator_id (FK -> Operator.operator_id)
- skill_id (FK -> Skill.skill_id)
- skill_level
- valid_from
- valid_to

[InspectionPlan]
- inspection_plan_id (PK)
- item_id (FK -> Item.item_id)
- operation_id (FK -> Operation.operation_id)
- version
- status

[InspectionItem]
- inspection_item_id (PK)
- inspection_plan_id (FK -> InspectionPlan.inspection_plan_id)
- seq_no
- item_name
- spec_min
- spec_max
- uom
- sampling_rule

[ProductionPlan]
- production_plan_id (PK)
- plan_date
- plant_code
- item_id (FK -> Item.item_id)
- planned_qty
- due_date
- priority
- status

[ProductionOrder]
- production_order_id (PK)
- production_plan_id (FK -> ProductionPlan.production_plan_id)
- order_no
- item_id (FK -> Item.item_id)
- order_qty
- released_qty
- status
- created_at
- released_at
- closed_at

[WorkOrder]
- work_order_id (PK)
- production_order_id (FK -> ProductionOrder.production_order_id)
- operation_id (FK -> Operation.operation_id)
- work_center_id (FK -> WorkCenter.work_center_id)
- assigned_machine_id (FK -> Machine.machine_id)
- assigned_operator_id (FK -> Operator.operator_id)
- lot_no
- serial_no
- planned_qty
- good_qty
- scrap_qty
- rework_qty
- status
- start_at
- end_at

[DispatchQueue]
- dispatch_queue_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- priority
- queue_status
- queued_at
- dispatched_at

[MaterialIssue]
- material_issue_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- item_id (FK -> Item.item_id)
- lot_no
- issue_qty
- issued_at
- issued_by

[MaterialReturn]
- material_return_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- item_id (FK -> Item.item_id)
- lot_no
- return_qty
- returned_at
- returned_by

[ProductionReport]
- production_report_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- operation_id (FK -> Operation.operation_id)
- machine_id (FK -> Machine.machine_id)
- operator_id (FK -> Operator.operator_id)
- report_type
- good_qty
- scrap_qty
- rework_qty
- start_at
- end_at
- reported_at

[LaborReport]
- labor_report_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- operator_id (FK -> Operator.operator_id)
- labor_minutes
- work_minutes
- reported_at

[TimeLog]
- time_log_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- operation_id (FK -> Operation.operation_id)
- event_type   -- START/PAUSE/RESUME/STOP
- event_reason_code
- event_at
- event_by

[InspectionResult]
- inspection_result_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- inspection_plan_id (FK -> InspectionPlan.inspection_plan_id)
- inspection_item_id (FK -> InspectionItem.inspection_item_id)
- measured_value
- judgement
- inspector_id (FK -> Operator.operator_id)
- inspected_at

[NCR]
- ncr_id (PK)
- work_order_id (FK -> WorkOrder.work_order_id)
- production_report_id (FK -> ProductionReport.production_report_id)
- defect_code
- defect_qty
- severity
- status
- opened_at
- closed_at

[Rework]
- rework_id (PK)
- ncr_id (FK -> NCR.ncr_id)
- work_order_id (FK -> WorkOrder.work_order_id)
- rework_qty
- reason
- status

[MachineStatus]
- machine_status_id (PK)
- machine_id (FK -> Machine.machine_id)
- status
- reason_code
- start_at
- end_at
- source_type

[DowntimeEvent]
- downtime_event_id (PK)
- machine_id (FK -> Machine.machine_id)
- work_order_id (FK -> WorkOrder.work_order_id)
- reason_code
- start_at
- end_at
- duration_sec
- acknowledged_by
- closed_by

[AlarmEvent]
- alarm_event_id (PK)
- machine_id (FK -> Machine.machine_id)
- alarm_code
- severity
- message
- event_at
- cleared_at

[Lot]
- lot_id (PK)
- lot_no
- item_id (FK -> Item.item_id)
- lot_type  -- RAW/SFG/FG
- status
- created_at

[Serial]
- serial_id (PK)
- serial_no
- item_id (FK -> Item.item_id)
- lot_id (FK -> Lot.lot_id)
- status
- created_at

[Genealogy]
- genealogy_id (PK)
- parent_lot_id (FK -> Lot.lot_id)
- child_lot_id (FK -> Lot.lot_id)
- parent_serial_id (FK -> Serial.serial_id, nullable)
- child_serial_id (FK -> Serial.serial_id, nullable)
- relation_type  -- CONSUMED/PRODUCED/REWORK
- qty
- linked_at

[OEEFact]
- oee_fact_id (PK)
- plant_code
- line_code
- machine_id (FK -> Machine.machine_id)
- shift_code
- fact_date
- planned_time_sec
- run_time_sec
- stop_time_sec
- total_qty
- good_qty
- scrap_qty
- availability
- performance
- quality
- oee

[ShiftSummary]
- shift_summary_id (PK)
- shift_code
- plant_code
- line_code
- total_qty
- good_qty
- scrap_qty
- downtime_sec
- oee
- summary_at
```

핵심 관계는 `Item-BOM-Routing-Operation`, `ProductionPlan-ProductionOrder-WorkOrder`, `WorkOrder-ProductionReport-InspectionResult-NCR`, `Machine-MachineStatus-DowntimeEvent-AlarmEvent`, `Lot/Serial-Genealogy-OEEFact`입니다.[^1][^3]

## 2) BPMN Mermaid

```mermaid
flowchart TD
    A[ERP/MRP 생산오더 수신] --> B[기준정보 및 자재 가용성 검증]
    B --> C{릴리즈 가능?}
    C -- 아니오 --> C1[보류/Hold 등록]
    C1 --> C2[계획 수정 또는 재검토]
    C2 --> B

    C -- 예 --> D[생산오더 생성]
    D --> E[작업지시 분해]
    E --> F[작업장/설비/작업자 배정]
    F --> G[Dispatch Queue 적재]
    G --> H{릴리즈 승인}
    H -- 아니오 --> H1[대기]
    H1 --> H
    H -- 예 --> I[작업지시 릴리즈]

    I --> J[작업 시작]
    J --> K[자재투입/LOT 스캔]
    K --> L[실적 수집]
    L --> M{품질 검사 필요?}
    M -- 예 --> N[검사 수행]
    N --> O{합격?}
    O -- 아니오 --> P[NCR 생성]
    P --> Q[Hold 또는 Rework]
    Q --> R{재작업 가능?}
    R -- 예 --> S[재작업 실행]
    R -- 아니오 --> T[폐기/스크랩]
    S --> L
    T --> U[완료 정리]

    O -- 예 --> V[공정 완료]
    M -- 아니오 --> V

    V --> W{다음 공정 존재?}
    W -- 예 --> E
    W -- 아니오 --> X[최종 완료]
    X --> Y[ERP/MES 실적 확정 반영]

    J --> D1{설비 이상?}
    D1 -- 예 --> D2[Downtime Event 등록]
    D2 --> D3[조치/복구]
    D3 --> J

    J --> E1{자재 부족?}
    E1 -- 예 --> E2[Material Hold]
    E2 --> B

    J --> F1{작업자 미배정/미자격?}
    F1 -- 예 --> F2[재배정 요청]
    F2 --> F

    L --> R1[OEE 및 실시간 KPI 갱신]
    D2 --> R1
    P --> R1
    N --> R1
```

이 흐름은 생산계획, 작업지시, 실행, 품질, 예외, 재계획을 하나의 루프로 묶는 구조이며, BPMN에서 역할과 예외를 명확히 나누는 접근과 맞습니다.[^2][^1]

## 3) OpenAPI 3.1 초안

```yaml
openapi: 3.1.0
info:
  title: MES Platform API
  version: 0.1.0
  description: MES real-time dashboard and execution API
servers:
  - url: /api/v1
tags:
  - name: master
  - name: planning
  - name: execution
  - name: quality
  - name: equipment
  - name: dashboard
  - name: realtime

paths:
  /master/items:
    get:
      tags: [master]
      summary: 품목 목록 조회
      responses:
        '200':
          description: OK

  /master/routings:
    get:
      tags: [master]
      summary: 라우팅 목록 조회
      responses:
        '200':
          description: OK

  /master/work-centers:
    get:
      tags: [master]
      summary: 작업장 목록 조회
      responses:
        '200':
          description: OK

  /planning/production-orders:
    get:
      tags: [planning]
      summary: 생산오더 목록 조회
      responses:
        '200':
          description: OK
    post:
      tags: [planning]
      summary: 생산오더 생성
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
      responses:
        '201':
          description: Created

  /planning/production-orders/{productionOrderId}/release:
    post:
      tags: [planning]
      summary: 생산오더 릴리즈
      parameters:
        - in: path
          name: productionOrderId
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Released

  /planning/work-orders:
    get:
      tags: [planning]
      summary: 작업지시 목록 조회
      responses:
        '200':
          description: OK

  /planning/work-orders/{workOrderId}/dispatch:
    post:
      tags: [planning]
      summary: 작업지시 배정
      parameters:
        - in: path
          name: workOrderId
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Dispatched

  /execution/production-reports:
    post:
      tags: [execution]
      summary: 생산실적 등록
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                workOrderId:
                  type: string
                operationId:
                  type: string
                machineId:
                  type: string
                operatorId:
                  type: string
                goodQty:
                  type: number
                scrapQty:
                  type: number
                reworkQty:
                  type: number
                startAt:
                  type: string
                  format: date-time
                endAt:
                  type: string
                  format: date-time
      responses:
        '201':
          description: Created

  /execution/material-issues:
    post:
      tags: [execution]
      summary: 자재투입 등록
      responses:
        '201':
          description: Created

  /execution/time-logs:
    post:
      tags: [execution]
      summary: 작업 시간 로그 등록
      responses:
        '201':
          description: Created

  /quality/inspection-results:
    post:
      tags: [quality]
      summary: 검사결과 등록
      responses:
        '201':
          description: Created

  /quality/ncr:
    post:
      tags: [quality]
      summary: 부적합 등록
      responses:
        '201':
          description: Created

  /quality/holds/{workOrderId}/release:
    post:
      tags: [quality]
      summary: Hold 해제
      parameters:
        - in: path
          name: workOrderId
          required: true
          schema:
            type: string
      responses:
        '200':
          description: Released

  /equipment/status:
    get:
      tags: [equipment]
      summary: 설비상태 조회
      responses:
        '200':
          description: OK

  /equipment/downtime:
    post:
      tags: [equipment]
      summary: 다운타임 등록
      responses:
        '201':
          description: Created

  /equipment/alarms:
    post:
      tags: [equipment]
      summary: 알람 이벤트 등록
      responses:
        '201':
          description: Created

  /dashboard/overview:
    get:
      tags: [dashboard]
      summary: 공장 요약 대시보드
      responses:
        '200':
          description: OK

  /dashboard/line/{lineCode}:
    get:
      tags: [dashboard]
      summary: 라인 대시보드
      parameters:
        - in: path
          name: lineCode
          required: true
          schema:
            type: string
      responses:
        '200':
          description: OK

  /dashboard/oee:
    get:
      tags: [dashboard]
      summary: OEE 집계 조회
      responses:
        '200':
          description: OK

  /dashboard/downtime:
    get:
      tags: [dashboard]
      summary: 다운타임 집계 조회
      responses:
        '200':
          description: OK

  /dashboard/wip:
    get:
      tags: [dashboard]
      summary: WIP 집계 조회
      responses:
        '200':
          description: OK

  /dashboard/quality:
    get:
      tags: [dashboard]
      summary: 품질 집계 조회
      responses:
        '200':
          description: OK

  /ws/mes:
    get:
      tags: [realtime]
      summary: MES 실시간 WebSocket
      responses:
        '101':
          description: Switching Protocols
```

이 초안은 조회성 REST와 실시간 WebSocket을 분리한 구조이며, WebSocket 기반 실시간 대시보드와 생산오더-MES 연계 방식과도 잘 맞습니다.[^4][^1]

## 4) 화면 IA 목록

### A. 공통

- 로그인.
- 공장 선택.
- 라인 선택.
- 교대 선택.
- 알림센터.
- 사용자 프로필.
- 검색.


### B. 기준정보

- 품목 관리.
- BOM 관리.
- Routing 관리.
- 공정 관리.
- 작업장 관리.
- 설비 관리.
- 작업자 관리.
- 스킬/자격 관리.
- 검사기준 관리.
- 이유코드 관리.
- 생산캘린더/교대캘린더 관리.


### C. 계획/지시

- 생산계획 등록.
- 생산오더 목록.
- 생산오더 상세.
- 작업지시 생성.
- 작업지시 상세.
- 작업지시 릴리즈.
- 디스패치 큐.
- 우선순위/Choking 관리.
- 홀드 오더 관리.


### D. 실행

- 작업지시 실행 화면.
- 공정 시작/일시중지/종료.
- 자재투입 스캔.
- 생산실적 등록.
- 부분완료 등록.
- 재작업 등록.
- 스크랩 등록.
- LOT/Serial 스캔.


### E. 품질

- 검사결과 등록.
- 샘플링 검사.
- 부적합 등록.
- Hold 관리.
- Rework 승인.
- CAPA 연결.
- 검사 이력 조회.


### F. 설비

- 설비상태 보드.
- 다운타임 등록.
- 알람 로그.
- 설비 이벤트 타임라인.
- 보전요청 등록.
- 예방보전 일정.


### G. 추적성

- LOT 조회.
- Serial 조회.
- Genealogy 트리.
- 자재-제품 역추적.
- 출하 추적.
- 이력 상세.


### H. 대시보드

- 공장 요약.
- 라인별 OEE.
- 설비별 상태.
- 교대별 실적.
- 다운타임 파레토.
- 품질 추세.
- WIP 히트맵.
- 병목 공정.
- 목표 대비 실적.


### I. 관리자

- 권한 관리.
- 조직/공장 매핑.
- 감사로그.
- 인터페이스 모니터링.
- 코드관리.
- 시스템 설정.


## 5) 구현 우선순위

실무에서는 아래 순서가 가장 안전합니다.

1. 기준정보.
2. 생산오더/작업지시.
3. 실적수집.
4. 설비상태/다운타임.
5. 품질/NCR/Hold.
6. 추적성/Genealogy.
7. OEE/대시보드.
8. WebSocket 실시간화.
9. 권한/감사로그.
10. 재계획/예외처리.

## 6) MVP 권장 범위

첫 버전은 다음 4개면 충분합니다.

- 생산오더/작업지시.
- 실적수집.
- 설비상태.
- OEE 대시보드.

그 다음 자재투입, 품질, 추적성, 교대집계, 알람, 재작업을 붙이면 됩니다.
이 구성은 MES의 본질인 실행, 추적성, 실시간 가시성을 가장 빠르게 검증할 수 있습니다.[^5][^6][^7]

원하시면 다음 단계로 이 내용을 바로 이어서 **PostgreSQL DDL 초안**이나 **프론트엔드 화면 컴포넌트 구조도**까지 정리해드리겠습니다.
<span style="display:none">[^10][^11][^12][^13][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://help.sap.com/docs/SAP_ERP/930f133a36a843318dc3347afe00a9d6/e8d2e9274ed5443e8c1cdcad2fcaf6b2.html

[^2]: https://www.munschek.com/en/blog/article/mes-implementation-developing-the-relevant-business-processes/

[^3]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/194713.html

[^4]: https://www.linkedin.com/pulse/designing-scalable-real-time-dashboards-websockets-francisco-ptu1f

[^5]: https://www.sap.com/products/scm/execution-mes/features.html

[^6]: https://www.siemens.com/en-us/solutions/manufacturing-execution-system-mes/

[^7]: https://docs.aveva.com/bundle/model-driven-mes-7.0/page/494928.html

[^8]: https://developers.openai.com/api/docs/guides/realtime-websocket

[^9]: https://eazyworks.com/features-product-tracking-and-genealogy

[^10]: https://blog.postman.com/powering-home-automation-with-websocket-apis/

[^11]: https://www.symestic.com/en-us/what-is/manufacturing-order-management

[^12]: https://www.infor.com/solutions/scm/manufacturing-execution-system/what-is-mes

[^13]: https://www.asyncapi.com/blog/websocket-part1

