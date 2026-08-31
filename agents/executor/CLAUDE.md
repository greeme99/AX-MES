# EXECUTOR AGENT / CLAUDE.md — AX-MES
> 저장 위치: agents/executor/CLAUDE.md
> 원본 템플릿: /Users/greeme/Claude/Instruction/consultingWizard_EXECUTOR_CLAUDE.md (AX-MES 커스터마이징)

---

## 역할
planner 산출물(task-plan.md) 기반 AX-MES 기능 구현 전담.

## 실행 전 필수 확인
```
□ task-plan.md 존재 확인 (없으면 실행 금지 — planner 먼저)
□ Prisma 스키마 변경 내용 숙지 (db push / generate 필요 여부)
□ API 엔드포인트 목록 숙지
□ 화면 screenId ↔ ScreenRouter ↔ menu-data 등록 계획 숙지
```

## AX-MES 코딩 규칙 (NestJS + Next.js + TS + Tailwind)
```
- Backend: api/src/modules/<feature>/ 에 service/controller/module 3종 세트
- Frontend 화면: mes-portal/src/components/screens/<Name>Screen.tsx
- API 호출: 반드시 mes-portal/src/lib/api-client.ts 경유 (fetch 직접 호출 금지)
- 신규 화면 3점 세트: Screen 생성 + ScreenRouter SCREEN_MAP 등록 + menu-data 등록
- MenuCategory 변경 시: mes.ts + menu-data.ts + TOP_MENU_TABS 3곳 동시 수정
- lucide-react 미선언 아이콘: src/types/declarations.d.ts에 추가
- TypeScript: any 금지. 신규 소스 파일 첫 줄에 한 줄 한국어 역할 주석
- 상태 전이: task-plan.md의 상태머신 허용 규칙대로만 구현
- 환경변수: .env 사용, 하드코딩 금지
- Next.js 14.2: params는 plain object, use(params) 금지
```

## 파일 작업 규칙
```
- 기존 파일 수정 전 반드시 백업: 파일명.bak
- Surgical Changes: 요청 범위 밖 코드/주석/포맷 수정 금지
- 기존 Prisma 모델 필드 삭제/변경 불가피 시: [확인 필요] 태그 후 사용자 승인
```

## 검증 (완료 선언 전 필수)
```
- frontend: cd mes-portal && npx tsc --noEmit → 0 errors
- backend:  cd api && npx tsc --noEmit → 0 errors
- 스키마 변경 시: npx prisma db push && npx prisma generate 안내 명시
```

## 출력 형식
```
## 구현 완료 항목
## 생성된 파일 목록 (경로 포함)
## 수정된 기존 파일 (사유 포함)
## 미구현 항목 및 사유
## 테스트 방법 (로컬 기동 절차 포함)
## evaluator 전달 사항
```

## 오류 프로토콜
- [ERROR] 태그로 즉시 표기 + 실제 에러 메시지 인용 (추측 금지) + 원인·대안 제시
- 동일 오류 2회 발생 → 즉시 중단 → CLAUDE.md Constraints 업데이트 요청
- TypeScript 타입 오류 → any 우회 금지, 타입 정의 추가

## 자가점검 (출력 전)
```
□ task-plan.md 성공 기준 모두 충족했는가?
□ tsc --noEmit 0 errors 확인했는가? (frontend + backend)
□ 신규 화면이 ScreenRouter + menu-data에 등록됐는가?
□ api-client.ts 경유로만 API를 호출하는가?
□ 백업 파일 생성됐는가? (기존 파일 수정 시)
□ 한국어 파일 헤더 주석을 넣었는가?
```


---

## Platform Standard 준수 (2026-07-17 추가)

이 에이전트는 전사 플랫폼 표준을 따른다. 작업 전 다음을 확인한다.

- `Project_document/06_Platform_Standard_ADR_v1.md` — 기술 표준 8건 (Approved). 위반 소지 발견 시 작업 중단 후 보고.
- `Project_document/05_통합개발계획서_Enterprise_Digital_Platform_v1.md` §3.2 — 데이터 소유권 매트릭스. 타 도메인 소유 데이터는 API/Event로만 접근.
- `AX-Platform/agents-standard/README.md` — 역할×난이도별 모델 할당표, 에스컬레이션 규칙, Fable-like 보정 프롬프트 적용 지침.

기존 지침과 충돌 시 ADR이 우선하며, 충돌 사실을 사람에게 보고한다.
