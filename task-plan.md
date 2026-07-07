# task-plan.md — 명세서 v2 기반 보완 작업 (Gap 해소)
> 작성: planner agent | 2026-07-07
> 근거 문서: MES_개발명세서_v2.md, MES_DB_ERD_테이블상세정의서.md, MES_API_명세_상세본.md

---

## 갭 분석 요약 (명세서 vs 현재 구현)

| # | 명세서 요구 | 현재 상태 | 갭 등급 |
|---|------------|----------|--------|
| G1 | TB_INVENTORY_STOCK / TB_WIP + `/api/inventory/*` (FE-06 재고/WIP 화면) | 없음 (MaterialInput은 투입 기록만) | **P1 신규** |
| G2 | TB_ALERT 영속화 (OPEN/ACK/CLOSED 상태머신, DB 저장) | AlarmModule 인메모리 (재기동 시 소실) | **P1 보완** |
| G3 | TB_AUDIT_LOG — 모든 생성/수정 API 감사로그 적재 | 없음 | **P1 신규** |
| G4 | TB_PRODUCTION_ORDER (ERP 오더 ↔ WO 1:N) + ERP Sync API | 없음 (WorkOrder 단독) | **P2 신규** |
| G5 | `POST /api/equipment/events` 설비 이벤트 수신 (TB_EQUIPMENT_EVENT, raw_payload) | MachineStatusLog는 내부 상태변경만 | **P2 신규** |
| G6 | TB_MENU_PERMISSIONS 메뉴 권한 매트릭스 (can_view/edit/approve) + `PUT /api/admin/roles/:code/menus` | Role.permissions[] 문자열 배열 | **P3 보완** |
| G7 | Auth 보완: refresh token, `GET /auth/me`, logout, last_login_at | login만 (8h 단일 토큰) | **P3 보완** |
| G8 | 역할 8종 (operator/supervisor/planner/quality/maintenance/inventory/manager/admin) | 6종 (SUPERVISOR, PLANNER, INVENTORY 없음) | **P3 보완** |
| G9 | `POST /api/integration/ai/predictions` AI 예측 결과 수신·반영 | AI 조회 프록시만 (Step 4-A) | P4 |
| G10 | Hermes §12: DECISION_LOG.md, LESSONS.md 프로젝트 파일 | hermes-cowork/ 있음, DECISION_LOG/LESSONS 없음 | **P1 즉시** |

이미 충족: Auth+JWT+RBAC 기본, 대시보드 KPI/WebSocket, WO/실적, 품질검사, 설비 상태, NCR, 유지보수, 문서, 출하/물류, BOM/Routing, AI 품질예측 화면.

---

## Phase A (P1) — 이번 승인 범위

### 기능 목표
1. **재고/WIP 모듈** — 재고 조회, WIP 추적, 입출고 등록, 부족 자재 경고 (FE-06)
2. **알람 영속화** — Alert DB 모델 + OPEN→ACK→CLOSED 상태머신 (기존 인메모리 → DB 이중화)
3. **감사로그** — AuditLog 모델 + NestJS 인터셉터 (POST/PATCH/PUT/DELETE 자동 적재)
4. **DECISION_LOG.md / LESSONS.md** 생성 (Hermes §12)

### 성공 기준 (정량)
- frontend + backend `tsc --noEmit` 0 errors
- 신규 API 8개 Swagger 등록·동작 (inventory 5, alerts ack 1, audit 2)
- InventoryScreen이 ScreenRouter + menu-data에 등록되어 렌더
- 재고 부족 시 `inventory.shortage.detected` 알람 발생 (기존 KpiGateway 이벤트 재사용)
- 감사로그: 실적 등록 1건 → AuditLog 1건 적재 검증

### Prisma 스키마 변경 (신규 모델만 — 기존 모델 무변경)
```prisma
enum AlertStatus { OPEN ACK CLOSED }
enum MovementType { RECEIPT ISSUE TRANSFER ADJUST }

model InventoryStock {  // TB_INVENTORY_STOCK
  id, itemId(FK→Item), locationCode, lotNo?, qtyOnHand, qtyAllocated, safetyStock?, unitCode?, updatedAt
  @@unique([itemId, locationCode, lotNo])
}
model StockMovement {   // 입출고 이력
  id, stockId(FK), movementType, qty, referenceNo?, createdAt
}
model Wip {             // TB_WIP
  id, workOrderId(FK→WorkOrder), processCode, qtyWip, lineCode?, updatedAt
}
model Alert {           // TB_ALERT (알람 영속화)
  id, alertType, severity, sourceType, sourceId, message, status(AlertStatus),
  acknowledgedBy?, acknowledgedAt?, closedAt?, createdAt
}
model AuditLog {        // TB_AUDIT_LOG
  id, actorId?, actionType, targetType, targetId, beforeJson?(Json), afterJson?(Json), ipAddress?, createdAt
}
```
- Item에 역관계 `inventoryStocks[]` 추가 (optional 역관계 — 파괴 없음)
- 마이그레이션: `npx prisma db push && npx prisma generate` 필요

### API 엔드포인트
| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/inventory/stocks` | 재고 목록 (item/location/부족만 필터) |
| GET | `/api/inventory/wip` | WIP 현황 (WO/공정별) |
| POST | `/api/inventory/movements` | 입출고 등록 (재고 증감 트랜잭션) |
| GET | `/api/inventory/movements` | 입출고 이력 |
| GET | `/api/inventory/summary` | 재고 KPI (부족 품목 수, 총 재고) |
| PATCH | `/api/alerts/:id/ack` | 알람 확인 (DB, 기존 인메모리 API와 병행) |
| GET | `/api/audit-logs` | 감사로그 조회 (admin) |
| GET | `/api/audit-logs/summary` | 감사 요약 |

### 화면·컴포넌트
- `InventoryScreen.tsx` — 신규 (screenId: `mes-inv-001` 또는 기존 menu-data의 재고 메뉴 id 재사용). 탭 2개: 재고 현황(부족 경고 하이라이트) / WIP 현황판. 입출고 등록 모달.
- `AlarmScreen.tsx` — ack 시 DB PATCH 병행 호출 (최소 수정, .bak 백업)
- `UserManagementScreen` 무변경 (감사로그 화면은 P3에서)

### 상태머신
- Alert: `OPEN → ACK → CLOSED` (역방향 금지, ACK 시 acknowledgedBy/At 필수 — ERD 무결성 규칙 5)

### 예외 플로우 (우선 검토)
- 출고(ISSUE) 시 qtyOnHand 부족 → 400 + `inventory.shortage.detected` 알람 생성
- qty 음수 입력 → 422 (ERD 규칙 3)
- 존재하지 않는 itemId/locationCode → 404

### 기존 코드 영향 범위
- 수정: `app.module.ts`(모듈 등록), `api-client.ts`(inventoryApi/auditApi 추가), `ScreenRouter.tsx`(1행), `menu-data.ts`(재고 섹션), `alarm.service.ts`(DB 이중화), `declarations.d.ts`(아이콘)
- 그 외 기존 화면·모듈 무변경

---

## Phase B (P2) — 진행 중 (2026-07-07 착수)

### 기능 목표
1. **ProductionOrder** — ERP 오더 ↔ WO 1:N 구조 (TB_PRODUCTION_ORDER, G4)
2. **ERP Sync 스텁** — `POST /integration/erp/orders/sync`, `POST /integration/erp/items/sync` (BE-07, requestId 추적)
3. **설비 이벤트 수신** — `POST /machines/events` (TB_EQUIPMENT_EVENT, G5) + STATUS→상태머신 / ALARM→알람 연동

### 성공 기준 (정량)
- frontend tsc 0 errors / backend 오류는 prisma 미생성 국한
- 신규 API 8개 Swagger 동작 (production-orders 4, integration 2, machine events 2)
- ERP sync 멱등성: 동일 erpOrderNo 재전송 시 update (중복 생성 0)
- ProductionOrderScreen이 scm-ord-001/002에 등록·렌더
- 설비 STATUS 이벤트 수신 → MachineStatusLog 기록, CRITICAL ALARM → 알람 발생

### Prisma 스키마 변경 (신규만)
```prisma
enum ProductionOrderStatus { RECEIVED PLANNED RELEASED IN_PROGRESS COMPLETED CANCELLED }
model ProductionOrder { id, erpOrderNo @unique, itemId(FK), planQty, dueDate,
  priorityCode, status, lineCode?, customer?, sourceSystem?, syncedAt, workOrders[] }
model MachineEvent { id, machineId(FK), eventType(STATUS/ALARM/SENSOR), eventCode?,
  eventValue?, severity?, occurredAt, receivedAt, rawPayload?(Json) }
```
- WorkOrder에 optional `productionOrderId` FK 추가 (기존 데이터 호환)
- Item 역관계 productionOrders, Machine 역관계 events

### 상태머신 (ProductionOrder)
`RECEIVED → PLANNED → RELEASED → IN_PROGRESS → COMPLETED` / CANCELLED는 IN_PROGRESS 이전만

### API
| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/production-orders` | 목록 (status/q/납기 필터, WO 진척 포함) |
| GET | `/api/production-orders/summary` | 오더 KPI 요약 |
| PATCH | `/api/production-orders/:id/status` | 상태 변경 (상태머신) |
| POST | `/api/production-orders/:id/work-orders` | 오더에서 WO 생성·연결 |
| POST | `/api/integration/erp/orders/sync` | ERP 수주 동기화 (upsert by erpOrderNo) |
| POST | `/api/integration/erp/items/sync` | ERP 품목 동기화 (upsert by itemCode) |
| POST | `/api/machines/events` | 설비 이벤트 수신 (machineCode 기반) |
| GET | `/api/machines/events` | 설비 이벤트 이력 |

### 예외 플로우
- sync: productCode 미존재 → 해당 오더 skip + 리포트 반환 (전체 실패 아님)
- 이벤트: machineCode 미존재 → 404 아닌 202 + unmatched 기록 (수집 유실 방지)
- CANCELLED 오더에 WO 생성 시도 → 400

### 기존 코드 영향
- 수정: schema.prisma(역관계), app.module, machine.controller/service(이벤트 2 API), api-client, ScreenRouter, menu-data(scm-ord)
- WO 생성 로직은 ProductionOrderService에서 자체 생성 (WorkOrderService 시그니처 무변경)

### 화면
- `ProductionOrderScreen.tsx` (scm-ord-001/002) — 오더 목록 + 상태/납기 필터 + WO 진척 바 + ERP 동기화 시뮬레이션 버튼 + 오더→WO 생성

## Phase B 이전 계획 (참조): ProductionOrder + ERP Sync 스텁 + 설비 이벤트 수신
## Phase C (P3) — 차기: 메뉴권한 매트릭스 + Auth 보완(refresh/me) + 역할 8종 확장
## Phase D (P4) — 차기: AI predictions 수신 반영

---

## 미결 질문
1. 재고 화면 menu-data 위치 — 기존 `물류` 카테고리 하위? 신규 `재고관리` 섹션?
2. 알람 인메모리 → DB 전환 방식 — 병행(이중화) vs 완전 대체?
3. 역할 코드 확장(G8)을 Phase A에 앞당길지? (시드만 3행 추가로 저비용)
