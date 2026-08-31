# SESSION LOG
<!-- Append-only. One entry per session. Newest at top. -->
<!-- Format: ## YYYY-MM-DD | topic | [skills_created] | [memory_updated] -->

---

## 2026-07-07 | AX-MES 프로젝트 하네스 + Hermes 루프 셋업 | [skills_created: none] | [memory: updated]

**주제:** Projects/AX-MES 신규 프로젝트 폴더에 하네스 서브에이전트 구성 + Hermes 학습 루프 적용 (구 AX-MES-Portal 이관 대기 중 선행 작업)

**수행 내용:**
- Instruction 폴더 md 8종 검토 (Harness_CLAUDE.md, consultingWizard planner/executor/evaluator, Karpathy 4원칙, 한글보정 등)
- agents/planner|executor|evaluator/CLAUDE.md 생성 — MES 스택(NestJS+Prisma+Next.js)에 맞게 커스터마이징 (상태머신, ScreenRouter 3점 세트, tsc 0 errors, api-client 경유 규칙 반영)
- hermes-cowork/ 전체를 Projects/AX-MES/hermes-cowork/로 복사 (프로젝트 스냅샷)
- AX-MES/CLAUDE.md 하단에 하네스 절차 + Hermes addon 블록 추가

**핵심 인사이트:**
- AX-EIS와 동일 패턴 재사용 (프로젝트별 hermes-cowork 스냅샷 + CLAUDE.md addon) — 2회 반복된 셋업 패턴이므로 차후 스킬화 후보
- evaluator 무결성 기준을 MES에 맞게 재정의: 기존 Prisma 모델 파괴 금지 + tsc 0 errors를 Pass 조건에 포함

**후속 진행 (동일 세션, Phase A 완료):**
- [x] 이관 완료 확인 (api/, mes-portal/, api-ai/ 도착) + 명세서 3종 분석 (개발명세서 v2 / DB ERD / API 상세본)
- [x] 갭 분석 G1~G10 → task-plan.md 산출, 사용자 승인 (Phase A + 알람 병행 이중화)
- [x] Prisma 5종 신규 모델 (InventoryStock/StockMovement/Wip/Alert/AuditLog) + InventoryModule/AuditModule/AlertController
- [x] InventoryScreen(log-060, 탭3+모달) + inventoryApi + seed Section 15 + DECISION_LOG/LESSONS.md
- [x] 검증: FE tsc 0 errors, BE 오류는 prisma 미생성 4파일 국한 확인
- 교훈: 샌드박스 prisma generate 불가(binaries 403) → tsc 오류 분리검증 필수. nullable compound unique upsert 불가

**후속 진행 (동일 세션, Phase B 완료):**
- [x] run_server.command 원클릭 검증 스크립트 (PG 기동→prisma push/generate→시드 선택→API+포털→브라우저)
- [x] ChunkLoadError 조치: 이관 시 복사된 .next 캐시가 원인 → 스크립트에 자동 정리 추가
- [x] Phase B: ProductionOrder(상태머신+오더→WO 생성) + IntegrationModule(ERP orders/items sync 멱등) + Machine 이벤트 수신(202/STATUS 상태머신/ALARM 알람)
- [x] ProductionOrderScreen (scm-ord-001/002) — ERP 동기화 시뮬레이션 버튼 포함
- [x] MachineService logger 미정의 실버그 1건 수정. FE tsc 0 errors
- 발견: 사용자가 로컬에서 prisma generate 실행 → Phase A 백엔드 오류 해소 확인됨 (이중 검증 패턴 유효)

**다음 세션 액션:**
- [ ] 로컬 run_server.command 재실행 → 생산오더 화면 + ERP 시뮬레이션 검증
- [ ] Phase C (메뉴권한 매트릭스 + Auth refresh/me + 역할 8종) 착수 여부
- [ ] curl 기반 설비 이벤트 수신 테스트 (POST /api/machines/events)

---

## 2026-07-07 | AX-EIS 프로젝트 셋업 + Hermes 루프 적용 | [skills_created: none] | [memory: updated]

**주제:** Projects/AX-EIS 프로젝트 셋업, Hermes 학습 루프 적용, 작업지침서 기반 진행 상태 진단

**수행 내용:**
- 프로젝트 폴더 /Users/greeme/Claude/workspace/AX-EIS 구성 완료 (EIS_개발문서, EIS_참조, 프로토타입, v1.1 문서 5종)
- hermes-cowork/ 전체를 Projects/AX-EIS/hermes-cowork/로 복사 (프로젝트 스냅샷)
- 작업지침서(Claude_EIS_작업지침서_마스터플랜보완_v1.md) 5대 보완사항 검증 → v1.1 문서 5종에 모두 반영 확인

**핵심 인사이트:**
- v1.1 문서는 이미 지침서 보완 완료. 남은 갭은 프로토타입 쪽: 생산·출하 관제 화면 부재(영업 화면으로 대체돼 있음), 전략과제/이슈 보드·이슈 등록 UI 부재, 공통 필터(사업부/공장/고객/제품군)는 월 필터만 구현
- Sprint 기준: S1 완료, S2/S3 부분 완료, S4(API/DB/캐시/권한) 미착수
- /Users/greeme/Claude 루트는 보호 경로 겹침으로 마운트 불가 → 하위 폴더 단위로만 연결 가능

**후속 진행 (동일 세션):**
- [x] Gap 분석 보고서(06_GAP분석_다음스텝_v1.md) 작성 — KPI 커버리지 36%, 정합성 3건, DEC 6건 도출
- [x] 문서 v1.2 4종: KPI 사전 29개 전수(예외 기준값+DD차원), DS-007/008, SCR-007/008, FN-015
- [x] DEC-001~007 전부 확정: 경영층 전용 / 샘플데이터 / 경영관리 승인 / 이슈·액션만 쓰기 / Recharts / 재무KPI 중급 / 영업화면 중급 승격
- [x] eis_prototype_v2.html: 생산·출하 관제(공장 필터+지연오더), 이슈·액션 보드(3단계 상태, localStorage), 이슈 등록 모달, drill-down→이슈 등록 UX

**후속 진행 2 (동일 세션, ①②③ 완료):**
- [x] ① v2 QA: jsdom 스모크 테스트 25건 PASS. 버그 2건 수정 — print CSS 변수 선언 오류(v1부터 존재), GF 상수 TDZ(INIT보다 뒤에 선언돼 로드 실패 → setMonth 앞으로 이동)
- [x] ② 공통 필터: 대시보드에 사업부/고객/제품군 셀렉트 + 초기화. 비중 환산(GF_FACTORS) + 결정적 세그먼트 편차(gfHash). 필터 라벨 표시, 매출 차트/수주잔량 스케일링
- [x] ③ eis-backend/ 스캐폴드: NestJS+pg+ioredis, tsc 0오류. 캐시 A~D등급 인터셉터(§12), RbacGuard(DEC-004 이슈만 쓰기), KPI/이슈 API(§7~9), 스키마+시드 SQL(프로토타입 수치 정합), docker-compose
- 교훈: file:// 은 Chrome 확장에서 차단 → 프로토타입 QA는 jsdom 스모크 테스트가 표준 경로. 스크립트 중간 INIT 호출이 있으므로 새 const는 반드시 INIT 이전에 선언

**후속 진행 3 (동일 세션, Sprint 4 검증 + v3 완료):**
- [x] 백엔드 실기동 검증: embedded-postgres(무루트)로 샌드박스에서 API 부팅, curl 8개 시나리오 전부 통과 (403 권한, 상태이동, 재오픈, KPI 사전, 공장필터)
- [x] Resilience 보강: Redis 미가동 시 캐시 우회(get catch→miss, retryStrategy null), invalidate try/catch
- [x] eis_prototype_v3.html: API 자동 감지(detectApi) → 생산·출하+이슈 보드 live 전환, 미가동 시 v2 폴백. 배지/푸터 상태 표시
- [x] QA v3: jsdom 13건 PASS (오프라인 폴백 4 + 라이브 9). 버그 1건 수정: /production/summary 응답이 {trend,latest} 객체인데 배열로 처리
- 교훈: 샌드박스는 root 없음(apt 불가)→embedded-postgres 사용, bash 호출 간 백그라운드 프로세스 소멸→기동·검증·종료를 단일 호출로

**다음 세션 액션:**
- [ ] 사용자 로컬에서 docker compose up + v3 브라우저 확인
- [ ] 배치 적재 잡 설계 (UniERP 추출 뷰 — 책임부서 협의 필요)
- [ ] 생산 계획/실적 수량 fact 컬럼 확장 (계획vs실적 차트 API화)

---

## 2026-06-22 | Hermes Cowork 폐쇄형 학습 루프 구현

**주제:** Cowork 환경을 Hermes Agent 스타일의 성장형 에이전트로 설정

**수행 내용:**
- NousResearch/hermes-agent GitHub + 공식 문서(Memory, Skills, Curator) 분석
- Hermes 폐쇄형 학습 루프 5개 레이어 파악:
  1. Persistent Memory (MEMORY.md + USER.md)
  2. Skills System (자율 생성 + 자기 개선)
  3. Curator (백그라운드 스킬 유지보수)
  4. Session Search (FTS5 세션 이력 검색)
  5. Background Self-Improvement Review (매 ~10턴 자동 리뷰)
- Cowork 구현체 설계 및 파일 생성 완료

**생성된 파일:**
- `MEMORY.md` — 에이전트 노트 (2,200자 한도)
- `USER.md` — 유저 프로파일 (1,375자 한도)
- `SESSION_LOG.md` — 세션 이력 (현재 파일)
- `SKILLS_USAGE.json` — 스킬 사용 추적
- `curator/SKILL.md` — Curator 스킬
- `CLAUDE_HERMES_ADDON.md` — CLAUDE.md에 추가할 학습 루프 지침

**핵심 인사이트:**
- Hermes의 핵심은 "frozen snapshot + 백그라운드 포크" 패턴 → Cowork에서는 CLAUDE.md 지침 + 스케줄 태스크로 근사 구현
- 스킬 생성 트리거: 복잡 태스크 완료, 동일 패턴 2회 이상 반복, 유저 명시적 요청
- Curator는 inactivity-triggered, deterministic prune + optional LLM consolidation 두 단계

**다음 세션 액션:**
- [ ] CLAUDE.md에 Hermes addon 블록 추가 확인
- [ ] 첫 번째 세션 후 MEMORY.md 업데이트 검증
- [ ] 스킬 자동 생성 트리거 테스트

---
<!-- 세션 추가 방법: 위 포맷을 복사해 이 줄 위에 붙여넣기 -->
