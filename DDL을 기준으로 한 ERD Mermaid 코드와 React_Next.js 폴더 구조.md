<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 이 DDL을 기준으로 한 ERD Mermaid 코드와 React/Next.js 폴더 구조 + 컴포넌트 props 설계까지 이어서 정리해줘

아래는 MES용 **ERD Mermaid 코드**와 **React/Next.js 폴더 구조 + 컴포넌트 props 설계**를 바로 구현 가능한 수준으로 정리한 초안입니다. Next.js App Router는 폴더가 곧 라우트가 되므로, 대시보드/마스터데이터/실행/품질 같은 MES 도메인별로 폴더를 나누는 구조가 적합합니다.[^1][^2]
또한 MES 대시보드는 실시간 상태와 KPI를 다루므로, 재사용 가능한 카드·테이블·타임라인·상태배지 컴포넌트 중심으로 설계하는 것이 좋습니다.[^3][^4]

## 1) ERD Mermaid 코드

```mermaid
erDiagram
    PLANT ||--o{ WORK_CENTER : has
    WORK_CENTER ||--o{ MACHINE : contains
    PLANT ||--o{ OPERATOR : employs
    OPERATOR ||--o{ OPERATOR_SKILL : has
    SKILL ||--o{ OPERATOR_SKILL : mapped_to

    ITEM ||--o{ BOM : parent
    ITEM ||--o{ BOM : component
    ITEM ||--o{ ROUTING : has
    ROUTING ||--o{ OPERATION : contains
    WORK_CENTER ||--o{ OPERATION : executes
    ITEM ||--o{ INSPECTION_PLAN : inspected_by
    OPERATION ||--o{ INSPECTION_PLAN : applies_to
    INSPECTION_PLAN ||--o{ INSPECTION_ITEM : includes

    PLANT ||--o{ PRODUCTION_PLAN : creates
    ITEM ||--o{ PRODUCTION_PLAN : planned_for
    PRODUCTION_PLAN ||--o{ PRODUCTION_ORDER : generates
    PLANT ||--o{ PRODUCTION_ORDER : owns
    ITEM ||--o{ PRODUCTION_ORDER : ordered_item

    PRODUCTION_ORDER ||--o{ WORK_ORDER : splits_into
    OPERATION ||--o{ WORK_ORDER : for_operation
    WORK_CENTER ||--o{ WORK_ORDER : assigned_to
    MACHINE ||--o{ WORK_ORDER : assigned_machine
    OPERATOR ||--o{ WORK_ORDER : assigned_operator
    WORK_ORDER ||--o{ DISPATCH_QUEUE : queued_in

    WORK_ORDER ||--o{ MATERIAL_ISSUE : consumes
    WORK_ORDER ||--o{ MATERIAL_RETURN : returns
    WORK_ORDER ||--o{ PRODUCTION_REPORT : reports
    WORK_ORDER ||--o{ LABOR_REPORT : logs
    WORK_ORDER ||--o{ TIME_LOG : logs
    OPERATION ||--o{ PRODUCTION_REPORT : recorded_by
    MACHINE ||--o{ PRODUCTION_REPORT : on_machine
    OPERATOR ||--o{ PRODUCTION_REPORT : by_operator

    WORK_ORDER ||--o{ INSPECTION_RESULT : checked_by
    INSPECTION_PLAN ||--o{ INSPECTION_RESULT : based_on
    INSPECTION_ITEM ||--o{ INSPECTION_RESULT : measured_item
    WORK_ORDER ||--o{ NCR : has
    PRODUCTION_REPORT ||--o{ NCR : from
    NCR ||--o{ REWORK : triggers

    MACHINE ||--o{ MACHINE_STATUS : status_history
    MACHINE ||--o{ DOWNTIME_EVENT : downtime_history
    MACHINE ||--o{ ALARM_EVENT : alarm_history

    ITEM ||--o{ LOT : creates
    LOT ||--o{ SERIAL : owns
    LOT ||--o{ GENEALOGY : parent_lot
    LOT ||--o{ GENEALOGY : child_lot
    SERIAL ||--o{ GENEALOGY : parent_serial
    SERIAL ||--o{ GENEALOGY : child_serial

    PLANT ||--o{ OEE_FACT : aggregates
    WORK_CENTER ||--o{ OEE_FACT : aggregates
    MACHINE ||--o{ OEE_FACT : aggregates
    PLANT ||--o{ SHIFT_SUMMARY : aggregates
    WORK_CENTER ||--o{ SHIFT_SUMMARY : aggregates

    PLANT {
      uuid plant_id PK
      varchar plant_code UK
      varchar plant_name
      varchar status
      timestamptz created_at
      timestamptz updated_at
    }

    WORK_CENTER {
      uuid work_center_id PK
      uuid plant_id FK
      varchar work_center_code
      varchar work_center_name
      varchar line_code
      numeric capacity_per_hour
      varchar status
    }

    MACHINE {
      uuid machine_id PK
      uuid work_center_id FK
      varchar machine_code
      varchar machine_name
      varchar machine_type
      varchar status
    }

    OPERATOR {
      uuid operator_id PK
      uuid plant_id FK
      varchar operator_code
      varchar operator_name
      varchar shift_code
      varchar status
    }

    SKILL {
      uuid skill_id PK
      varchar skill_code UK
      varchar skill_name
      varchar status
    }

    OPERATOR_SKILL {
      uuid operator_skill_id PK
      uuid operator_id FK
      uuid skill_id FK
      int skill_level
      date valid_from
      date valid_to
    }

    ITEM {
      uuid item_id PK
      varchar item_code UK
      varchar item_name
      varchar item_type
      varchar uom
      varchar version
      varchar status
    }

    BOM {
      uuid bom_id PK
      uuid parent_item_id FK
      uuid component_item_id FK
      numeric qty_per
      numeric scrap_rate
      date effective_from
      date effective_to
      varchar version
      varchar status
    }

    ROUTING {
      uuid routing_id PK
      uuid item_id FK
      varchar routing_code
      varchar version
      date effective_from
      date effective_to
      varchar status
    }

    OPERATION {
      uuid operation_id PK
      uuid routing_id FK
      int seq_no
      varchar operation_code
      varchar operation_name
      uuid work_center_id FK
      int standard_cycle_time_sec
      int setup_time_sec
      boolean qc_required_yn
      varchar status
    }

    INSPECTION_PLAN {
      uuid inspection_plan_id PK
      uuid item_id FK
      uuid operation_id FK
      varchar version
      varchar status
    }

    INSPECTION_ITEM {
      uuid inspection_item_id PK
      uuid inspection_plan_id FK
      int seq_no
      varchar item_name
      numeric spec_min
      numeric spec_max
      varchar uom
      varchar sampling_rule
    }

    PRODUCTION_PLAN {
      uuid production_plan_id PK
      uuid plant_id FK
      uuid item_id FK
      date plan_date
      numeric planned_qty
      date due_date
      int priority
      varchar status
    }

    PRODUCTION_ORDER {
      uuid production_order_id PK
      uuid production_plan_id FK
      uuid plant_id FK
      uuid item_id FK
      varchar order_no UK
      numeric order_qty
      numeric released_qty
      varchar status
      timestamptz released_at
      timestamptz closed_at
    }

    WORK_ORDER {
      uuid work_order_id PK
      uuid production_order_id FK
      uuid operation_id FK
      uuid work_center_id FK
      uuid assigned_machine_id FK
      uuid assigned_operator_id FK
      varchar lot_no
      varchar serial_no
      numeric planned_qty
      numeric good_qty
      numeric scrap_qty
      numeric rework_qty
      varchar status
      timestamptz start_at
      timestamptz end_at
    }
```

이 Mermaid ERD는 현재 DDL의 핵심 엔티티와 관계를 거의 그대로 표현한 것이며, MES에서 가장 중요한 생산계획-작업지시-실적-품질-설비-추적성 축을 시각화합니다.[^5][^6]

## 2) Next.js 폴더 구조

Next.js App Router는 폴더 기반 라우팅이므로, MES처럼 도메인이 분명한 시스템은 feature-based로 나누는 것이 좋습니다.[^1][^2]
아래는 실무형 구조입니다.

```text
src/
├─ app/
│  ├─ layout.tsx
│  ├─ page.tsx
│  ├─ globals.css
│  ├─ login/
│  │  └─ page.tsx
│  ├─ dashboard/
│  │  ├─ layout.tsx
│  │  ├─ page.tsx
│  │  ├─ overview/
│  │  │  └─ page.tsx
│  │  ├─ lines/
│  │  │  └─ [lineCode]/
│  │  │     └─ page.tsx
│  │  ├─ machines/
│  │  │  └─ [machineId]/
│  │  │     └─ page.tsx
│  │  └─ analytics/
│  │     └─ page.tsx
│  ├─ master-data/
│  │  ├─ items/page.tsx
│  │  ├─ routings/page.tsx
│  │  ├─ work-centers/page.tsx
│  │  ├─ machines/page.tsx
│  │  ├─ operators/page.tsx
│  │  ├─ skills/page.tsx
│  │  └─ inspection-plans/page.tsx
│  ├─ planning/
│  │  ├─ production-plans/page.tsx
│  │  ├─ production-orders/page.tsx
│  │  ├─ production-orders/[id]/page.tsx
│  │  ├─ work-orders/page.tsx
│  │  ├─ work-orders/[id]/page.tsx
│  │  ├─ release-queue/page.tsx
│  │  └─ dispatch-board/page.tsx
│  ├─ execution/
│  │  ├─ work-orders/[id]/page.tsx
│  │  ├─ reports/page.tsx
│  │  └─ time-logs/page.tsx
│  ├─ quality/
│  │  ├─ inspection-results/page.tsx
│  │  ├─ ncr/page.tsx
│  │  ├─ ncr/[id]/page.tsx
│  │  ├─ holds/page.tsx
│  │  └─ rework/page.tsx
│  ├─ equipment/
│  │  ├─ status/page.tsx
│  │  ├─ downtime/page.tsx
│  │  ├─ alarms/page.tsx
│  │  └─ maintenance/page.tsx
│  ├─ traceability/
│  │  ├─ lot/page.tsx
│  │  ├─ serial/page.tsx
│  │  ├─ genealogy/page.tsx
│  │  └─ shipment/page.tsx
│  ├─ reports/
│  │  ├─ oee/page.tsx
│  │  ├─ shift-summary/page.tsx
│  │  ├─ downtime-analysis/page.tsx
│  │  └─ quality-analysis/page.tsx
│  └─ admin/
│     ├─ users/page.tsx
│     ├─ roles/page.tsx
│     ├─ audit-log/page.tsx
│     ├─ integrations/page.tsx
│     └─ settings/page.tsx
│
├─ components/
│  ├─ layout/
│  │  ├─ AppShell.tsx
│  │  ├─ TopBar.tsx
│  │  ├─ SideNav.tsx
│  │  ├─ Breadcrumbs.tsx
│  │  └─ PlantSelector.tsx
│  ├─ common/
│  │  ├─ DataTable.tsx
│  │  ├─ FilterPanel.tsx
│  │  ├─ SearchBar.tsx
│  │  ├─ StatusBadge.tsx
│  │  ├─ MetricCard.tsx
│  │  ├─ KpiTile.tsx
│  │  ├─ ModalForm.tsx
│  │  ├─ DrawerPanel.tsx
│  │  ├─ ConfirmDialog.tsx
│  │  └─ Timeline.tsx
│  ├─ dashboard/
│  │  ├─ OeeGaugeCard.tsx
│  │  ├─ ProductionProgressCard.tsx
│  │  ├─ MachineStatusGrid.tsx
│  │  ├─ DowntimeParetoChart.tsx
│  │  ├─ QualityTrendChart.tsx
│  │  └─ WipHeatmap.tsx
│  ├─ execution/
│  │  ├─ OperationStepper.tsx
│  │  ├─ MaterialIssueScanner.tsx
│  │  ├─ QuantityEntryPanel.tsx
│  │  ├─ ScrapEntryForm.tsx
│  │  └─ ReworkEntryForm.tsx
│  ├─ quality/
│  │  ├─ InspectionForm.tsx
│  │  ├─ NcrForm.tsx
│  │  └─ HoldReleaseForm.tsx
│  ├─ equipment/
│  │  ├─ MachineStatusCard.tsx
│  │  ├─ DowntimeForm.tsx
│  │  └─ AlarmFeed.tsx
│  └─ traceability/
│     ├─ GenealogyTree.tsx
│     ├─ LotSearchForm.tsx
│     └─ SerialSearchForm.tsx
│
├─ features/
│  ├─ master-data/
│  ├─ planning/
│  ├─ execution/
│  ├─ quality/
│  ├─ equipment/
│  ├─ traceability/
│  ├─ dashboard/
│  └─ admin/
│
├─ lib/
│  ├─ api/
│  │  ├─ client.ts
│  │  ├─ dashboard.ts
│  │  ├─ planning.ts
│  │  ├─ execution.ts
│  │  ├─ quality.ts
│  │  ├─ equipment.ts
│  │  └─ traceability.ts
│  ├─ auth/
│  ├─ websocket/
│  ├─ utils/
│  └─ constants/
│
├─ hooks/
│  ├─ useWebSocket.ts
│  ├─ useDashboard.ts
│  ├─ useMachineStatus.ts
│  ├─ useOee.ts
│  └─ useDebounce.ts
│
├─ store/
│  ├─ dashboardStore.ts
│  ├─ executionStore.ts
│  ├─ equipmentStore.ts
│  └─ uiStore.ts
│
└─ types/
   ├─ master.ts
   ├─ planning.ts
   ├─ execution.ts
   ├─ quality.ts
   ├─ equipment.ts
   ├─ traceability.ts
   └─ dashboard.ts
```

이 구조는 Next.js의 shared layout, nested routes, page.tsx 패턴과 잘 맞고, MES처럼 도메인이 많은 시스템에서 유지보수성을 높입니다.[^2][^1]

## 3) 핵심 컴포넌트 props 설계

### Dashboard

```ts
type KpiTileProps = {
  label: string;
  value: string | number;
  unit?: string;
  status?: "normal" | "warning" | "critical";
  trend?: "up" | "down" | "flat";
  delta?: number;
  loading?: boolean;
};

type OeeGaugeCardProps = {
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  target?: number;
  lineCode?: string;
  machineName?: string;
  updatedAt: string;
};

type MachineStatusGridProps = {
  machines: Array<{
    machineId: string;
    machineCode: string;
    machineName: string;
    status: "RUNNING" | "IDLE" | "STOPPED" | "MAINTENANCE" | "ERROR";
    reasonCode?: string | null;
    uptimeMin?: number;
  }>;
  onSelectMachine?: (machineId: string) => void;
};
```

실시간 대시보드는 카드형 KPI와 상태 그리드를 중심으로 구성하는 것이 일반적입니다.[^3][^4]

### Planning

```ts
type ProductionOrderTableProps = {
  rows: Array<{
    productionOrderId: string;
    orderNo: string;
    itemCode: string;
    itemName: string;
    orderQty: number;
    releasedQty: number;
    status: string;
    dueDate?: string;
  }>;
  onRowClick?: (id: string) => void;
  onRelease?: (id: string) => void;
  loading?: boolean;
};

type WorkOrderDetailProps = {
  workOrder: {
    workOrderId: string;
    operationCode: string;
    operationName: string;
    workCenterCode?: string;
    machineCode?: string;
    operatorName?: string;
    plannedQty: number;
    goodQty: number;
    scrapQty: number;
    status: string;
    startAt?: string;
    endAt?: string;
  };
  onDispatch?: () => void;
  onHold?: (reasonCode: string) => void;
  onComplete?: () => void;
};
```


### Execution

```ts
type OperationStepperProps = {
  steps: Array<{
    operationId: string;
    seqNo: number;
    operationName: string;
    status: "PENDING" | "READY" | "RUNNING" | "PAUSED" | "DONE";
  }>;
  currentOperationId?: string;
  onSelectStep?: (operationId: string) => void;
};

type QuantityEntryPanelProps = {
  workOrderId: string;
  operationId: string;
  plannedQty: number;
  currentGoodQty: number;
  currentScrapQty: number;
  onSubmit: (payload: {
    goodQty: number;
    scrapQty: number;
    reworkQty?: number;
    comment?: string;
  }) => void;
  submitting?: boolean;
};
```


### Quality

```ts
type InspectionFormProps = {
  inspectionPlanId: string;
  workOrderId: string;
  items: Array<{
    inspectionItemId: string;
    itemName: string;
    specMin?: number;
    specMax?: number;
    uom?: string;
  }>;
  onSubmit: (results: Array<{
    inspectionItemId: string;
    measuredValue?: number;
    judgement: "PASS" | "FAIL";
  }>) => void;
};

type NcrFormProps = {
  workOrderId: string;
  productionReportId?: string;
  defectCodeOptions: Array<{ code: string; name: string }>;
  onSubmit: (payload: {
    defectCode: string;
    defectQty: number;
    severity: "LOW" | "MEDIUM" | "HIGH";
    comment?: string;
  }) => void;
};
```


### Traceability

```ts
type GenealogyTreeProps = {
  rootLotNo: string;
  nodes: Array<{
    id: string;
    lotNo: string;
    itemCode: string;
    itemName: string;
    nodeType: "RAW" | "SFG" | "FG";
    parentId?: string;
    qty: number;
    linkedAt: string;
  }>;
  onSelectNode?: (id: string) => void;
};
```


## 4) 실무 구현 기준

MES UI는 항상 `조회 화면`, `조작 화면`, `실시간 보드`로 나눠 생각하면 설계가 단순해집니다. 조회는 표와 드릴다운, 조작은 폼과 스캐너, 실시간 보드는 카드와 차트 중심이 적합합니다.[^3][^4]
또한 Next.js App Router의 `layout.tsx`를 이용해 대시보드 전용 레이아웃과 공통 네비게이션을 두는 것이 좋습니다.[^1]
대시보드 컴포넌트는 서버 컴포넌트로 기본 렌더링하고, WebSocket으로 수신한 이벤트는 클라이언트 컴포넌트에서 오버레이 갱신하는 구조가 가장 안정적입니다.[^2][^3]

## 5) 추천 MVP 조합

처음에는 아래 6개 화면만 구현하면 충분합니다.

- `dashboard/overview`.
- `planning/production-orders`.
- `planning/work-orders/[id]`.
- `execution/work-orders/[id]`.
- `equipment/status`.
- `traceability/genealogy`.

이 조합이면 MES의 본질인 계획-실행-실적-추적성-실시간 가시성을 검증할 수 있습니다.[^3][^5][^7]

원하시면 다음 단계로 **이 구조를 기준으로 한 실제 TypeScript 타입 파일 초안과 샘플 React 컴포넌트 코드**까지 이어서 작성해드리겠습니다.
<span style="display:none">[^10][^11][^12][^13][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://nextjs.org/learn/dashboard-app/creating-layouts-and-pages

[^2]: https://dev.to/addwebsolutionpvtltd/architecting-large-scale-nextjs-applications-folder-structure-patterns-best-practices-2dpj

[^3]: https://sparkmes.io/designing-mes-dashboards-that-operators-actually-use/

[^4]: https://www.youtube.com/watch?v=6a3Dz8gwjdg

[^5]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/1485437.html

[^6]: https://mesure.es/en/orders-management-genealogy

[^7]: https://help.sap.com/docs/SAP_ERP/930f133a36a843318dc3347afe00a9d6/e8d2e9274ed5443e8c1cdcad2fcaf6b2.html

[^8]: https://www.reddit.com/r/nextjs/comments/19c3kb9/bestpro_scalable_next_js_project_folder_structure/

[^9]: https://www.youtube.com/watch?v=KICPOYw1nck

[^10]: https://gist.github.com/mmontes11/ab7ead943896e72a21ab3adecdac3a32

[^11]: https://www.youtube.com/watch?v=sKu-mTsDaIU

[^12]: https://www.youtube.com/watch?v=5HAKUIvYo-Q

[^13]: https://docs.mermaidviewer.com/diagrams/er.html

