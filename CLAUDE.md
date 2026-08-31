# AX-MES-Portal — Claude 프로젝트 지침

글로벌 claude md 의 지침(/Users/greeme/Claude/workspace)을 따른다.

## 프로젝트 개요

전자부품 제조 중견기업 신규사업부문을 위한 MES(Manufacturing Execution System) 포털.
**기초 MVP(Step 1) → 중급(Step 2) → 중상급(Step 3) → 고급(Step 4)** 순으로 확장하는 모듈러 구조.

---

## 기술 스택

| 영역 | 기술 |
|------|------|
| Backend | NestJS 10 (TypeScript), Prisma 5, PostgreSQL 16 |
| Frontend | Next.js 14.2 (App Router), Tailwind CSS, shadcn/ui |
| 실시간 | Socket.io (KPI WebSocket Gateway) |
| 상태관리 | React hooks (Zustand 추후 도입) |
| 인증 | (Step 3에서 NextAuth 추가 예정) |
| 배포 | Docker Compose (로컬), Kubernetes (추후) |

---

## 폴더 구조

```
AX-MES-Portal/
├── api/                        # NestJS 백엔드
│   ├── prisma/
│   │   ├── schema.prisma       # DB 스키마
│   │   └── seed.ts             # 테스트 데이터
│   └── src/
│       ├── app.module.ts
│       ├── common/             # 공통 DTO, 응답 래퍼
│       └── modules/
│           ├── item/           # 품목 마스터 CRUD
│           ├── work-center/    # 작업장 CRUD
│           ├── machine/        # 설비 CRUD + 상태머신
│           ├── work-order/     # 작업지시 + 상태머신
│           ├── operation/      # 공정지시 + 실적 보고
│           └── kpi/            # KPI 집계 + WebSocket Gateway
├── mes-portal/                 # Next.js 프론트엔드
│   └── src/
│       ├── app/                # App Router 페이지
│       ├── components/
│       │   ├── screens/        # 핵심 운영 화면 컴포넌트
│       │   │   ├── WorkOrderScreen.tsx
│       │   │   ├── OperationScreen.tsx
│       │   │   ├── MachineScreen.tsx
│       │   │   ├── ItemScreen.tsx
│       │   │   └── ProductionDashboard.tsx
│       │   └── ui/             # 공통 UI (DataTable, Modal, StatusBadge 등)
│       ├── hooks/              # 데이터 페칭 훅
│       ├── lib/
│       │   └── api-client.ts   # API 클라이언트 (도메인별 함수)
│       ├── data/               # 메뉴 데이터, KPI 샘플
│       └── types/              # TS 타입 + 선언 파일
├── setup-local-db.sh           # 로컬 PostgreSQL 셋업 (Homebrew)
├── start.sh                    # Docker Compose 기동
└── CLAUDE.md                   # 이 파일
```

---

## 개발 환경 기동

### 로컬 (Homebrew PostgreSQL)
```bash
# 최초 1회 — DB 셋업 + 마이그레이션 + 시드
bash setup-local-db.sh

# NestJS API (포트 4000)
cd api && npm run start:dev

# Next.js 포털 (포트 3000) — 별도 터미널
cd mes-portal && npm run dev
```

### 포트 충돌 시
```bash
lsof -ti:4000 | xargs kill -9 2>/dev/null; sleep 1 && npm run start:dev
```

---

## 핵심 설계 원칙

1. **상태머신 엄수** — WO/Operation/Machine 모든 상태 전이는 허용 규칙대로만
2. **api-client.ts 경유** — 프론트엔드 모든 API 호출은 `src/lib/api-client.ts`를 통해
3. **ScreenRouter 등록** — 새 화면 추가 시 `ScreenRouter.tsx`의 `SCREEN_MAP`에 반드시 등록
4. **TypeScript 0 errors** — 코드 수정 후 항상 `npx tsc --noEmit` 검증
5. **오늘 기준 시드** — seed.ts는 `new Date()`로 오늘 날짜 기준 데이터 생성

---

## 구현 현황

### ✅ Step 1 MVP — 완료
- [x] Prisma 스키마 (Item, BOM, Routing, WorkCenter, Machine, WorkOrder, Operation, KPI 등)
- [x] NestJS 모듈: Item, WorkCenter, Machine, WorkOrder, Operation, KPI, Operator, Inspection
- [x] KPI WebSocket Gateway (Socket.io `/kpi` 네임스페이스, 5초 브로드캐스트)
- [x] 시드 데이터 v2.0 (6 WO, 6 Machine, 5 Operator, 7 Item, 2 Routing)
- [x] Next.js 포털 메인 (실시간 KPI 연동, 목업 fallback)
- [x] 핵심 운영 화면: WorkOrderScreen, OperationScreen, MachineScreen, ItemScreen
- [x] 생산현황 대시보드 (ProductionDashboard, 30초 자동갱신)
- [x] 공통 UI: DataTable (rowKey string|fn, selectedRowKey), StatusBadge, Modal, ConfirmDialog
- [x] ScreenRouter (menu-data item.id → 화면 컴포넌트 lazy 매핑)
- [x] 기준정보 화면: WorkCenterScreen (작업장 관리), OperatorScreen (작업자 관리)
- [x] DetailPlaceholder → "구현 예정" UI (Step 배지 + 예정 기능 목록)
- [x] TypeScript 0 errors (frontend + backend 검증 완료)

### ✅ Step 2 — 완료 (로컬 prisma 마이그레이션 필요)
- [x] NestJS Inspection 모듈 (`GET /inspections`, `POST /inspections`, 요약 API)
- [x] 품질검사 화면 QualityInspectionScreen (KPI row, WO필터, 검사등록 모달)
- [x] LOT Traceability API (`GET /work-orders/lot/search`, `GET /work-orders/lot/trace/:lotNo`)
- [x] TraceabilityScreen (LOT 검색 → 공정 타임라인 → 실적/검사 계보 시각화)
- [x] AlarmModule (인메모리, 중복제거, THRESHOLDS 기반 자동 알람)
- [x] KpiGateway — alarm:new / alarm:count WebSocket 이벤트 추가
- [x] AlarmScreen (실시간 토스트 + 심각도 필터 + 확인처리)
- [x] NcrModule (NCR/부적합 CRUD + 재작업WO 연결 + 종결처리) ⚠️ `prisma db push` 필요
- [x] NcrScreen (부적합 목록/상세 + 등록모달 + 종결모달)
- [x] MaterialInputModule (자재투입 CRUD + Full-kitting 달성률 API)
- [x] MaterialInputScreen (WO별 자재 목록 + 인라인 실투입 수정 + 달성률 바)
- [x] frontend TypeScript 0 errors ✅ / backend 0 errors (ncr 제외, prisma 미생성)

⚠️ **Step 2 로컬 실행 전 필수**: `cd api && npx prisma db push && npx prisma generate`

### ✅ Step 3 (진행 중) — 로컬 prisma 마이그레이션 필요
- [x] Step 3-0: DetailPlaceholder — screenId별 정확한 Step 배지 (Step 3 / Step 4)
- [x] Step 3-A: MaintenanceModule (PM/BM, 상태머신, 요약 API, pmNumber 자동생성)
- [x] Step 3-B: MaintenanceScreen (PM 현황판, 완료처리 인라인폼, KPI row, CRITICAL 배지)
- [x] Step 3-C: RBAC 스캐폴딩
  - Prisma 스키마: `Role` (code, permissions[], isSystem) + `User` (username, email, passwordHash, roleId, status)
  - AuthModule: `auth.service.ts` (SHA-256 해시, 로그인, 사용자 CRUD, 역할 시드)
  - AuthController: `POST /auth/login`, `GET /users`, `POST /users`, `PATCH /users/:id/status`, `GET /roles`
  - AuthModule.onModuleInit → 앱 시작 시 기본 역할 6개 자동 시드 (ADMIN, MANAGER, OPERATOR, QUALITY, MAINTENANCE, VIEWER)
  - `UserManagementScreen.tsx` (사용자 목록 + 상태변경, 역할 카드뷰, 사용자 생성 모달)
  - 메뉴 `시스템` 카테고리 추가 (`sys-user-001`, `sys-role-001`)
  - `MenuCategory` 타입에 `'시스템'` 추가
  - frontend TypeScript 0 errors ✅
- [x] Step 3-D: JWT + NextAuth 연동
  - `api/src/modules/auth/strategies/jwt.strategy.ts` — PassportStrategy, DB 사용자 검증
  - `api/src/modules/auth/guards/jwt-auth.guard.ts` — JwtAuthGuard + `@Public()` 데코레이터
  - AuthService → JwtService 주입, `login()` 실 JWT 서명
  - AuthModule → PassportModule + JwtModule.register({ expiresIn: '8h' }) + JwtStrategy
  - `mes-portal/src/app/api/auth/[...nextauth]/route.ts` — NextAuth CredentialsProvider
  - `mes-portal/src/app/login/page.tsx` — 다크 테마 로그인 페이지
  - `mes-portal/src/components/providers/SessionProvider.tsx` — 세션 → accessToken 자동 주입
  - `mes-portal/src/hooks/useAuth.ts` — useSession 래퍼 (can(), logout())
  - `mes-portal/src/middleware.ts` — withAuth 라우트 가드 (/login 제외 전체 보호)
  - `mes-portal/src/lib/api-client.ts` — setAuthToken / Bearer 헤더 자동 주입
  - `mes-portal/.env.local.example` — NEXTAUTH_SECRET, NEXTAUTH_URL, NEXT_PUBLIC_API_URL
  - `api/.env.example` — JWT_SECRET 활성화
- [x] Step 3-E: 문서 관리 (Document/SOP 첨부)
  - Prisma 스키마: `Document` (DocumentType, DocumentStatus enum + 모델)
  - DocumentModule (NestJS): CRUD + multer 파일업로드, 승인/폐기 상태머신, 요약 API
  - documentApi (api-client.ts): list/get/create/update/approve/obsolete/uploadFile
  - `DocumentScreen.tsx`: KPI 카드, 목록/필터, 등록모달, 파일업로드모달, 상세패널
  - ScreenRouter: `sys-doc-001`, `mes-doc-001` 등록
  - menu-data: 시스템 > 문서 관리 섹션 추가
- [x] Step 3-F: 모바일/터치 UI
  - `LayoutShell.tsx` — Client 컴포넌트로 모바일 메뉴 상태 관리
  - `Header.tsx` — 햄버거 버튼(모바일), 모바일 검색 드롭다운 (hidden md:block 패턴)
  - `GlobalNavigation.tsx` — 데스크탑: 수평 탭바, 모바일: 슬라이드 사이드 드로어
  - 모든 핵심 화면: `p-4 md:p-6`, `grid-cols-2 md:grid-cols-4`, `hidden md:table-cell` 패턴 적용
  - lucide-react 선언: `FileText`, `FilePlus`, `Upload`, `Archive`, `Eye`, `Menu` 추가

⚠️ **Step 3 로컬 실행 전 필수** (Document 모델 신규 추가됨):
```bash
# 백엔드 JWT 패키지 설치
cd api && npm install @nestjs/jwt @nestjs/passport passport passport-jwt
npm install -D @types/passport-jwt
npx prisma db push && npx prisma generate

# 프론트엔드 NextAuth 설치
cd mes-portal && npm install next-auth

# .env.local 생성
cp mes-portal/.env.local.example mes-portal/.env.local
```
(MaintenanceRequest, Role, User 모델 신규 추가됨)

### ✅ Step 3-G — 생산계획 / Tact Time / 실적분석 (완료)
- [x] `GET /api/kpi/tact-time` — 공정별 표준 vs 실측 Tact Time 집계
- [x] `GET /api/kpi/production-analysis?days=N` — 품목별 생산실적 집계
- [x] `ProductionPlanScreen.tsx` (prod-010) — 날짜범위·상태 필터, 달성률 바, 지연 하이라이트
- [x] `TactTimeScreen.tsx` (prod-020, prod-021) — 공정별 관리 테이블 + 품목별 분석 카드 뷰
- [x] `ProductionAnalysisScreen.tsx` (prod-030) — 품목별 양불 집계 테이블
- [x] ScreenRouter: prod-010, prod-020, prod-021, prod-030 등록
- [x] lucide-react 선언: `CalendarDays`, `Timer` 추가
- [x] frontend + backend TypeScript 0 errors ✅

### ✅ Step 3-H — 물류·출하 관리 (완료) — `prisma db push` 필요
- [x] Prisma 스키마: `ShipmentStatus` enum + `Shipment` 모델 + `LogisticsMove` 모델 (Item 역관계 추가)
- [x] `ShipmentModule` NestJS 모듈 (service/controller/module): 5 endpoints
  - `GET /api/shipments` — 출하 목록 (status/customer/dateFrom/dateTo 필터)
  - `GET /api/shipments/summary` — 오늘 출하 요약 (당일 달성률 포함)
  - `GET /api/shipments/by-item` — 모델별 집계 (achieveRate, byCustomer)
  - `GET /api/shipments/moves` — 이동지시 목록
  - `GET /api/shipments/moves/summary` — 이동지시 완료율·자동화율
- [x] `seed-sample.ts`: Section 13 (Shipment CSV → `prisma.shipment.upsert`) + Section 14 (LogisticsMove CSV)
- [x] `api-client.ts`: `shipmentApi` (list/summary/byItem/listMoves/moveSummary) + 관련 타입 추가
- [x] `ShipmentScreen.tsx` (log-030, 031, 040, 041, 045): 탭 4개 — 당일모수/계획/실적/모델별
- [x] `LogisticsMoveScreen.tsx` (log-010, log-011): 처리현황/입출고현황 탭, KPI 카드 4개
- [x] `declarations.d.ts`: `ArrowLeftRight` 추가
- [x] ScreenRouter: log-010, 011, 030, 031, 040, 041, 045 등록
- [x] frontend TypeScript 0 errors ✅ / backend 0 errors (shipment 모델 prisma generate 후 해소)

⚠️ **Step 3-H 로컬 실행 전 필수**:
```bash
cd api && npx prisma db push && npx prisma generate && npm run db:seed-sample
```

### ✅ Step 4-A — AI 품질예측 대시보드 (완료)
- [x] Python FastAPI AI 서비스 (`api-ai/main.py`, 포트 8000)
  - `/predict/quality/summary` — KPI 요약
  - `/predict/quality/heatmap` — 작업장×품목 불량률 히트맵 + 2σ 이상탐지
  - `/predict/quality/trend` — 14일 추이 + 선형회귀 예측선
  - `/predict/quality/anomalies` — 이상탐지 알람 목록
  - DB 연결 실패 시 시뮬레이션 데이터 자동 fallback
- [x] NestJS AiModule (`api/src/modules/ai/`) — HTTP 프록시 + 5분 인메모리 캐시
- [x] `AiQualityScreen.tsx` — 히트맵 + 추이차트(recharts) + 이상탐지 알람 패널
- [x] ScreenRouter: `ai-quality-001` 등록
- [x] menu-data: 품질분석 > AI 품질예측 섹션 추가
- [x] frontend + backend TypeScript 0 errors ✅

⚠️ **Step 4-A AI 서비스 기동 방법**:
```bash
cd api-ai
cp .env.example .env          # DATABASE_URL 수정
pip install -r requirements.txt
uvicorn main:app --port 8000 --reload
```
AI 서비스 미기동 시 → 시뮬레이션 모드로 자동 fallback (화면 정상 동작)

### ✅ Step 3-I — 제조설계 BOM/Routing 기준정보 (완료)
- [x] `BomModule` NestJS 모듈 (service/controller/module)
  - `GET /api/boms/summary` — BOM 현황 요약
  - `GET /api/boms` — BOM 목록 (q/itemType/activeOnly 필터)
  - `GET /api/boms/:id` — BOM 상세 (라인 포함)
  - `GET /api/boms/by-item/:itemId` — 품목의 최신 BOM
  - `POST /api/boms` — BOM 생성
  - `PATCH /api/boms/:id/lines` — BOM 라인 일괄 교체 (설계변경)
  - `PATCH /api/boms/:id/deactivate` — BOM 비활성화
- [x] `RoutingModule` NestJS 모듈 (service/controller/module)
  - `GET /api/routings/summary` — Routing 현황 요약
  - `GET /api/routings` — Routing 목록 (q/itemType/activeOnly 필터)
  - `GET /api/routings/:id` — Routing 상세 (Steps 포함)
  - `GET /api/routings/by-item/:itemId` — 품목의 최신 Routing
  - `POST /api/routings` — Routing 생성
  - `PATCH /api/routings/:id/steps` — Steps 일괄 교체 (공정변경)
  - `PATCH /api/routings/:id/deactivate` — Routing 비활성화
- [x] `api-client.ts`: `bomApi`, `routingApi` + Bom/BomLine/Routing/RoutingStep/BomSummary/RoutingSummary 타입
- [x] `BomDesignScreen.tsx` (design-002): 2패널 — BOM 목록 + BOM 라인 상세 (소요량·스크랩율)
- [x] `ProcessStandardScreen.tsx` (design-003, design-004): 2패널 — Routing 목록 + Step 순서/공수 타임라인
- [x] `declarations.d.ts`: `GitBranch` 추가
- [x] ScreenRouter: design-001(ItemScreen), design-002(BomDesignScreen), design-003/004(ProcessStandardScreen) 등록
- [x] AppModule: BomModule, RoutingModule 등록
- [x] frontend + backend TypeScript 0 errors ✅

### ✅ 수요계획 카테고리 + DemandForecastScreen (완료)
- [x] `mes-portal/src/types/mes.ts`: `MenuCategory`에 `'수요계획'` 추가
- [x] `mes-portal/src/data/menu-data.ts`: 수요계획 카테고리 (수요예측/수주관리/협업계획 3섹션 6메뉴) + `TOP_MENU_TABS`에 추가
- [x] `DemandForecastScreen.tsx` (scm-fc-001)
  - Chart 1: 고객예측 / 영업예측 / 실제주문 — ComposedChart, X축 주차 버킷 (W01, W02…)
  - Chart 2: 주차별 예측 오차율 Bar — 과소(파랑)/과다(빨강) 방향별 색상 분리
  - KPI 카드 4개: MAPE, 최근 Bias, 분석 주차수, 과거 실적 주차
  - 품목 선택 드롭다운 (5가지 품목/전체), 12주/16주/24주 기간 버튼
  - 경고선 ±15%, 현재 주 구분 ReferenceLine
  - 주차별 상세 테이블 (우수/보통/불량 판정 뱃지)
  - 시뮬레이션 데이터 (백엔드 API 없이 동작)
- [x] ScreenRouter: `scm-fc-001` 등록
- [x] frontend TypeScript 0 errors ✅

### ✅ Phase A — 재고/WIP + 알람 영속화 + 감사로그 (완료) — `prisma db push` 필요
> 근거: MES_개발명세서_v2.md / MES_DB_ERD_테이블상세정의서.md / MES_API_명세_상세본.md (task-plan.md 갭 분석)
- [x] Prisma 스키마: `MovementType`/`AlertStatus` enum + `InventoryStock`, `StockMovement`, `Wip`, `Alert`, `AuditLog` 모델 (Item/WorkOrder 역관계 추가)
- [x] `InventoryModule`: stocks/wip/movements/summary 조회 + 입출고 트랜잭션(RECEIPT/ISSUE/TRANSFER/ADJUST), 재고부족 → `INVENTORY_SHORTAGE` 알람
- [x] `AuditModule`: APP_INTERCEPTOR 전역 자동 적재 (POST/PATCH/PUT/DELETE, 민감키 마스킹, fire-and-forget) + `GET /audit-logs`, `/audit-logs/summary`
- [x] AlarmService DB 병행 이중화 (dbId 링크, ack 시 DB 동기) + `AlertController` (`GET /alerts/live`, `PATCH /alerts/:id/ack`)
- [x] `InventoryScreen.tsx` (log-060): 탭 3개(재고/WIP/입출고 이력) + KPI 카드 4개 + 입출고 등록 모달 + 부족 하이라이트
- [x] `api-client.ts`: `inventoryApi` + InventoryStock/WipRow/StockMovementRow/InventorySummary 타입
- [x] `seed-sample.ts` Section 15: 52_Inventory_WIP.csv → InventoryStock + Wip
- [x] `DECISION_LOG.md` / `LESSONS.md` 생성 (명세서 v2 §12.1)
- [x] frontend TypeScript 0 errors ✅ / backend 0 errors (신규 모델 prisma generate 후 해소)

⚠️ **Phase A 로컬 실행 전 필수**:
```bash
cd api && npx prisma db push && npx prisma generate && npm run db:seed-sample
```

### ✅ Phase B — 생산오더 + ERP Sync + 설비 이벤트 (완료) — `prisma db push` 필요
> 근거: 명세서 v2 BE-02/BE-04/BE-07, API 명세 §5/§7/§10, ERD TB_PRODUCTION_ORDER/TB_EQUIPMENT_EVENT
- [x] Prisma: `ProductionOrderStatus` enum + `ProductionOrder`(erpOrderNo 멱등키) + `MachineEvent` 모델, WorkOrder에 optional `productionOrderId` FK
- [x] `ProductionOrderModule`: 목록(WO 진척)/summary/상태머신(RECEIVED→PLANNED→RELEASED→IN_PROGRESS→COMPLETED, CANCELLED은 진행 전만)/오더→WO 생성(WorkOrderService 재사용, 잔량 기본, RELEASED→IN_PROGRESS 자동 승격)
- [x] `IntegrationModule`: `POST /integration/erp/orders/sync`, `POST /integration/erp/items/sync` — upsert 멱등, 품목 미존재 시 skipped 리포트 (전체 실패 아님)
- [x] Machine 이벤트: `POST /machines/events`(202, machineCode 기반, 미존재 시 accepted:false — 수집 유실 방지), `GET /machines/events` — STATUS→상태머신 적용, ALARM(WARN/CRITICAL)→알람+WebSocket
- [x] MachineService `logger` 미정의 버그 수정
- [x] `ProductionOrderScreen.tsx` (scm-ord-001/002): 오더 목록+진척 바+지연 하이라이트, 상세 패널(WO 목록, 상태 전이 버튼, 잔량 WO 생성), ERP 동기화 시뮬레이션 버튼
- [x] `api-client.ts`: `productionOrderApi`, `integrationApi` + 타입
- [x] `seed-sample.ts` Section 16: 20_Production_Plan.csv → ProductionOrder
- [x] `declarations.d.ts`: `ClipboardList` 추가
- [x] frontend TypeScript 0 errors ✅ / backend 0 errors (신규 모델 prisma generate 후 해소)

⚠️ **Phase B 로컬 실행 전 필수** (run_server.command가 자동 수행):
```bash
cd api && npx prisma db push && npx prisma generate && npm run db:seed-sample
```

### 🔲 Phase C~D 예정 (task-plan.md 참조)
- [ ] Phase C: 메뉴권한 매트릭스(TB_MENU_PERMISSIONS) + Auth 보완(refresh/me) + 역할 8종
- [ ] Phase D: AI predictions 수신 반영

### 🔲 Step 4 나머지 예정
- [ ] AI 생산 스케줄 최적화
- [ ] OPC UA / SCADA 연동
- [ ] 멀티사이트, 고가용성

---

## 메뉴 → 화면 매핑 (ScreenRouter)

| item.id | 화면 | 파일 |
|---------|------|------|
| `mes-wo-001` | 작업지시 관리 | WorkOrderScreen.tsx |
| `mes-op-001` | 공정실적 입력 | OperationScreen.tsx |
| `mes-db-001` | 생산현황 대시보드 | ProductionDashboard.tsx |
| `mes-mc-001` | 설비 현황판 | MachineScreen.tsx |
| `mes-item-001` | 품목 마스터 | ItemScreen.tsx |
| `mes-wc-001` | 작업장 관리 | WorkCenterScreen.tsx |
| `mes-op-wc-001` | 작업자 관리 | OperatorScreen.tsx |
| `mfgq-001` | 품질검사 (공정검사) | QualityInspectionScreen.tsx |
| `mfgq-002` | 공정품질 현황 | QualityInspectionScreen.tsx |
| `eqp-040` | LOT 계보 추적 | TraceabilityScreen.tsx |
| `mes-alarm-001` | 알람 & 예외 현황 | AlarmScreen.tsx |
| `mes-ncr-001` / `mfgq-ncr-001` | NCR / 부적합 관리 | NcrScreen.tsx |
| `mes-mat-001` | 자재투입 관리 | MaterialInputScreen.tsx |
| `eqp-002` / `mes-pm-001` | 유지보수 관리 (PM/BM) | MaintenanceScreen.tsx |
| `sys-user-001` / `sys-role-001` | 사용자 & 권한 관리 | UserManagementScreen.tsx |
| `ai-quality-001` | AI 품질예측 대시보드 | AiQualityScreen.tsx |
| `prod-010` | 생산계획 조회 | ProductionPlanScreen.tsx |
| `prod-020` / `prod-021` | Tact Time 관리 / 실적분석 | TactTimeScreen.tsx |
| `prod-030` | 실적분석 | ProductionAnalysisScreen.tsx |
| `log-030` / `log-031` / `log-040` / `log-041` / `log-045` | 출하 관리 (계획/실적/당일모수) | ShipmentScreen.tsx |
| `log-010` / `log-011` | 이동지시 처리/입출고 현황 | LogisticsMoveScreen.tsx |
| `design-001` | 제품 기준정보 (품목 마스터) | ItemScreen.tsx |
| `design-002` | BOM 설계 | BomDesignScreen.tsx |
| `design-003` / `design-004` | 공정 기준정보 / 작업표준 관리 | ProcessStandardScreen.tsx |
| `scm-fc-001` | 수요예측 분석 (주차 버킷 차트) | DemandForecastScreen.tsx |
| `log-060` | 재고/WIP 현황 (Phase A) | InventoryScreen.tsx |
| `scm-ord-001` / `scm-ord-002` | 생산오더/수주 관리 (Phase B) | ProductionOrderScreen.tsx |

새 화면 추가 방법:
1. `src/components/screens/NewScreen.tsx` 생성
2. `src/components/ScreenRouter.tsx`의 `SCREEN_MAP`에 `'new-id': NewScreen` 추가
3. `src/data/menu-data.ts`의 해당 카테고리 섹션에 `{ id: 'new-id', label: '화면명', ... }` 추가

---

## API 엔드포인트 요약

| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/items` | 품목 목록 (페이지네이션 + 필터) |
| GET | `/api/work-orders` | 작업지시 목록 (상태 필터) |
| POST | `/api/work-orders` | 작업지시 생성 (WO번호 자동) |
| PATCH | `/api/work-orders/:id/status` | 상태 변경 (상태머신) |
| GET | `/api/operations/by-work-order/:id` | WO별 공정 목록 |
| PATCH | `/api/operations/:id/status` | 공정 상태 변경 |
| POST | `/api/operations/:id/results` | 생산 실적 보고 |
| GET | `/api/machines` | 설비 목록 (현재 상태 포함) |
| PATCH | `/api/machines/:id/status` | 설비 상태 변경 |
| GET | `/api/work-centers` | 작업장 목록 (설비 포함) |
| POST | `/api/work-centers` | 작업장 등록 |
| PATCH | `/api/work-centers/:id` | 작업장 수정 |
| DELETE | `/api/work-centers/:id` | 작업장 비활성화 |
| GET | `/api/operators` | 작업자 목록 (페이지네이션 + 검색) |
| POST | `/api/operators` | 작업자 등록 |
| PATCH | `/api/operators/:id` | 작업자 수정 |
| DELETE | `/api/operators/:id` | 작업자 비활성화 |
| GET | `/api/inspections` | 검사 목록 (WO/공정/유형/결과 필터) |
| GET | `/api/inspections/by-operation/:id` | 공정별 검사 목록 |
| GET | `/api/inspections/summary/work-order/:id` | WO별 검사 요약 (합격률) |
| POST | `/api/inspections` | 검사 결과 등록 |
| GET | `/api/work-orders/lot/search?q=` | LOT/WO 번호 검색 |
| GET | `/api/work-orders/lot/trace/:lotNo` | LOT 계보 전체 추적 |
| GET | `/api/alarms` | 알람 목록 (severity/category/unackOnly 필터) |
| GET | `/api/alarms/count` | 미확인 알람 수 |
| PATCH | `/api/alarms/:id/acknowledge` | 알람 확인처리 |
| PATCH | `/api/alarms/acknowledge-all` | 전체 확인처리 |
| GET | `/api/ncrs` | NCR 목록 (workOrderId 필터) ⚠️ prisma db push 필요 |
| POST | `/api/ncrs` | NCR 등록 |
| PATCH | `/api/ncrs/:id/rework-wo` | 재작업 WO 연결 |
| PATCH | `/api/ncrs/:id/close` | NCR 종결 |
| GET | `/api/material-inputs` | 자재투입 목록 (workOrderId 필터) |
| GET | `/api/material-inputs/kitting-status/:woId` | WO별 Full-kitting 달성률 |
| POST | `/api/material-inputs` | 자재투입 등록 |
| PATCH | `/api/material-inputs/:id` | 실투입량 업데이트 |
| DELETE | `/api/material-inputs/:id` | 자재투입 삭제 |
| GET | `/api/kpi/dashboard` | KPI 집계 (REST fallback) |
| WS | `ws://localhost:4000/kpi` | 실시간 KPI 스트림 (alarm:new, alarm:count 이벤트 포함) |
| GET | `/api/auth/setup/status` | 초기 설정 필요 여부 (Public, 사용자 0명이면 needsSetup: true) |
| POST | `/api/auth/setup` | 최초 관리자 계정 생성 (Public, 사용자 0명일 때만 동작) |
| POST | `/api/auth/login` | 로그인 (Public) |
| GET | `/api/users` | 사용자 목록 |
| POST | `/api/users` | 사용자 생성 |
| PATCH | `/api/users/:id/status` | 사용자 상태 변경 |
| GET | `/api/roles` | 역할 목록 |
| GET | `/api/documents/summary` | 문서 현황 요약 |
| GET | `/api/documents` | 문서 목록 (type/status/q 필터) |
| POST | `/api/documents` | 문서 등록 |
| POST | `/api/documents/:id/upload` | 파일 첨부 (multipart/form-data) |
| PATCH | `/api/documents/:id/approve` | 문서 승인 |
| PATCH | `/api/documents/:id/obsolete` | 문서 폐기 |

| GET | `/api/inventory/stocks` | 재고 목록 (q/locationCode/shortageOnly) ⚠️ prisma db push 필요 |
| GET | `/api/inventory/wip` | WIP 현황 (workOrderId 필터) |
| GET | `/api/inventory/movements` | 입출고 이력 |
| GET | `/api/inventory/summary` | 재고 KPI 요약 |
| POST | `/api/inventory/movements` | 입출고 등록 (부족 시 400 + 알람) |
| GET | `/api/alerts/live` | 실시간 알람 (DB, OPEN+ACK) |
| PATCH | `/api/alerts/:id/ack` | 알람 확인 (DB, OPEN→ACK) |
| GET | `/api/audit-logs` | 감사로그 목록 (targetType/actorId 필터) |
| GET | `/api/audit-logs/summary` | 감사로그 요약 |
| GET | `/api/production-orders` | 생산오더 목록 (WO 진척 포함) ⚠️ prisma db push 필요 |
| GET | `/api/production-orders/summary` | 생산오더 KPI (상태별/지연) |
| PATCH | `/api/production-orders/:id/status` | 오더 상태 변경 (상태머신) |
| POST | `/api/production-orders/:id/work-orders` | 오더→WO 생성·연결 (잔량 기본) |
| POST | `/api/integration/erp/orders/sync` | ERP 수주 동기화 (멱등 upsert + skipped 리포트) |
| POST | `/api/integration/erp/items/sync` | ERP 품목 동기화 (멱등 upsert) |
| POST | `/api/machines/events` | 설비 이벤트 수신 (202, STATUS→상태머신/ALARM→알람) |
| GET | `/api/machines/events` | 설비 이벤트 이력 |

Swagger UI: `http://localhost:4000/api/docs`

---

## 주의사항

- `Operation`에는 compound unique 없음 → upsert 불가, `findFirst + create` 패턴 사용
- `Operation`에 `operator` 직접 관계 없음 → `laborLogs[0].operator` 경유 (Operation → LaborLog → Operator)
- `Routing`에 `name` 필드 없음 → `version` (Int) 사용
- LOT 검색 라우팅 순서 주의: `lot/search` 먼저, `lot/trace/:lotNo` 다음 (`:id` 와 충돌 방지)
- `@WebSocketServer()` in namespaced gateway → `Namespace` 타입 (Server 아님)
- Next.js 14.2 — `params`는 plain object, `use(params)` 사용 금지
- lucide-react 미선언 아이콘 → `src/types/declarations.d.ts`에 추가
- 시드 재실행: `cd api && npm run db:seed`
- RBAC `hashPassword` — SHA-256+salt (운영 시 bcrypt/argon2로 교체 필요)
- `AuthModule.onModuleInit` → Role 6개 자동 시드 (ADMIN, MANAGER, OPERATOR, QUALITY, MAINTENANCE, VIEWER)
- `MenuCategory` 타입 변경 시 `mes.ts` + `menu-data.ts` + `TOP_MENU_TABS` 3곳 동시 수정
- nullable 컬럼 포함 compound unique(`InventoryStock`)는 upsert 불가 → `findFirst + create/update` 패턴
- `AuditInterceptor`는 전역 등록 — 신규 뮤테이션 API는 자동 적재됨 (별도 호출 불필요)
- 알람은 이중화: 인메모리(`/api/alarms`) + DB(`/api/alerts`) — 생성은 AlarmService.create() 한 곳에서만

---

## 하네스 멀티 에이전트 절차 (Sub-agents)

이 프로젝트는 Generator → Evaluator 하네스 구조를 따른다. 에이전트 지침은 아래 파일 참조.

```
agents/planner/CLAUDE.md    ← 기획·설계 전담 (task-plan.md 산출, 코드 작성 금지)
agents/executor/CLAUDE.md   ← task-plan.md 기반 구현 전담
agents/evaluator/CLAUDE.md  ← 검수 전담 (JSON 리포트, 직접 수정 금지)
```

실행 규칙 (Instruction/Harness_CLAUDE.md 준수).

1. planner 산출물(task-plan.md) 없이 executor 실행 금지
2. executor 산출물 없이 evaluator 실행 금지
3. evaluator Pass 기준: score ≥ 80 AND 치명적 오류 없음
4. Fail 시 correction 반영하여 executor 재실행 (피드백 루프)
5. 반복 오류 2회 발생 시 이 CLAUDE.md 주의사항에 방어 조건 추가

---

## 🔄 Hermes 폐쇄형 학습 루프 (Closed Learning Loop)

### 세션 시작 시 필수 로드

매 세션 시작 시 다음 파일을 로드한다 (파일이 존재하는 경우).

```
hermes-cowork/MEMORY.md    → 에이전트 노트 (frozen snapshot으로 주입)
hermes-cowork/USER.md      → 유저 프로파일 (frozen snapshot으로 주입)
```

파일이 없으면 생략하고 정상 진행. 존재하면 컨텍스트 최상단에 로드.

### 메모리 관리 규칙

**MEMORY.md** (에이전트 개인 노트, 2,200자 한도) — 환경 사실(툴/구조/OS), 학습된 규칙(workaround, 컨벤션), 완료 태스크 다이어리, 패턴·인사이트 저장. 재검색 가능한 정보, 일시적 디버깅 컨텍스트, 대용량 코드/로그 덤프는 저장 금지.

**USER.md** (유저 프로파일, 1,375자 한도) — 커뮤니케이션 스타일, 선호사항, 도메인 전문성, 작업 습관.

**한도 초과 시**: 먼저 consolidate(병합/삭제) 후 추가. 절대 한도 초과 금지.

### 자동 메모리 저장 트리거

| 트리거 | 저장 위치 |
|--------|-----------|
| 유저가 선호사항/스타일 언급 | USER.md |
| 환경 사실 발견 (툴, 경로, 설정) | MEMORY.md |
| 실수 수정 ("그렇게 하지 마세요") | MEMORY.md |
| 컨벤션/규칙 학습 | MEMORY.md |
| 프로젝트 완료 기록 | MEMORY.md |
| 유저 명시적 "기억해줘" | 적합한 파일 |

### 스킬 자동 생성 규칙

1. 복잡한 멀티스텝 태스크 완료 → 접근법을 SKILL.md로 코드화
2. 동일 패턴 2회 이상 반복 → 재사용 가능한 스킬로 추상화
3. 유저가 "기억해줘"/"저장해줘" 요청 → 메모리 항목 또는 스킬로 저장
4. 조사+연구로 해결한 난제 → 솔루션을 스킬로 보존

스킬 생성 시 항상 `hermes-cowork/SKILLS_USAGE.json`에 항목 추가.

### 스킬 자기개선 & Curator

- 기존 스킬 사용 중 더 나은 접근법 발견 시 → 유저에게 패치 제안 → 승인 시 SKILL.md 업데이트 + patch_count 증가
- 매 대화 턴마다 `SKILLS_USAGE.json`의 `turn_counter` +1
- `turn_counter >= next_review_at_turn` 이면 Curator 실행 (`hermes-cowork/curator/SKILL.md` 참조), 이후 `next_review_at_turn = turn_counter + 10`
- Curator: MEMORY.md 용량 체크/정리 → USER.md 업데이트 확인 → 스킬 stale 감지(30일 stale / 90일 archive 제안) → SESSION_LOG.md 세션 요약 추가 → `💾 Curator Run` 리포트 출력

### 세션 검색

유저가 "이전에 했던 X", "지난번에 뭐라고 했지"라고 물으면 `hermes-cowork/SESSION_LOG.md`를 검색해 날짜·주제·핵심 인사이트를 요약 반환.

### 슬래시 커맨드

| 커맨드 | 동작 |
|--------|------|
| `/curator` | Curator 즉시 실행 |
| `/curator --consolidate` | Curator + LLM 통합 분석 |
| `/curator status` | 현재 메모리/스킬 상태 출력 |
| `/memory` | MEMORY.md 출력 |
| `/user` | USER.md 출력 |
| `/sessions` | 최근 5개 세션 출력 |
| `/skills list` | 활성 스킬 목록 |

### 핵심 원칙

1. **자율적으로 배운다** — 유저가 요청하지 않아도 중요한 것은 저장
2. **한도를 존중한다** — 초과 전 반드시 정리
3. **투명하게 알린다** — 메모리/스킬 변경 시 `💾` 표시로 알림
4. **점진적으로 성장한다** — 매 세션마다 조금씩 더 유저를 이해
5. **중복을 피한다** — 같은 정보를 여러 곳에 저장하지 않음

> 파일 위치: 이 프로젝트 루트의 `hermes-cowork/` (원본: /Users/greeme/Claude/hermes-cowork — 프로젝트 스냅샷으로 복사됨, 2026-07-07 / 프로젝트 이동: Projects → workspace, 2026-07-17)
