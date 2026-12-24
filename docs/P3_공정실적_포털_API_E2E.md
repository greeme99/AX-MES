# P3 공정실적 화면 ↔ MES API E2E (2026-12-24)

## 현장 상황·검증 결과
실제 Chromium/Next.js 생산 빌드에서 합성 계정으로 로그인하고, P2 백엔드의 신규 PostgreSQL 16.16 DB 및 실제 Nest REST API를 사용했다. 운영 ERP/MES/SSO 및 운영 DB 접근 없음.

| Case | 현장 시나리오 | 기존 → 조치 후 |
|---|---|---|
| P3-01 | RELEASED 작업지시를 작업자가 선택하고 첫 공정 착수 | 목록 누락 → 실제 공정 IN_PROGRESS 및 DB 변경 검증 |
| P3-02 | 공정 카드에서 조립 공정 및 작업장명 확인 | 공정 1, 작업장 누락 → 실제 공정명·작업장 표시 |
| P3-03 | 실적 네 건(양품 각 10, 불량 각 1) 누적 조회 | 양품 0/불량 0 → 40/4 (최근 3건 목록 합산 금지) |
| P3-04 | 불량 코드 SOLDER 포함 실적(양품 5, 불량 2) 입력 | 400 property defectReason should not exist → 201, DB 45/6 및 불량 코드 저장, 화면 45 갱신 |

기존 0/4, 수정 후 4/4 성공. API 원장 계약(actualQty, defectQty, routingStep.operationName, workCenter, defectCode)과 포털/데모 데이터/공정 상세·검사 공정 선택을 일치시켰다.
- 실제 API 응답의 Decimal 수량은 문자열 또는 숫자이며, UI는 명시적 숫자 변환을 사용한다.
- LOT 추적 데모의 actualQty 의미를 실제 API의 양품 누계와 일치시켰다.
- 데모 쓰기 금지와 실제 API 경로 유지. RELEASED/IN_PROGRESS 각각 30건 조회 제한은 기존 선택 UI의 범위이며, 서버 검색/페이지네이션 확장은 별도 과제다.

## 재현
`mes-portal/e2e/live-operation-flow.cjs`는 로컬 신규 mes_e2e DB와 MES_E2E=1만 허용한다. `MES_API_DIR`로 P2 백엔드의 api 절대 경로를 지정하고, 4000 포트 Nest API와 3101 포트 포털을 기동한다. 포털 빌드의 NEXT_PUBLIC_DEMO_MODE=false, NEXT_PUBLIC_API_URL=http://127.0.0.1:4000, NEXT_PUBLIC_LEGACY_LOGIN=true는 **격리 테스트 전용 설정**. 실제 Keycloak SSO/운영 환경값을 변경하지 않는다. GitHub Actions는 별도 PostgreSQL 서비스와 고정 백엔드 P2 커밋을 사용한다.
- P0 PR #3 → P3, 백엔드 PR #4 → #5 → #6 승인/통합 후 Pin을 통합 참조로 정리.
- 다음 장애 예방: 로그인·토큰 준비 시점과 401 UI의 실제 운영 정책, Keycloak 계정/role 및 API 계약 추가 검증, 출하/재고 연계 설계. 현재 122개 메뉴는 미구현 상태이며 본 PR은 이를 구현했다고 주장하지 않는다.
