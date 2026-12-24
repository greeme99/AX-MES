# AX-MES P1 — 실제 PostgreSQL 업무 연계·거래 무결성

기준 main 34cc768. 별도 백엔드 PR (P0 포털 PR #3과 독립). 실운영과 동일한 NestJS HTTP 경로, PostgreSQL 16.16 격리 인스턴스, Prisma 실제 쿼리로 합성 데이터만 사용.

## 재현과 수정
기준 7개 테스트에서 모두 결함 재현:
- 수주 100 EA에 101 EA 작업지시 허용, 동시 75 EA 두 건으로 150 EA 초과.
- 공정 순번 1, 7인 라우팅에서 선행 미완료인데 후속 공정 시작 허용.
- 동시 시작 요청 둘 다 성공 및 이전 상태 반환.
- 검사 80 EA에 합격 81 EA 허용, 다른 WO 공정으로 NCR 등록 허용.
- 정상 경로에서도 변경 전 상태 반환으로 후속 진행 판단 오류.

수정: Serializable 트랜잭션과 bounded retry, WO 생성·생산오더 귀속의 동일 트랜잭션, 가용 잔량 제한, 취소 WO 제외, 실제 선행 순번 확인, 상태 조건부 갱신, 트랜잭션 안에서 응답 조회 및 커밋 후 KPI 알림. 검사 수량 보존(Decimal), NCR 작업지시/공정 일치, 제로 생산실적 거부.

백엔드 독립 설치는 기존 같은 저장소에 승인된 @ax/auth tarball 재사용. Docker 컨텍스트 내부 vendor, lock 기반 npm ci, 실제 빌드 엔트리 dist/src/main. Docker 런타임 자체는 미검증(이 환경에 Docker 없음). 기존 DB 스키마 마이그레이션과 운영 설정은 변경하지 않음.

## 11개 합성 데이터 HTTP E2E
| ID | 시나리오 | 기대 결과 |
|---|---|---|
| P1-01 | 수주 계획 초과 WO | 4xx, WO 미생성 |
| P1-02 | 동시 수주 할당 | 75 EA 한 건만 성공, 총 75 EA |
| P1-03 | 선행 공정 미완료 | 순번 1 미완료일 때 7 시작 금지 |
| P1-04 | 동시 공정 시작 | 1건만 성공, 노무기록 1개 |
| P1-05 | 검사수량 정합 | 검사수량 = 합격+불합격 위반은 미저장 |
| P1-06 | 다른 WO 공정의 NCR | 거부 및 미저장 |
| P1-07 | 수주→WO→공정실적→검사→NCR→LOT→WO 완료 | 정상 완료 96 EA, outbox 2개 |
| P1-08 | WO 보류 중 실적 | 4xx, 누적수량/실적 불변 |
| P1-09 | 실적/완료 경합 | 정상 직렬화, 완료 후 실적 금지 |
| P1-10 | Outbox INSERT 고의 실패 | 실적/수량 롤백, 재시도 성공 |
| P1-11 | 작업지시 취소 후 재할당 | 잔량 복구, 유효 WO 수량 100 EA |

실행: 새 로컬 mes_e2e PostgreSQL에만 DATABASE_URL 설정, MES_E2E=1, npm ci, npm run db:generate, npm run build, npx prisma db push --skip-generate, npm run test:e2e. 테스트는 localhost + 전용 DB명 + opt-in을 검사하고 매회 빈 격리 DB를 사용. CI는 Postgres 16 전용 서비스 사용. 실제 운영 DB에 db push 또는 test:e2e를 실행하지 말 것.

## 검증 및 후속
- 기준 0/7, 수정 후 11/11 통과 및 Nest build/TypeScript 통과.
- Outbox 실패 검사는 격리 DB에서 임시 제약으로 재현하고 finally에서 제거.
- 미검증: Keycloak 역할·권한 정책, 운영 JWT 비밀키/비밀번호 저장 전환, 실제 ERP 이벤트 전송 및 재시도·중복 제거, LOT 출하 차단, 재작업 프로세스 전체, 재고 이동 동시성. 우선 P1b RBAC/integrity 및 P2 물류·재고의 별도 회귀 PR로 진행.
