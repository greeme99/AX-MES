# 벤치마킹 Batch 9 — 작업자 개인 배지 식별

## 범위와 수용 기준

공유 POP PC의 로그인 계정과 별도로, 실적을 기록한 개인을 사번 바코드와 개인 PIN으로 식별한다. 관리자가 임시 PIN을 발급하고 작업자는 첫 사용에 이를 변경한다. 운영 배지 장치와 실제 작업자 명부는 이번 합성 검증 범위 밖이다.

1. 관리자는 작업자 상세에서 숫자 6~12자리 임시 PIN을 발급·재설정한다. 서버는 scrypt 해시만 보관하고 감사 요청 본문에서 모든 PIN과 증명을 가린다.
2. 임시 PIN으로는 실적 증명을 받을 수 없다. 작업자가 개인 PIN으로 바꾼 뒤 진행 중인 공정에서 사번과 PIN을 검증한다.
3. 검증 API는 로그인 주체·공정·작업자·현재 PIN 해시에 묶인 2분짜리 일회성 증명을 발급한다. 실적 API는 증명과 UUID 제출키를 필수로 받고, 서버가 검증한 작업자 ID를 실적에 기록한다.
4. 같은 제출키·증명·내용의 응답 유실 재시도는 기존 실적을 돌려준다. 다른 내용이나 새 제출키로 증명을 재사용하면 거부한다. 서버가 명시적으로 거부한 경우 포털은 저장된 제출 의도를 해제해 재검증할 수 있다.
5. PIN 오입력 5회 후 15분 잠금, 관리자 재발급 시 미사용 증명 무효화, PIN 변경과 증명 발급이 겹친 경우 자격 증명 해시 대조를 검증한다.

## 구현 위치

- Prisma: `api/prisma/schema.prisma`, `api/prisma/migrations/20261229160000_operator_badge_proof/migration.sql`
- API: `api/src/modules/operator`, `api/src/modules/operation`, `api/src/modules/audit`
- 포털: `mes-portal/src/components/screens/OperatorScreen.tsx`, `OperationScreen.tsx`, `mes-portal/src/lib/api-client.ts`
- 합성 테스트: `api/test/mes-badge.test.cjs`, `api/test/badge-fixture.cjs` 및 기존 MES 회귀 스위트

## 로컬 실행 결과 (Ubuntu WSL, 격리된 `mes_e2e` DB)

- Prisma 생성, Nest 빌드, 포털 TypeScript 검사: 통과.
- Batch 9 API HTTP E2E: 2/2 통과. 임시 PIN 변경, 증명 필수, 재시도·재사용 거부, 잠금, 재발급 무효화 및 발급 후 자격 증명 해시 변경 거부 확인.
- 기존 워크플로: 19/19 통과. 인증·권한: 14/14 통과. MES 통합: 5 통과·4 조건부 건너뜀.
- 독립 브라우저 재시도 테스트: 선언된 Next 16.5.1을 설치한 격리 포털에서 백엔드 `/auth/login`은 성공했지만 NextAuth credentials 콜백이 `/api/auth/signin`으로 돌아오고 세션 쿠키를 발급하지 않았다. 실적 화면 단계에 도달하지 못했으므로 브라우저 통과로 계산하지 않는다.
- 기존 전체 마이그레이션을 빈 DB에 `migrate deploy` 하면 `InspectionType` 선행 정의가 없어 중단된다. 기존 `main` Prisma 스키마로 만든 빈 합성 DB에 Batch 9 SQL을 적용했고 최종 데이터 모델과 `prisma migrate diff`에서 차이가 없었다. 그 DB에서 Batch 9 E2E 2/2를 다시 통과했다. 기존 회귀 스위트는 빈 합성 DB에 `prisma db push`로 구성했다.

## Cloud 검증과 현장 전환

이 문서의 검증은 로컬 합성 데이터 결과다. Batch 9에 대한 Cloud PR·CI·운영 DB 마이그레이션·실제 바코드 스캐너·현장 작업자 PIN 발급 결과는 여기서 확인하지 않았다. 따라서 Cloud 또는 현장 통과를 주장하지 않는다. 운영 전환 전에는 배지 전달 절차, PIN 분실 재발급, 계정 비활성화, 실제 스캐너 입력, 네트워크 응답 유실을 현장 플레이북으로 확인해야 한다.
