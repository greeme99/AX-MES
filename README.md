# AX-MES

AX-MES는 전자부품·소형전자제품 제조현장의 생산실적, 설비, 품질(SPC/불량), 추적성 및 KPI 관제를 통합 관리하는 MES(Manufacturing Execution System) 포털이다.

## 구성 및 스택

| 항목 | 구성 |
|---|---|
| Backend API | `api/` (NestJS 10 · TypeScript · Prisma 5 · Socket.io `/kpi`, `:4000`) |
| Frontend Web | `mes-portal/` (Next.js 14 App Router · Tailwind CSS · shadcn/ui, `:3000`) |
| Database | PostgreSQL (`:15432`, `mes_db`) |
| Master Sync | MDM 품목(`mdmItemId` 이중 키)·EBOM 수신, HRP 작업자(`Operator`) 수신, QMS G10 불량코드·검사특성 마스터 수신 |
| Cross-Domain | PLM 리비전 릴리즈 수신, FPnMRP 공정자원(`ProductionLine`·`Facility`) 연계 |

## 실행 및 검증

```bash
# 1. 백엔드 API (:4000)
cd api && npm install && npm run start:dev

# 2. 프론트엔드 포털 (:3000)
cd mes-portal && npm install && npm run dev
```

상세 구현 인덱스 및 API 매핑은 `CLAUDE.md`와 `docs/`를 참고한다.
