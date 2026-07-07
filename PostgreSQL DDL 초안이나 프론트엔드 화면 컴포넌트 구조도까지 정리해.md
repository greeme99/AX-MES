<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# PostgreSQL DDL 초안이나 프론트엔드 화면 컴포넌트 구조도까지 정리해

아래에 **PostgreSQL DDL 초안**과 **프론트엔드 화면 컴포넌트 구조도**를 MES 실무 설계 기준으로 바로 쓸 수 있게 정리했습니다. MES는 생산오더를 MES-relevant 조건으로 분배하고, 배포 후에는 작업지시·실적·자재·품질·설비 이벤트를 통해 ERP로 확정 반영하는 구조가 권장되며, 데이터베이스는 이런 관계를 무결하게 표현할 수 있어야 합니다.[^1][^2][^3]

## PostgreSQL DDL 초안

```sql
-- ============ common ============
create extension if not exists pgcrypto;

create table plant (
  plant_id uuid primary key default gen_random_uuid(),
  plant_code varchar(50) not null unique,
  plant_name varchar(200) not null,
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table work_center (
  work_center_id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references plant(plant_id),
  work_center_code varchar(50) not null,
  work_center_name varchar(200) not null,
  line_code varchar(50),
  capacity_per_hour numeric(18,4),
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plant_id, work_center_code)
);

create table machine (
  machine_id uuid primary key default gen_random_uuid(),
  work_center_id uuid not null references work_center(work_center_id),
  machine_code varchar(50) not null,
  machine_name varchar(200) not null,
  machine_type varchar(50),
  vendor varchar(100),
  model varchar(100),
  status varchar(20) not null default 'IDLE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (work_center_id, machine_code)
);

create table operator (
  operator_id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references plant(plant_id),
  operator_code varchar(50) not null,
  operator_name varchar(200) not null,
  shift_code varchar(50),
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plant_id, operator_code)
);

create table skill (
  skill_id uuid primary key default gen_random_uuid(),
  skill_code varchar(50) not null unique,
  skill_name varchar(200) not null,
  status varchar(20) not null default 'ACTIVE'
);

create table operator_skill (
  operator_skill_id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references operator(operator_id),
  skill_id uuid not null references skill(skill_id),
  skill_level int not null default 1,
  valid_from date,
  valid_to date,
  unique (operator_id, skill_id, valid_from)
);

-- ============ master data ============
create table item (
  item_id uuid primary key default gen_random_uuid(),
  item_code varchar(80) not null unique,
  item_name varchar(200) not null,
  item_type varchar(30) not null, -- RAW/SFG/FG
  uom varchar(20) not null,
  version varchar(50) not null default '1.0',
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bom (
  bom_id uuid primary key default gen_random_uuid(),
  parent_item_id uuid not null references item(item_id),
  component_item_id uuid not null references item(item_id),
  qty_per numeric(18,6) not null,
  scrap_rate numeric(18,6) not null default 0,
  effective_from date not null,
  effective_to date,
  version varchar(50) not null default '1.0',
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table routing (
  routing_id uuid primary key default gen_random_uuid(),
  item_id uuid not null references item(item_id),
  routing_code varchar(80) not null,
  version varchar(50) not null default '1.0',
  effective_from date not null,
  effective_to date,
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, routing_code, version)
);

create table operation (
  operation_id uuid primary key default gen_random_uuid(),
  routing_id uuid not null references routing(routing_id),
  seq_no int not null,
  operation_code varchar(80) not null,
  operation_name varchar(200) not null,
  work_center_id uuid references work_center(work_center_id),
  standard_cycle_time_sec int,
  setup_time_sec int,
  qc_required_yn boolean not null default false,
  status varchar(20) not null default 'ACTIVE',
  unique (routing_id, seq_no)
);

create table inspection_plan (
  inspection_plan_id uuid primary key default gen_random_uuid(),
  item_id uuid not null references item(item_id),
  operation_id uuid references operation(operation_id),
  version varchar(50) not null default '1.0',
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now()
);

create table inspection_item (
  inspection_item_id uuid primary key default gen_random_uuid(),
  inspection_plan_id uuid not null references inspection_plan(inspection_plan_id),
  seq_no int not null,
  item_name varchar(200) not null,
  spec_min numeric(18,6),
  spec_max numeric(18,6),
  uom varchar(20),
  sampling_rule varchar(50),
  unique (inspection_plan_id, seq_no)
);

create table reason_code (
  reason_code_id uuid primary key default gen_random_uuid(),
  reason_group varchar(50) not null, -- DOWNTIME/DEFECT/PAUSE/RETURN
  reason_code varchar(50) not null,
  reason_name varchar(200) not null,
  status varchar(20) not null default 'ACTIVE',
  unique (reason_group, reason_code)
);

-- ============ planning ============
create table production_plan (
  production_plan_id uuid primary key default gen_random_uuid(),
  plan_date date not null,
  plant_id uuid not null references plant(plant_id),
  item_id uuid not null references item(item_id),
  planned_qty numeric(18,6) not null,
  due_date date,
  priority int not null default 100,
  status varchar(20) not null default 'DRAFT',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table production_order (
  production_order_id uuid primary key default gen_random_uuid(),
  production_plan_id uuid references production_plan(production_plan_id),
  order_no varchar(80) not null unique,
  plant_id uuid not null references plant(plant_id),
  item_id uuid not null references item(item_id),
  order_qty numeric(18,6) not null,
  released_qty numeric(18,6) not null default 0,
  status varchar(30) not null default 'DRAFT',
  created_at timestamptz not null default now(),
  released_at timestamptz,
  closed_at timestamptz
);

create table work_order (
  work_order_id uuid primary key default gen_random_uuid(),
  production_order_id uuid not null references production_order(production_order_id),
  operation_id uuid not null references operation(operation_id),
  work_center_id uuid references work_center(work_center_id),
  assigned_machine_id uuid references machine(machine_id),
  assigned_operator_id uuid references operator(operator_id),
  lot_no varchar(80),
  serial_no varchar(80),
  planned_qty numeric(18,6) not null,
  good_qty numeric(18,6) not null default 0,
  scrap_qty numeric(18,6) not null default 0,
  rework_qty numeric(18,6) not null default 0,
  status varchar(30) not null default 'CREATED',
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table dispatch_queue (
  dispatch_queue_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  priority int not null default 100,
  queue_status varchar(30) not null default 'WAITING',
  queued_at timestamptz not null default now(),
  dispatched_at timestamptz
);

-- ============ execution ============
create table material_issue (
  material_issue_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  item_id uuid not null references item(item_id),
  lot_no varchar(80),
  issue_qty numeric(18,6) not null,
  issued_at timestamptz not null default now(),
  issued_by uuid references operator(operator_id)
);

create table material_return (
  material_return_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  item_id uuid not null references item(item_id),
  lot_no varchar(80),
  return_qty numeric(18,6) not null,
  returned_at timestamptz not null default now(),
  returned_by uuid references operator(operator_id)
);

create table production_report (
  production_report_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  operation_id uuid not null references operation(operation_id),
  machine_id uuid references machine(machine_id),
  operator_id uuid references operator(operator_id),
  report_type varchar(30) not null default 'NORMAL',
  good_qty numeric(18,6) not null default 0,
  scrap_qty numeric(18,6) not null default 0,
  rework_qty numeric(18,6) not null default 0,
  start_at timestamptz not null,
  end_at timestamptz not null,
  reported_at timestamptz not null default now()
);

create table labor_report (
  labor_report_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  operator_id uuid not null references operator(operator_id),
  labor_minutes numeric(18,2) not null,
  work_minutes numeric(18,2) not null,
  reported_at timestamptz not null default now()
);

create table time_log (
  time_log_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  operation_id uuid not null references operation(operation_id),
  event_type varchar(20) not null, -- START/PAUSE/RESUME/STOP
  event_reason_code varchar(50),
  event_at timestamptz not null default now(),
  event_by uuid references operator(operator_id)
);

-- ============ quality ============
create table inspection_result (
  inspection_result_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  inspection_plan_id uuid not null references inspection_plan(inspection_plan_id),
  inspection_item_id uuid not null references inspection_item(inspection_item_id),
  measured_value numeric(18,6),
  judgement varchar(20) not null, -- PASS/FAIL
  inspector_id uuid references operator(operator_id),
  inspected_at timestamptz not null default now()
);

create table ncr (
  ncr_id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_order(work_order_id),
  production_report_id uuid references production_report(production_report_id),
  defect_code varchar(50) not null,
  defect_qty numeric(18,6) not null,
  severity varchar(20) not null default 'MEDIUM',
  status varchar(30) not null default 'OPEN',
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table rework (
  rework_id uuid primary key default gen_random_uuid(),
  ncr_id uuid not null references ncr(ncr_id),
  work_order_id uuid not null references work_order(work_order_id),
  rework_qty numeric(18,6) not null,
  reason varchar(200),
  status varchar(30) not null default 'OPEN'
);

-- ============ equipment ============
create table machine_status (
  machine_status_id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references machine(machine_id),
  status varchar(30) not null, -- RUNNING/IDLE/STOPPED/MAINTENANCE/ERROR
  reason_code varchar(50),
  start_at timestamptz not null,
  end_at timestamptz
);

create table downtime_event (
  downtime_event_id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references machine(machine_id),
  work_order_id uuid references work_order(work_order_id),
  reason_code varchar(50) not null,
  start_at timestamptz not null,
  end_at timestamptz,
  duration_sec int,
  acknowledged_by uuid references operator(operator_id),
  closed_by uuid references operator(operator_id)
);

create table alarm_event (
  alarm_event_id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references machine(machine_id),
  alarm_code varchar(50) not null,
  severity varchar(20) not null,
  message text,
  event_at timestamptz not null default now(),
  cleared_at timestamptz
);

-- ============ traceability ============
create table lot (
  lot_id uuid primary key default gen_random_uuid(),
  lot_no varchar(80) not null unique,
  item_id uuid not null references item(item_id),
  lot_type varchar(20) not null, -- RAW/SFG/FG
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now()
);

create table serial (
  serial_id uuid primary key default gen_random_uuid(),
  serial_no varchar(100) not null unique,
  item_id uuid not null references item(item_id),
  lot_id uuid references lot(lot_id),
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now()
);

create table genealogy (
  genealogy_id uuid primary key default gen_random_uuid(),
  parent_lot_id uuid references lot(lot_id),
  child_lot_id uuid references lot(lot_id),
  parent_serial_id uuid references serial(serial_id),
  child_serial_id uuid references serial(serial_id),
  relation_type varchar(20) not null, -- CONSUMED/PRODUCED/REWORK
  qty numeric(18,6) not null,
  linked_at timestamptz not null default now()
);

-- ============ kpi ============
create table oee_fact (
  oee_fact_id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references plant(plant_id),
  work_center_id uuid references work_center(work_center_id),
  machine_id uuid references machine(machine_id),
  shift_code varchar(50),
  fact_date date not null,
  planned_time_sec int not null default 0,
  run_time_sec int not null default 0,
  stop_time_sec int not null default 0,
  total_qty numeric(18,6) not null default 0,
  good_qty numeric(18,6) not null default 0,
  scrap_qty numeric(18,6) not null default 0,
  availability numeric(10,4) not null default 0,
  performance numeric(10,4) not null default 0,
  quality numeric(10,4) not null default 0,
  oee numeric(10,4) not null default 0,
  unique (plant_id, machine_id, shift_code, fact_date)
);

create table shift_summary (
  shift_summary_id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references plant(plant_id),
  work_center_id uuid references work_center(work_center_id),
  shift_code varchar(50) not null,
  summary_date date not null,
  total_qty numeric(18,6) not null default 0,
  good_qty numeric(18,6) not null default 0,
  scrap_qty numeric(18,6) not null default 0,
  downtime_sec int not null default 0,
  oee numeric(10,4) not null default 0,
  summary_at timestamptz not null default now(),
  unique (plant_id, work_center_id, shift_code, summary_date)
);
```

이 DDL은 MES에서 핵심적으로 필요한 생산오더-작업지시-실적-품질-설비-추적성-OEE의 관계를 무결하게 담는 형태입니다.[^1][^4][^2]

## 프론트엔드 컴포넌트 구조도

```text
AppShell
├─ Auth
│  ├─ LoginPage
│  ├─ MFAChallenge
│  └─ RoleGuard
├─ Layout
│  ├─ TopBar
│  ├─ SideNav
│  ├─ Breadcrumbs
│  ├─ NotificationCenter
│  └─ PlantSelector
├─ Common Components
│  ├─ DataTable
│  ├─ SearchBar
│  ├─ FilterPanel
│  ├─ DateRangePicker
│  ├─ StatusBadge
│  ├─ MetricCard
│  ├─ KpiTile
│  ├─ Timeline
│  ├─ ModalForm
│  ├─ ConfirmDialog
│  ├─ DrawerPanel
│  ├─ TagList
│  └─ FileUploader

├─ Dashboard
│  ├─ OverviewDashboardPage
│  │  ├─ KpiSummaryRow
│  │  ├─ OeeGaugeCard
│  │  ├─ ProductionProgressCard
│  │  ├─ DowntimeAlertPanel
│  │  ├─ QualityTrendMiniChart
│  │  ├─ WipHeatmap
│  │  └─ ShiftComparisonCard
│  ├─ LineDashboardPage
│  │  ├─ LineStatusBoard
│  │  ├─ MachineStatusGrid
│  │  ├─ RunningOrdersPanel
│  │  ├─ DowntimeParetoChart
│  │  └─ OeeTrendChart
│  └─ MachineDetailPage
│     ├─ MachineHeader
│     ├─ StatusTimeline
│     ├─ AlarmFeed
│     ├─ DowntimeHistory
│     └─ EventStreamViewer

├─ Master Data
│  ├─ ItemListPage
│  ├─ ItemFormPage
│  ├─ BomTreePage
│  ├─ RoutingEditorPage
│  ├─ OperationEditorPage
│  ├─ WorkCenterPage
│  ├─ MachinePage
│  ├─ OperatorPage
│  ├─ SkillPage
│  ├─ InspectionPlanPage
│  └─ ReasonCodePage

├─ Planning
│  ├─ ProductionPlanPage
│  ├─ ProductionOrderListPage
│  ├─ ProductionOrderDetailPage
│  ├─ WorkOrderListPage
│  ├─ WorkOrderDetailPage
│  ├─ ReleaseQueuePage
│  └─ DispatchBoardPage

├─ Execution
│  ├─ WorkExecutionPage
│  │  ├─ OperationStepper
│  │  ├─ MaterialIssueScanner
│  │  ├─ QuantityEntryPanel
│  │  ├─ TimeLogControls
│  │  ├─ ScrapEntryForm
│  │  └─ ReworkEntryForm
│  ├─ ProductionReportPage
│  ├─ LaborReportPage
│  └─ TimeLogPage

├─ Quality
│  ├─ InspectionResultPage
│  ├─ NCRListPage
│  ├─ NCRDetailPage
│  ├─ HoldManagementPage
│  ├─ ReworkApprovalPage
│  └─ CAPALinkPage

├─ Equipment
│  ├─ EquipmentStatusPage
│  ├─ DowntimeEventPage
│  ├─ AlarmLogPage
│  ├─ MaintenanceRequestPage
│  └─ MachineHistoryPage

├─ Traceability
│  ├─ LotSearchPage
│  ├─ SerialSearchPage
│  ├─ GenealogyTreePage
│  ├─ MaterialToProductTracePage
│  └─ ShipmentTracePage

├─ Reports
│  ├─ OeeReportPage
│  ├─ ShiftSummaryPage
│  ├─ DowntimeAnalysisPage
│  ├─ QualityAnalysisPage
│  └─ ThroughputReportPage

└─ Admin
   ├─ UserManagementPage
   ├─ RoleManagementPage
   ├─ PlantAccessPage
   ├─ AuditLogPage
   ├─ IntegrationMonitorPage
   └─ SystemSettingsPage
```

이 구조는 MES의 운영 화면을 `대시보드 → 마스터데이터 → 계획 → 실행 → 품질 → 설비 → 추적성 → 리포트 → 관리자` 순으로 자연스럽게 나누는 형태입니다.[^1][^5][^6]

## 구현 순서

1. 위 DDL에서 `plant`, `item`, `routing`, `operation`, `production_order`, `work_order`부터 만든다.
2. `production_report`, `machine_status`, `downtime_event`를 붙여 실시간을 만든다.
3. `inspection_result`, `ncr`, `genealogy`, `oee_fact`를 추가해 분석을 완성한다.
4. 프론트는 `OverviewDashboardPage`, `WorkExecutionPage`, `WorkOrderDetailPage`, `MachineDetailPage`부터 시작한다.
5. 그 다음 `TraceabilityTree`, `NCR`, `DispatchBoard`를 붙인다.

원하시면 다음 답변에서 바로 **이 DDL을 기준으로 한 ERD Mermaid 코드**와 **React/Next.js 폴더 구조 + 컴포넌트 props 설계**까지 이어서 정리해드리겠습니다.
<span style="display:none">[^10][^11][^12][^7][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/1485437.html

[^2]: https://help.sap.com/docs/SAP_ERP/930f133a36a843318dc3347afe00a9d6/e8d2e9274ed5443e8c1cdcad2fcaf6b2.html

[^3]: https://www.linkedin.com/pulse/production-order-management-mes-kunal-wagh-5oyzf

[^4]: https://www.sap.com/resources/what-is-mes

[^5]: https://docs.aveva.com/bundle/model-driven-mes-7.0/page/1562760.html

[^6]: https://iamgroup.com.my/monitor-control/model-driven-mes/

[^7]: https://itnext.io/developing-a-manufacturing-execution-system-part-6-54b331e044e4

[^8]: https://mesure.es/en/orders-management-genealogy

[^9]: https://doc.aim.co.kr/wp-content/uploads/2025/05/MES_EN.pdf

[^10]: https://www.linkedin.com/posts/marwan-el-goumiri_databasedesign-postgresql-redis-activity-7353732691764121600-6m8N

[^11]: https://codeit.us/blog/mes-architecture

[^12]: https://www.reddit.com/r/dataengineering/comments/18u0o43/meserp_database_design_diagram_sample/

