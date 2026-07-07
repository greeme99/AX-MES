# AX-MES-Portal

전자부품 · 소형전자제품 제조 중견기업 신규사업부문 MES 포털 (Step 1 MVP)

---

## 폴더 구조

```
AX-MES-Portal/
├── Harness/                    # Claude 멀티에이전트 프레임워크 (CLAUDE.md)
│   ├── Harness_CLAUDE.md
│   ├── consultingWizard_EXECUTOR_CLAUDE.md
│   └── consultingWizard_evaluator_CLAUDE.md
├── mes-portal/                 # Next.js 14 프론트엔드
│   ├── src/
│   │   ├── app/                # App Router 페이지
│   │   │   ├── page.tsx        # SCR-000 포털 메인
│   │   │   ├── menu/[category] # SCR-001 카테고리 대시보드 + 메가메뉴
│   │   │   ├── search/         # 통합 검색 결과
│   │   │   └── my/             # MY 즐겨찾기
│   │   ├── components/         # 공통 컴포넌트
│   │   │   ├── Header.tsx
│   │   │   ├── GlobalNavigation.tsx
│   │   │   ├── MegaMenu.tsx
│   │   │   ├── MegaMenuSection.tsx
│   │   │   ├── MenuItem.tsx
│   │   │   ├── KpiCard.tsx
│   │   │   └── DetailPlaceholder.tsx
│   │   ├── data/
│   │   │   ├── menu-data.ts    # 8개 카테고리 전체 메뉴 (화면정의서 기반)
│   │   │   └── kpi-sample-data.ts
│   │   ├── hooks/
│   │   │   └── useFavoriteStore.ts  # Zustand + localStorage
│   │   ├── lib/utils.ts
│   │   └── types/
│   │       ├── mes.ts
│   │       └── declarations.d.ts
│   ├── Dockerfile
│   ├── next.config.js
│   ├── tailwind.config.ts
│   └── package.json
└── docker-compose.yml
```

---

## 빠른 시작 (로컬 개발)

```bash
cd mes-portal
npm install
npm run dev
# → http://localhost:3000
```

## Docker 실행

```bash
# 프로젝트 루트에서
docker-compose up --build

# → http://localhost:3000
```

---

## 기술 스택

| 영역 | 기술 |
|------|------|
| Framework | Next.js 14 (App Router) |
| Styling | Tailwind CSS (커스텀 navy/blue/status 토큰) |
| State | Zustand (즐겨찾기 localStorage 영속화) |
| Icons | lucide-react |
| TypeScript | strict mode |
| 컨테이너 | Docker + Docker Compose |

---

## 구현 범위 (Step 1 MVP)

### 완료
- [x] 포털 메인 (실시간 KPI 요약 + 카테고리 카드)
- [x] 글로벌 네비게이션 (Header + 8개 카테고리 탭)
- [x] 카테고리 페이지 (좌측 메뉴 트리 + KPI + 메가메뉴)
- [x] 화면 DetailPlaceholder (SCR-090 공통 템플릿)
- [x] 통합 검색 (Header 드롭다운 + /search 결과 페이지)
- [x] MY 즐겨찾기 (별표 토글 → localStorage 영속화)
- [x] 8개 카테고리 전체 메뉴 (화면정의서 v1.0 기반)
- [x] 30개 KPI 샘플 데이터

### Step 2 예정
- [ ] NestJS + PostgreSQL API 서버
- [ ] 실제 WorkOrder / 생산실적 CRUD
- [ ] WebSocket 실시간 KPI 갱신
- [ ] Traceability / LOT 추적

---

## 디자인 토큰 (G-MES 4.0 참조)

```
navy-900: #111A3A  ← Header 배경
navy-800: #18244A  ← Nav 배경
blue-600:  #1976D2  ← 활성 탭 / 버튼
status-normal:  #22C55E
status-warning: #F59E0B
status-danger:  #EF4444
```
