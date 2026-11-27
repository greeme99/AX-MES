# AX-MES-Portal — Claude 프로젝트 지침

```text
[ACTIVE_RULES_INDEX]
- Root Rules : 루트 CLAUDE.md 및 HARNESS.md 상속 ([COST_ENGINEERING_RULES] 포함)
- On-Demand  : 구현 현황·화면 매핑·API 목록은 docs/IMPLEMENTATION_INDEX.md 필요 시만 참조
- MultiAgent : agents/{planner,executor,evaluator}/CLAUDE.md (Generator → Evaluator)
```

## 프로젝트 개요 & 스택
전자부품 제조 MES 포털(Step 1~4 모듈러 구조).
- **Backend**: NestJS 10 (TypeScript), Prisma 5, PostgreSQL 16, Socket.io (`/kpi`)
- **Frontend**: Next.js 14.2 (App Router), Tailwind CSS, shadcn/ui, NextAuth
- **AI (옵션)**: FastAPI (`api-ai/main.py`, :8000, 미기동 시 시뮬레이션 fallback)

## 개발 환경 기동
```bash
# DB 동기화 + 시드
cd api && npx prisma db push && npx prisma generate && npm run db:seed-sample
# 백엔드 (:4000) / 프론트엔드 (:3000)
cd api && npm run start:dev
cd mes-portal && npm run dev
```

## 핵심 설계 원칙
1. **상태머신 엄수** — WO/Operation/Machine/ProductionOrder 모든 상태 전이는 허용 규칙대로만 수행한다.
2. **api-client.ts 경유** — 프론트엔드 모든 API 호출은 `mes-portal/src/lib/api-client.ts`를 통한다.
3. **ScreenRouter 등록** — 새 화면 추가 시 `ScreenRouter.tsx`의 `SCREEN_MAP`과 `menu-data.ts`에 등록한다.
4. **TypeScript 0 errors** — 수정 후 항상 `npx tsc --noEmit`으로 검증한다.
5. **오늘 기준 시드** — `seed.ts`는 `new Date()` 기준으로 데이터를 생성한다.

## 주의사항 (회귀 방지)
- `Operation` 및 nullable 컬럼 포함 `InventoryStock`은 compound unique upsert 불가 → `findFirst + create/update` 사용.
- `Operation`에 `operator` 직접 관계 없음 → `laborLogs[0].operator` 경유.
- `Routing`에 `name` 필드 없음 → `version` (Int) 사용.
- LOT 라우팅 순서 주의: `lot/search` 먼저, `lot/trace/:lotNo` 다음(`:id` 충돌 방지).
- `@WebSocketServer()` in namespaced gateway → `Namespace` 타입 사용(`Server` 아님).
- Next.js 14.2 — `params`는 plain object(`use(params)` 금지).
- lucide-react 미선언 아이콘은 `src/types/declarations.d.ts`에 추가.
- `MenuCategory` 변경 시 `mes.ts` + `menu-data.ts` + `TOP_MENU_TABS` 3곳 동시 수정.
- `AuditInterceptor` 전역 등록(신규 뮤테이션 자동 적재) / 알람 이중화(인메모리+DB, 생성은 `AlarmService.create()` 단일 경로).
- `AuthModule.onModuleInit`에서 기본 Role 6종 자동 시드(운영 시 SHA-256 → bcrypt/argon2 교체 필요).

## 하네스 멀티 에이전트 절차
- `agents/planner/CLAUDE.md` → `agents/executor/CLAUDE.md` → `agents/evaluator/CLAUDE.md` 순서 준수.
- planner(`task-plan.md`) 없이 executor 금지, executor 없이 evaluator 금지, evaluator Pass 기준(score ≥ 80 AND 치명적 오류 0), 반복 오류 2회 시 위 주의사항에 방어 조건 추가.
- 메모리/세션 인계는 루트 `CLAUDE.md` 및 `ai-memory` 규칙을 따른다(구형 `hermes-cowork` 턴 카운터 미사용).
