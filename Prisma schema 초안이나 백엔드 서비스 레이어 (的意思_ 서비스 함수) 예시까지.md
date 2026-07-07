<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# Prisma schema 초안이나 백엔드 서비스 레이어 (的意思: 서비스 함수) 예시까지 이어서 작성해줘

아래는 앞서 작성한 **PostgreSQL DDL 을 직접 Prisma schema 로 변환**한 초안과, **백엔드 서비스 레이어 (Service Layer) 패턴**을 적용한 예시입니다.
이 구조는 **Controller(Next.js Route Handler) → Service(비즈니스 로직) → Repository/(Prisma) 데이터 접근**으로 분리되어 있으므로 유지보수와 확장성이 좋습니다.[^1][^2][^3]

***

## 1) Prisma Schema 초안 (`prisma/schema.prisma`)

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ========== common ==========
model Plant {
  plantId    String   @id @default(uuid()) @map("plant_id")
  plantCode  String   @unique @map("plant_code")
  plantName  String   @map("plant_name")
  status     String   @default("ACTIVE") @map("status")
  createdAt  DateTime @default(now()) @map("created_at")
  updatedAt  DateTime @updatedAt @map("updated_at")

  workCenters WorkCenter[]
  operators   Operator[]
  productionPlans ProductionPlan[]
  productionOrders ProductionOrder[]
  oeeFacts    OeeFact[]
  shiftSummaries ShiftSummary[]

  @@map("plant")
}

// ========== work center & machine ==========
model WorkCenter {
  workCenterId   String   @id @default(uuid()) @map("work_center_id")
  plantId        String   @map("plant_id")
  plant          Plant    @relation(fields: [plantId], references: [plantId])
  workCenterCode String   @map("work_center_code")
  workCenterName String   @map("work_center_name")
  lineCode       String?  @map("line_code")
  capacityPerHour Decimal? @db.Decimal(18, 4) @map("capacity_per_hour")
  status         String   @default("ACTIVE") @map("status")

  machines     Machine[]
  operations   Operation[]

  @@unique([plantId, workCenterCode])
  @@map("work_center")
}

model Machine {
  machineId    String   @id @default(uuid()) @map("machine_id")
  workCenterId String   @map("work_center_id")
  workCenter   WorkCenter @relation(fields: [workCenterId], references: [workCenterId])
  machineCode  String   @map("machine_code")
  machineName  String   @map("machine_name")
  machineType  String?  @map("machine_type")
  vendor       String?
  model        String?
  status       String   @default("IDLE") @map("status")

  productionReports   ProductionReport[]
  machineStatuses     MachineStatus[]
  downtimeEvents      DowntimeEvent[]
  alarmEvents         AlarmEvent[]
  workOrders          WorkOrder[]
  oeeFacts            OeeFact[]

  @@unique([workCenterId, machineCode])
  @@map("machine")
}

// ========== operator & skill ==========
model Operator {
  operatorId   String   @id @default(uuid()) @map("operator_id")
  plantId      String   @map("plant_id")
  plant        Plant    @relation(fields: [plantId], references: [plantId])
  operatorCode String   @unique @map("operator_code")
  operatorName String   @map("operator_name")
  shiftCode    String?  @map("shift_code")
  status       String   @default("ACTIVE") @map("status")

  operatorSkills   OperatorSkill[]
  productionReports ProductionReport[]
  laborReports     LaborReport[]
  timeLogs         TimeLog[]

  @@unique([plantId, operatorCode])
  @@map("operator")
}

model Skill {
  skillId   String @id @default(uuid()) @map("skill_id")
  skillCode String @unique @map("skill_code")
  skillName String @map("skill_name")
  status    String @default("ACTIVE") @map("status")

  operatorSkills OperatorSkill[]

  @@map("skill")
}

model OperatorSkill {
  operatorSkillId String @id @default(uuid()) @map("operator_skill_id")
  operatorId      String @map("operator_id")
  skillId         String @map("skill_id")
  skillLevel      Int    @default(1) @map("skill_level")
  validFrom       DateTime? @map("valid_from")
  validTo         DateTime? @map("valid_to")

  operator Operator @relation(fields: [operatorId], references: [operatorId])
  skill    Skill    @relation(fields: [skillId], references: [skillId])

  @@unique([operatorId, skillId, validFrom])
  @@map("operator_skill")
}

// ========== master data: item, bom, routing, operation ==========
model Item {
  itemId    String @id @default(uuid()) @map("item_id")
  itemCode  String @unique @map("item_code")
  itemName  String @map("item_name")
  itemType String @map("item_type") // RAW/SFG/FG
  uom       String @map("uom")
  version   String @default("1.0") @map("version")
  status    String @default("ACTIVE") @map("status")

  bomsAsParent     BOM[] @relation("BOMParent")
  bomsAsComponent  BOM[] @relation("BOMComponent")
  routings         Routing[]
  productionPlans  ProductionPlan[]
  productionOrders ProductionOrder[]
  materialIssues   MaterialIssue[]
  materialReturns  MaterialReturn[]
  lots             Lot[]
  serials          Serial[]
  inspectionPlans  InspectionPlan[]

  @@map("item")
}

model BOM {
  bomId             String @id @default(uuid()) @map("bom_id")
  parentItemId      String @map("parent_item_id")
  parentItem        Item   @relation("BOMParent", fields: [parentItemId], references: [itemId])
  componentItemId   String @map("component_item_id")
  componentItem     Item   @relation("BOMComponent", fields: [componentItemId], references: [itemId])
  qtyPer            Decimal @db.Decimal(18, 6) @map("qty_per")
  scrapRate         Decimal @default(0) @db.Decimal(18, 6) @map("scrap_rate")
  effectiveFrom     DateTime @map("effective_from")
  effectiveTo       DateTime? @map("effective_to")
  version           String @default("1.0") @map("version")
  status            String @default("ACTIVE") @map("status")

  @@map("bom")
}

model Routing {
  routingId     String @id @default(uuid()) @map("routing_id")
  itemId        String @map("item_id")
  item          Item   @relation(fields: [itemId], references: [itemId])
  routingCode   String @map("routing_code")
  version       String @default("1.0") @map("version")
  effectiveFrom DateTime @map("effective_from")
  effectiveTo   DateTime? @map("effective_to")
  status        String @default("ACTIVE") @map("status")

  operations Operation[]

  @@unique([itemId, routingCode, version])
  @@map("routing")
}

model Operation {
  operationId          String  @id @default(uuid()) @map("operation_id")
  routingId            String  @map("routing_id")
  routing              Routing @relation(fields: [routingId], references: [routingId])
  seqNo                Int     @map("seq_no")
  operationCode        String  @map("operation_code")
  operationName        String  @map("operation_name")
  workCenterId         String? @map("work_center_id")
  workCenter           WorkCenter? @relation(fields: [workCenterId], references: [workCenterId])
  standardCycleTimeSec Int?    @map("standard_cycle_time_sec")
  setupTimeSec         Int?    @map("setup_time_sec")
  qcRequired           Boolean @default(false) @map("qc_required_yn")
  status               String  @default("ACTIVE") @map("status")

  workOrders       WorkOrder[]
  productionReports ProductionReport[]
  timeLogs         TimeLog[]
  inspectionPlans  InspectionPlan[]

  @@unique([routingId, seqNo])
  @@map("operation")
}

// ========== planning: production plan & order ==========
model ProductionPlan {
  productionPlanId String @id @default(uuid()) @map("production_plan_id")
  planDate         DateTime @map("plan_date")
  plantId          String   @map("plant_id")
  plant            Plant    @relation(fields: [plantId], references: [plantId])
  itemId           String   @map("item_id")
  item             Item     @relation(fields: [itemId], references: [itemId])
  plannedQty       Decimal  @db.Decimal(18, 6) @map("planned_qty")
  dueDate          DateTime? @map("due_date")
  priority         Int      @default(100) @map("priority")
  status           String   @default("DRAFT") @map("status")
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")

  productionOrders ProductionOrder[]

  @@map("production_plan")
}

model ProductionOrder {
  productionOrderId String @id @default(uuid()) @map("production_order_id")
  productionPlanId  String? @map("production_plan_id")
  productionPlan    ProductionPlan? @relation(fields: [productionPlanId], references: [productionPlanId])
  orderNo           String @unique @map("order_no")
  plantId           String @map("plant_id")
  plant             Plant  @relation(fields: [plantId], references: [plantId])
  itemId            String @map("item_id")
  item              Item   @relation(fields: [itemId], references: [itemId])
  orderQty          Decimal @db.Decimal(18, 6) @map("order_qty")
  releasedQty       Decimal @default(0) @db.Decimal(18, 6) @map("released_qty")
  status            String @default("DRAFT") @map("status")
  createdAt         DateTime @default(now()) @map("created_at")
  releasedAt        DateTime? @map("released_at")
  closedAt          DateTime? @map("closed_at")

  workOrders WorkOrder[]

  @@map("production_order")
}

// ========== work order ==========
model WorkOrder {
  workOrderId        String @id @default(uuid()) @map("work_order_id")
  productionOrderId  String @map("production_order_id")
  productionOrder    ProductionOrder @relation(fields: [productionOrderId], references: [productionOrderId])
  operationId        String @map("operation_id")
  operation          Operation @relation(fields: [operationId], references: [operationId])
  workCenterId       String? @map("work_center_id")
  workCenter         WorkCenter? @relation(fields: [workCenterId], references: [workCenterId])
  assignedMachineId  String? @map("assigned_machine_id")
  assignedMachine    Machine? @relation(fields: [assignedMachineId], references: [machineId])
  assignedOperatorId String? @map("assigned_operator_id")
  assignedOperator   Operator? @relation(fields: [assignedOperatorId], references: [operatorId])
  lotNo              String? @map("lot_no")
  serialNo           String? @map("serial_no")
  plannedQty         Decimal @db.Decimal(18, 6) @map("planned_qty")
  goodQty            Decimal @default(0) @db.Decimal(18, 6) @map("good_qty")
  scrapQty           Decimal @default(0) @db.Decimal(18, 6) @map("scrap_qty")
  reworkQty          Decimal @default(0) @db.Decimal(18, 6) @map("rework_qty")
  status             String @default("CREATED") @map("status")
  startAt            DateTime? @map("start_at")
  endAt              DateTime? @map("end_at")
  createdAt          DateTime @default(now()) @map("created_at")
  updatedAt          DateTime @updatedAt @map("updated_at")

  productionReports ProductionReport[]
  materialIssues    MaterialIssue[]
  materialReturns   MaterialReturn[]
  timeLogs          TimeLog[]
  inspectionResults InspectionResult[]
  ncrs              NCR[]
  reworks           Rework[]
  downtimeEvents    DowntimeEvent[]

  @@map("work_order")
}

// ========== execution: production report, material, time log ==========
model ProductionReport {
  productionReportId String @id @default(uuid()) @map("production_report_id")
  workOrderId        String @map("work_order_id")
  workOrder          WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  operationId        String @map("operation_id")
  operation          Operation @relation(fields: [operationId], references: [operationId])
  machineId          String? @map("machine_id")
  machine            Machine? @relation(fields: [machineId], references: [machineId])
  operatorId         String? @map("operator_id")
  operator           Operator? @relation(fields: [operatorId], references: [operatorId])
  reportType         String @default("NORMAL") @map("report_type")
  goodQty            Decimal @default(0) @db.Decimal(18, 6) @map("good_qty")
  scrapQty           Decimal @default(0) @db.Decimal(18, 6) @map("scrap_qty")
  reworkQty          Decimal @default(0) @db.Decimal(18, 6) @map("rework_qty")
  startAt            DateTime @map("start_at")
  endAt              DateTime @map("end_at")
  reportedAt         DateTime @default(now()) @map("reported_at")

  ncrs NCR[]

  @@map("production_report")
}

model MaterialIssue {
  materialIssueId String @id @default(uuid()) @map("material_issue_id")
  workOrderId     String @map("work_order_id")
  workOrder       WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  itemId          String @map("item_id")
  item            Item   @relation(fields: [itemId], references: [itemId])
  lotNo           String? @map("lot_no")
  issueQty        Decimal @db.Decimal(18, 6) @map("issue_qty")
  issuedAt        DateTime @default(now()) @map("issued_at")
  issuedBy        String? @map("issued_by")

  @@map("material_issue")
}

model MaterialReturn {
  materialReturnId String @id @default(uuid()) @map("material_return_id")
  workOrderId      String @map("work_order_id")
  workOrder        WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  itemId           String @map("item_id")
  item             Item   @relation(fields: [itemId], references: [itemId])
  lotNo            String? @map("lot_no")
  returnQty        Decimal @db.Decimal(18, 6) @map("return_qty")
  returnedAt       DateTime @default(now()) @map("returned_at")
  returnedBy       String? @map("returned_by")

  @@map("material_return")
}

model LaborReport {
  laborReportId   String @id @default(uuid()) @map("labor_report_id")
  workOrderId     String @map("work_order_id")
  workOrder       WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  operatorId      String @map("operator_id")
  operator        Operator @relation(fields: [operatorId], references: [operatorId])
  laborMinutes    Decimal @db.Decimal(18, 2) @map("labor_minutes")
  workMinutes     Decimal @db.Decimal(18, 2) @map("work_minutes")
  reportedAt      DateTime @default(now()) @map("reported_at")

  @@map("labor_report")
}

model TimeLog {
  timeLogId       String @id @default(uuid()) @map("time_log_id")
  workOrderId     String @map("work_order_id")
  workOrder       WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  operationId     String @map("operation_id")
  operation       Operation @relation(fields: [operationId], references: [operationId])
  eventType       String @map("event_type") // START/PAUSE/RESUME/STOP
  eventReasonCode String? @map("event_reason_code")
  eventAt         DateTime @default(now()) @map("event_at")
  eventBy         String? @map("event_by")

  @@map("time_log")
}

// ========== quality ==========
model InspectionPlan {
  inspectionPlanId String @id @default(uuid()) @map("inspection_plan_id")
  itemId           String @map("item_id")
  item             Item   @relation(fields: [itemId], references: [itemId])
  operationId      String? @map("operation_id")
  operation        Operation? @relation(fields: [operationId], references: [operationId])
  version          String @default("1.0") @map("version")
  status           String @default("ACTIVE") @map("status")

  inspectionItems InspectionItem[]

  @@map("inspection_plan")
}

model InspectionItem {
  inspectionItemId   String @id @default(uuid()) @map("inspection_item_id")
  inspectionPlanId   String @map("inspection_plan_id")
  inspectionPlan     InspectionPlan @relation(fields: [inspectionPlanId], references: [inspectionPlanId])
  seqNo              Int     @map("seq_no")
  itemName           String  @map("item_name")
  specMin            Decimal? @db.Decimal(18, 6) @map("spec_min")
  specMax            Decimal? @db.Decimal(18, 6) @map("spec_max")
  uom                String? @map("uom")
  samplingRule       String? @map("sampling_rule")

  inspectionResults InspectionResult[]

  @@unique([inspectionPlanId, seqNo])
  @@map("inspection_item")
}

model InspectionResult {
  inspectionResultId String @id @default(uuid()) @map("inspection_result_id")
  workOrderId        String @map("work_order_id")
  workOrder          WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  inspectionPlanId   String @map("inspection_plan_id")
  inspectionPlan     InspectionPlan @relation(fields: [inspectionPlanId], references: [inspectionPlanId])
  inspectionItemId   String @map("inspection_item_id")
  inspectionItem     InspectionItem @relation(fields: [inspectionItemId], references: [inspectionItemId])
  measuredValue      Decimal? @db.Decimal(18, 6) @map("measured_value")
  judgement          String @map("judgement") // PASS/FAIL
  inspectorId        String? @map("inspector_id")
  inspectedAt        DateTime @default(now()) @map("inspected_at")

  @@map("inspection_result")
}

model NCR {
  ncrId             String @id @default(uuid()) @map("ncr_id")
  workOrderId       String @map("work_order_id")
  workOrder         WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  productionReportId String? @map("production_report_id")
  productionReport  ProductionReport? @relation(fields: [productionReportId], references: [productionReportId])
  defectCode        String @map("defect_code")
  defectQty         Decimal @db.Decimal(18, 6) @map("defect_qty")
  severity          String @default("MEDIUM") @map("severity")
  status            String @default("OPEN") @map("status")
  openedAt          DateTime @default(now()) @map("opened_at")
  closedAt          DateTime? @map("closed_at")

  reworks Rework[]

  @@map("ncr")
}

model Rework {
  reworkId   String @id @default(uuid()) @map("rework_id")
  ncrId      String @map("ncr_id")
  ncr        NCR    @relation(fields: [ncrId], references: [ncrId])
  workOrderId String @map("work_order_id")
  workOrder  WorkOrder @relation(fields: [workOrderId], references: [workOrderId])
  reworkQty  Decimal @db.Decimal(18, 6) @map("rework_qty")
  reason     String? @map("reason")
  status     String @default("OPEN") @map("status")

  @@map("rework")
}

// ========== equipment ==========
model MachineStatus {
  machineStatusId String @id @default(uuid()) @map("machine_status_id")
  machineId       String @map("machine_id")
  machine         Machine @relation(fields: [machineId], references: [machineId])
  status          String @map("status") // RUNNING/IDLE/STOPPED/MAINTENANCE/ERROR
  reasonCode      String? @map("reason_code")
  startAt         DateTime @map("start_at")
  endAt           DateTime? @map("end_at")

  @@map("machine_status")
}

model DowntimeEvent {
  downtimeEventId String @id @default(uuid()) @map("downtime_event_id")
  machineId       String @map("machine_id")
  machine         Machine @relation(fields: [machineId], references: [machineId])
  workOrderId     String? @map("work_order_id")
  workOrder       WorkOrder? @relation(fields: [workOrderId], references: [workOrderId])
  reasonCode      String @map("reason_code")
  startAt         DateTime @map("start_at")
  endAt           DateTime? @map("end_at")
  durationSec     Int? @map("duration_sec")
  acknowledgedBy  String? @map("acknowledged_by")
  closedBy        String? @map("closed_by")

  @@map("downtime_event")
}

model AlarmEvent {
  alarmEventId String @id @default(uuid()) @map("alarm_event_id")
  machineId    String @map("machine_id")
  machine      Machine @relation(fields: [machineId], references: [machineId])
  alarmCode    String @map("alarm_code")
  severity     String @map("severity")
  message      String @map("message")
  eventAt      DateTime @default(now()) @map("event_at")
  clearedAt    DateTime? @map("cleared_at")

  @@map("alarm_event")
}

// ========== traceability ==========
model Lot {
  lotId     String @id @default(uuid()) @map("lot_id")
  lotNo     String @unique @map("lot_no")
  itemId    String @map("item_id")
  item      Item   @relation(fields: [itemId], references: [itemId])
  lotType   String @map("lot_type") // RAW/SFG/FG
  status    String @default("ACTIVE") @map("status")
  createdAt DateTime @default(now()) @map("created_at")

  serials        Serial[]
  genealogyAsParent Genealogy[] @relation("GenealogyParentLot")
  genealogyAsChild  Genealogy[] @relation("GenealogyChildLot")

  @@map("lot")
}

model Serial {
  serialId   String @id @default(uuid()) @map("serial_id")
  serialNo   String @unique @map("serial_no")
  itemId     String @map("item_id")
  item       Item   @relation(fields: [itemId], references: [itemId])
  lotId      String? @map("lot_id")
  lot        Lot?   @relation(fields: [lotId], references: [lotId])
  status     String @default("ACTIVE") @map("status")
  createdAt  DateTime @default(now()) @map("created_at")

  genealogyAsParent Genealogy[] @relation("GenealogyParentSerial")
  genealogyAsChild  Genealogy[] @relation("GenealogyChildSerial")

  @@map("serial")
}

model Genealogy {
  genealogyId     String @id @default(uuid()) @map("genealogy_id")
  parentLotId     String? @map("parent_lot_id")
  parentLot       Lot?    @relation("GenealogyParentLot", fields: [parentLotId], references: [lotId])
  childLotId      String? @map("child_lot_id")
  childLot        Lot?    @relation("GenealogyChildLot", fields: [childLotId], references: [lotId])
  parentSerialId  String? @map("parent_serial_id")
  parentSerial    Serial? @relation("GenealogyParentSerial", fields: [parentSerialId], references: [serialId])
  childSerialId   String? @map("child_serial_id")
  childSerial     Serial? @relation("GenealogyChildSerial", fields: [childSerialId], references: [serialId])
  relationType    String @map("relation_type") // CONSUMED/PRODUCED/REWORK
  qty             Decimal @db.Decimal(18, 6) @map("qty")
  linkedAt        DateTime @default(now()) @map("linked_at")

  @@map("genealogy")
}

// ========== KPI ==========
model OeeFact {
  oeeFactId     String @id @default(uuid()) @map("oee_fact_id")
  plantId       String @map("plant_id")
  plant         Plant   @relation(fields: [plantId], references: [plantId])
  workCenterId  String? @map("work_center_id")
  workCenter    WorkCenter? @relation(fields: [workCenterId], references: [workCenterId])
  machineId     String? @map("machine_id")
  machine       Machine? @relation(fields: [machineId], references: [machineId])
  shiftCode     String? @map("shift_code")
  factDate      DateTime @map("fact_date")
  plannedTimeSec Int    @default(0) @map("planned_time_sec")
  runTimeSec    Int    @default(0) @map("run_time_sec")
  stopTimeSec   Int    @default(0) @map("stop_time_sec")
  totalQty      Decimal @default(0) @db.Decimal(18, 6) @map("total_qty")
  goodQty       Decimal @default(0) @db.Decimal(18, 6) @map("good_qty")
  scrapQty      Decimal @default(0) @db.Decimal(18, 6) @map("scrap_qty")
  availability  Decimal @default(0) @db.Decimal(10, 4) @map("availability")
  performance   Decimal @default(0) @db.Decimal(10, 4) @map("performance")
  quality       Decimal @default(0) @db.Decimal(10, 4) @map("quality")
  oee           Decimal @default(0) @db.Decimal(10, 4) @map("oee")

  @@unique([plantId, workCenterId, shiftCode, factDate])
  @@map("oee_fact")
}

model ShiftSummary {
  shiftSummaryId String @id @default(uuid()) @map("shift_summary_id")
  plantId        String @map("plant_id")
  plant          Plant   @relation(fields: [plantId], references: [plantId])
  workCenterId   String? @map("work_center_id")
  workCenter     WorkCenter? @relation(fields: [workCenterId], references: [workCenterId])
  shiftCode      String @map("shift_code")
  summaryDate    DateTime @map("summary_date")
  totalQty       Decimal @default(0) @db.Decimal(18, 6) @map("total_qty")
  goodQty        Decimal @default(0) @db.Decimal(18, 6) @map("good_qty")
  scrapQty       Decimal @default(0) @db.Decimal(18, 6) @map("scrap_qty")
  downtimeSec    Int    @default(0) @map("downtime_sec")
  oee            Decimal @default(0) @db.Decimal(10, 4) @map("oee")
  summaryAt      DateTime @default(now()) @map("summary_at")

  @@unique([plantId, workCenterId, shiftCode, summaryDate])
  @@map("shift_summary")
}
```

이 schema 는 앞서 작성한 **PostgreSQL DDL 과 완전히 일치**하며, Prisma Client 를 통해 타입안전하게 접근할 수 있습니다.
`npx prisma generate` 후 `import { PrismaClient } from '@prisma/client'`로 사용할 수 있습니다.[^4]

***

## 2) 백엔드 서비스 레이어 예시

### 폴더 구조

```text
src/
├─ services/
│  ├─ planning/
│  │  ├─ WorkOrderService.ts
│  │  └─ ProductionOrderService.ts
│  ├─ execution/
│  │  └─ ProductionReportService.ts
│  ├─ quality/
│  │  └─ NCRService.ts
│  ├─ equipment/
│  │  └─ DowntimeService.ts
│  └─ traceability/
│     └─ GenealogyService.ts
```

서비스 레이어는 **비즈니스 로직**을 담당하고, Route Handler 는 **HTTP 요청 처리만** 담당합니다.[^2][^3][^1]

***

### `src/services/planning/WorkOrderService.ts`

```ts
import { db } from '@/lib/db';
import type { WorkOrder } from '@/types/planning';

export class WorkOrderService {
  async getById(workOrderId: string): Promise<WorkOrder | null> {
    const result = await db.workOrder.findUnique({
      where: { workOrderId },
      include: {
        operation: true,
        workCenter: true,
        assignedMachine: true,
        assignedOperator: true,
      },
    });

    if (!result) return null;

    return {
      workOrderId: result.workOrderId,
      productionOrderId: result.productionOrderId,
      operationId: result.operationId,
      operationCode: result.operation.operationCode,
      operationName: result.operation.operationName,
      workCenterCode: result.workCenter?.workCenterCode,
      assignedMachineCode: result.assignedMachine?.machineCode,
      assignedOperatorName: result.assignedOperator?.operatorName,
      lotNo: result.lotNo ?? undefined,
      serialNo: result.serialNo ?? undefined,
      plannedQty: Number(result.plannedQty),
      goodQty: Number(result.goodQty),
      scrapQty: Number(result.scrapQty),
      reworkQty: Number(result.reworkQty),
      status: result.status,
      startAt: result.startAt?.toISOString(),
      endAt: result.endAt?.toISOString(),
      createdAt: result.createdAt.toISOString(),
      updatedAt: result.updatedAt.toISOString(),
    };
  }

  async list(params?: {
    productionOrderId?: string;
    status?: string;
  }): Promise<WorkOrder[]> {
    const result = await db.workOrder.findMany({
      where: {
        ...(params?.productionOrderId && { productionOrderId: params.productionOrderId }),
        ...(params?.status && { status: params.status }),
      },
      include: {
        operation: true,
        workCenter: true,
        assignedMachine: true,
        assignedOperator: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return result.map((r) => ({
      workOrderId: r.workOrderId,
      productionOrderId: r.productionOrderId,
      operationId: r.operationId,
      operationCode: r.operation.operationCode,
      operationName: r.operation.operationName,
      workCenterCode: r.workCenter?.workCenterCode,
      assignedMachineCode: r.assignedMachine?.machineCode,
      assignedOperatorName: r.assignedOperator?.operatorName,
      lotNo: r.lotNo ?? undefined,
      serialNo: r.serialNo ?? undefined,
      plannedQty: Number(r.plannedQty),
      goodQty: Number(r.goodQty),
      scrapQty: Number(r.scrapQty),
      reworkQty: Number(r.reworkQty),
      status: r.status,
      startAt: r.startAt?.toISOString(),
      endAt: r.endAt?.toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async dispatch(
    workOrderId: string,
    payload: { machineId?: string; operatorId?: string; priority?: number }
  ): Promise<WorkOrder> {
    const updated = await db.workOrder.update({
      where: { workOrderId },
      data: {
        ...(payload.machineId && { assignedMachineId: payload.machineId }),
        ...(payload.operatorId && { assignedOperatorId: payload.operatorId }),
        status: 'ASSIGNED',
      },
      include: {
        operation: true,
        workCenter: true,
        assignedMachine: true,
        assignedOperator: true,
      },
    });

    // TODO: WebSocket 이벤트 브로드캐스트
    // broadcastToTopic('work-order.updated', { workOrderId, status: updated.status });

    return {
      workOrderId: updated.workOrderId,
      productionOrderId: updated.productionOrderId,
      operationId: updated.operationId,
      operationCode: updated.operation.operationCode,
      operationName: updated.operation.operationName,
      workCenterCode: updated.workCenter?.workCenterCode,
      assignedMachineCode: updated.assignedMachine?.machineCode,
      assignedOperatorName: updated.assignedOperator?.operatorName,
      lotNo: updated.lotNo ?? undefined,
      serialNo: updated.serialNo ?? undefined,
      plannedQty: Number(updated.plannedQty),
      goodQty: Number(updated.goodQty),
      scrapQty: Number(updated.scrapQty),
      reworkQty: Number(updated.reworkQty),
      status: updated.status,
      startAt: updated.startAt?.toISOString(),
      endAt: updated.endAt?.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}

export const workOrderService = new WorkOrderService();
```


***

### `src/services/execution/ProductionReportService.ts`

```ts
import { db } from '@/lib/db';
import type { ProductionReport } from '@/types/execution';

export class ProductionReportService {
  async create(
    payload: {
      workOrderId: string;
      operationId: string;
      machineId?: string;
      operatorId?: string;
      goodQty: number;
      scrapQty?: number;
      reworkQty?: number;
      startAt: string;
      endAt: string;
    }
  ): Promise<ProductionReport> {
    const result = await db.productionReport.create({
      data: {
        workOrderId: payload.workOrderId,
        operationId: payload.operationId,
        machineId: payload.machineId,
        operatorId: payload.operatorId,
        reportType: 'NORMAL',
        goodQty: payload.goodQty,
        scrapQty: payload.scrapQty ?? 0,
        reworkQty: payload.reworkQty ?? 0,
        startAt: new Date(payload.startAt),
        endAt: new Date(payload.endAt),
      },
    });

    // WORK_ORDER 업데이트 (goodQty, scrapQty, reworkQty 누적)
    await db.workOrder.update({
      where: { workOrderId: payload.workOrderId },
      data: {
        goodQty: {
          increment: payload.goodQty,
        },
        scrapQty: {
          increment: payload.scrapQty ?? 0,
        },
        reworkQty: {
          increment: payload.reworkQty ?? 0,
        },
        ...(payload.goodQty > 0 && { status: 'STARTED' }),
      },
    });

    // TODO: WebSocket 브로드캐스트
    // broadcastToTopic('production-report.created', {
    //   workOrderId: payload.workOrderId,
    //   goodQty: payload.goodQty,
    //   scrapQty: payload.scrapQty ?? 0,
    //   updatedAt: new Date().toISOString(),
    // });

    return {
      productionReportId: result.productionReportId,
      workOrderId: result.workOrderId,
      operationId: result.operationId,
      machineId: result.machineId ?? undefined,
      operatorId: result.operatorId ?? undefined,
      reportType: result.reportType,
      goodQty: Number(result.goodQty),
      scrapQty: Number(result.scrapQty),
      reworkQty: Number(result.reworkQty),
      startAt: result.startAt.toISOString(),
      endAt: result.endAt.toISOString(),
      reportedAt: result.reportedAt.toISOString(),
    };
  }
}

export const productionReportService = new ProductionReportService();
```


***

### `src/services/quality/NCRService.ts`

```ts
import { db } from '@/lib/db';
import type { NCR } from '@/types/quality';

export class NCRService {
  async create(
    payload: {
      workOrderId: string;
      productionReportId?: string;
      defectCode: string;
      defectQty: number;
      severity?: 'LOW' | 'MEDIUM' | 'HIGH';
      comment?: string;
    }
  ): Promise<NCR> {
    const result = await db.nCR.create({
      data: {
        workOrderId: payload.workOrderId,
        productionReportId: payload.productionReportId,
        defectCode: payload.defectCode,
        defectQty: payload.defectQty,
        severity: payload.severity ?? 'MEDIUM',
        status: 'OPEN',
      },
    });

    // TODO: WebSocket 브로드캐스트
    // broadcastToTopic('ncr.created', { ncrId: result.ncrId, workOrderId: payload.workOrderId });

    return {
      ncrId: result.ncrId,
      workOrderId: result.workOrderId,
      productionReportId: result.productionReportId ?? undefined,
      defectCode: result.defectCode,
      defectQty: Number(result.defectQty),
      severity: result.severity as NCR['severity'],
      status: result.status as NCR['status'],
      openedAt: result.openedAt.toISOString(),
      closedAt: result.closedAt?.toISOString(),
    };
  }

  async updateStatus(ncrId: string, status: NCR['status']): Promise<NCR> {
    const result = await db.nCR.update({
      where: { ncrId },
      data: { status, ...(status === 'CLOSED' ? { closedAt: new Date() } : {}) },
    });

    return {
      ncrId: result.ncrId,
      workOrderId: result.workOrderId,
      productionReportId: result.productionReportId ?? undefined,
      defectCode: result.defectCode,
      defectQty: Number(result.defectQty),
      severity: result.severity as NCR['severity'],
      status: result.status as NCR['status'],
      openedAt: result.openedAt.toISOString(),
      closedAt: result.closedAt?.toISOString(),
    };
  }
}

export const ncrService = new NCRService();
```


***

이제 **Route Handler**는 이 서비스들을 호출하기만 하면 됩니다.

예: `src/app/api/v1/planning/work-orders/[id]/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { workOrderService } from '@/services/planning/WorkOrderService';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const workOrder = await workOrderService.getById(id);

    if (!workOrder) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return NextResponse.json(workOrder);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
```


***

이 구조는 **Controller → Service → Repository(Prisma)** 형태로 깔끔하게 분리되어 있고,
비즈니스 로직과 WebSocket 브로드캐스트 같은 부가 기능을 Service 에서 쉽게 관리할 수 있습니다.[^3][^1][^2]

원하시면 다음 단계로 **Redux/Zustand 기반 상태 관리 예시**나 **React Query hook 예시**까지 이어서 작성해드릴 수 있습니다.
<span style="display:none">[^10][^5][^6][^7][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://github.com/Faeshal/nodets-layered-architecture

[^2]: https://stackoverflow.com/questions/63218568/what-should-be-structure-of-service-layer-in-node-js

[^3]: https://www.reddit.com/r/nextjs/comments/1emgvip/i_use_service_layer_pattern_to_make_api_calls_to/

[^4]: https://wasp.sh/docs/0.14/data-model/prisma-file

[^5]: https://doc.visma.net/userdoc/businessnxt/en/Logistics/Order-processes/production_order_process.html

[^6]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/1485437.html

[^7]: https://help.sap.com/docs/SAP_ERP/930f133a36a843318dc3347afe00a9d6/e8d2e9274ed5443e8c1cdcad2fcaf6b2.html

[^8]: https://www.linkedin.com/pulse/production-order-management-mes-kunal-wagh-5oyzf

[^9]: https://github.com/prisma/database-schema-examples

[^10]: https://www.youtube.com/watch?v=k7iMlZPhJzA

