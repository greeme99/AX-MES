# AX-MES-Portal — 구현 현황 · 화면 매핑 · API 인덱스 (On-Demand)

> 이 문서는 `AX-MES/CLAUDE.md`에서 분리된 온디맨드 참조 문서다. 상세 스펙 조회가 필요할 때만 읽는다.

## 구현 현황 요약
- **Step 1 MVP (완료)**: Prisma 기본 스키마, Item/WorkCenter/Machine/WorkOrder/Operation/KPI/Operator/Inspection 모듈, KPI WebSocket(`/kpi`), 핵심 운영 화면, 공통 UI, ScreenRouter.
- **Step 2 (완료, `prisma db push` 필요)**: Inspection 모듈·화면, LOT Traceability, AlarmModule + WebSocket(`alarm:new`/`alarm:count`), NcrModule·화면, MaterialInputModule·화면.
- **Step 3-A~F (완료, `prisma db push` 필요)**: Maintenance(PM/BM), RBAC(Role 6종 자동 시드 + User), JWT + NextAuth, Document/SOP 첨부(multer), 모바일/터치 UI.
- **Step 3-G~I (완료)**: 생산계획·Tact Time·실적분석, 물류·출하 관리(Shipment/LogisticsMove), BOM/Routing 제조설계 기준정보, 수요예측(DemandForecastScreen).
- **Step 4-A (완료)**: Python FastAPI AI 품질예측(`api-ai/main.py`, :8000, 미기동 시 시뮬레이션 fallback) + NestJS AiModule 프록시 + AiQualityScreen.
- **Phase A (완료, `prisma db push` 필요)**: InventoryStock/StockMovement/Wip/Alert/AuditLog, `AuditInterceptor` 전역 자동 적재, Alarm DB 이중화.
- **Phase B (완료, `prisma db push` 필요)**: ProductionOrder(`erpOrderNo` 멱등키), IntegrationModule(ERP Sync), MachineEvent 수신(`POST /machines/events`).
- **예정**: Phase C(메뉴권한 매트릭스·Auth refresh/me), Phase D(AI predictions 반영), Step 4(AI 스케줄 최적화·OPC UA/SCADA·멀티사이트).

## 메뉴 → 화면 매핑 (ScreenRouter)

| item.id | 화면 | 파일 |
|---|---|---|
| `mes-wo-001` | 작업지시 관리 | `WorkOrderScreen.tsx` |
| `mes-op-001` | 공정실적 입력 | `OperationScreen.tsx` |
| `mes-db-001` | 생산현황 대시보드 | `ProductionDashboard.tsx` |
| `mes-mc-001` | 설비 현황판 | `MachineScreen.tsx` |
| `mes-item-001` / `design-001` | 품목 마스터 | `ItemScreen.tsx` |
| `mes-wc-001` | 작업장 관리 | `WorkCenterScreen.tsx` |
| `mes-op-wc-001` | 작업자 관리 | `OperatorScreen.tsx` |
| `mfgq-001` / `mfgq-002` | 품질검사 / 공정품질 | `QualityInspectionScreen.tsx` |
| `eqp-040` | LOT 계보 추적 | `TraceabilityScreen.tsx` |
| `mes-alarm-001` | 알람 & 예외 현황 | `AlarmScreen.tsx` |
| `mes-ncr-001` / `mfgq-ncr-001` | NCR / 부적합 관리 | `NcrScreen.tsx` |
| `mes-mat-001` | 자재투입 관리 | `MaterialInputScreen.tsx` |
| `eqp-002` / `mes-pm-001` | 유지보수 관리 (PM/BM) | `MaintenanceScreen.tsx` |
| `sys-user-001` / `sys-role-001` | 사용자 & 권한 관리 | `UserManagementScreen.tsx` |
| `sys-doc-001` / `mes-doc-001` | 문서 관리 | `DocumentScreen.tsx` |
| `ai-quality-001` | AI 품질예측 대시보드 | `AiQualityScreen.tsx` |
| `prod-010` | 생산계획 조회 | `ProductionPlanScreen.tsx` |
| `prod-020` / `prod-021` | Tact Time 관리 / 분석 | `TactTimeScreen.tsx` |
| `prod-030` | 실적분석 | `ProductionAnalysisScreen.tsx` |
| `log-030/031/040/041/045` | 출하 관리 | `ShipmentScreen.tsx` |
| `log-010` / `log-011` | 이동지시 / 입출고 | `LogisticsMoveScreen.tsx` |
| `design-002` | BOM 설계 | `BomDesignScreen.tsx` |
| `design-003` / `design-004` | 공정 기준정보 / 작업표준 | `ProcessStandardScreen.tsx` |
| `scm-fc-001` | 수요예측 분석 | `DemandForecastScreen.tsx` |
| `log-060` | 재고/WIP 현황 | `InventoryScreen.tsx` |
| `scm-ord-001` / `scm-ord-002` | 생산오더 / 수주 관리 | `ProductionOrderScreen.tsx` |

새 화면 추가: `screens/NewScreen.tsx` 생성 → `ScreenRouter.tsx` `SCREEN_MAP` 등록 → `data/menu-data.ts` 메뉴 추가.

## API 엔드포인트 요약 (Swagger: `http://localhost:4000/api/docs`)

- **마스터**: `/api/items`, `/api/work-centers`, `/api/operators`, `/api/boms`, `/api/routings`
- **생산·공정**: `/api/work-orders`(+`lot/search`, `lot/trace/:lotNo`), `/api/operations`, `/api/production-orders`
- **설비·보전**: `/api/machines`(+`events`), `/api/maintenance`
- **품질·자재**: `/api/inspections`, `/api/ncrs`, `/api/material-inputs`, `/api/inventory`(`stocks`, `wip`, `movements`, `summary`)
- **물류·연계**: `/api/shipments`(+`moves`), `/api/integration/erp/{orders,items}/sync`
- **알람·KPI·AI**: `/api/alarms`, `/api/alerts`, `/api/kpi/*`, `ws://localhost:4000/kpi`, `api-ai:8000/predict/quality/*`
- **인증·문서·감사**: `/api/auth/{setup/status,setup,login}`, `/api/users`, `/api/roles`, `/api/documents`, `/api/audit-logs`
