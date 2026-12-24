# P3b 운영 인증·API 세션 E2E (2026-12-24)

## 검증
실제 PostgreSQL 16.16 + NestJS P2 API `NODE_ENV=production` + Next.js production build + Chromium, 로컬 합성 관리자만 사용. Archive URL은 loopback 전용이고 인증 정보가 없어 전송 비활성. 실제 ERP/MES/Keycloak/운영 데이터 및 환경변수 변경 없음.

| 현장 케이스 | 기존 → 수정 후 |
|---|---|
| 로그인 없이 직접 메뉴 접속 | 로그인 리디렉션 유지 |
| 브라우저 직접 새로고침, Session API 응답 650ms 지연 | 작업지시 조회 실패 → 인증 토큰 주입 이후 업무 화면 로딩, 실제 목록 조회, 401 없음 |
| 잠긴 계정의 기존 세션으로 재접속 | 세션 유지 → API 401 시 세션 해제 및 로그인 이동, 세션 사용자 없음 |
| 운영 서명키 누락·고정 데모 키·너무 짧은 키 | 공개 고정 키/짧은 키 허용 → 실모드 비활성 및 HTTP 503 |
| 명시적 실모드 API 주소 누락 / SSO 전용 모드 | 데모 계정 또는 숨은 legacy 경로 허용 → 실패 처리 |
| OIDC refresh 실패·누락/만료 / Legacy 8시간 만료 | 만료 토큰 또는 권한 잔존 → 액세스 토큰·권한 제거 후 재로그인 |

인증 계약: 기존 0/6 → 수정 6/6. 브라우저: 기존 1/3 → 수정 3/3. 실모드 서명키 미설정 및 공개 데모 키로 실제 Next 서버 응답 503 두 경우 확인. 기존 P3 실거래 회귀와 데모 회귀를 별도 실행한다. API 401 시 이미 성공했을 수 있는 쓰기 요청을 자동 재시도하지 않는다(인증 초기화, 업로드 오류도 동일 처리).

## 운영 전 필수
- 실모드 `NEXT_PUBLIC_DEMO_MODE=false`, 정확한 API 주소, 신규 강한 `NEXTAUTH_SECRET` (32자 이상, 공개 데모 키 아님), 올바른 `NEXTAUTH_URL` 설정 여부 확인. 운영 값을 여기서 생성·변경하지 않았다. 기존 legacy 세션에 만료 정보가 없으면 재로그인 필요.
- `NEXT_PUBLIC_LEGACY_LOGIN=true`는 legacy 운영 정책을 명시적으로 선택한 환경에서만. SSO 전용 모드에서는 숨은 credentials 경로도 거부한다. Keycloak 실서버 연결·역할·토큰 갱신은 별도 현장 UAT 필요.
- P1b 백엔드의 최초 운영 관리자 생성은 `SETUP_ADMIN_SECRET` 헤더를 요구한다. 현재 포털 초기 설정 폼과 운영 승인된 생성 절차 연계는 후속 검증 과제. 비밀값을 공개 Next 환경변수/클라이언트 번들에 넣지 않는다.
- P0→P3→P3b portal과 P1→P1b→P2 backend 스택은 검토 후 통합; CI는 고정 P2 백엔드로 독립 실행한다. 실서비스 merge/배포 없음.

## 실행
`node --test tests/auth-contract.test.cjs tests/demo-contract.test.cjs` 및 새 로컬 `mes_e2e` DB와 `MES_E2E=1` 및 `MES_API_DIR`으로 `node e2e/live-session-flow.cjs`. 정확한 env 및 빌드 방법은 .github/workflows/mes-portal-e2e.yml 참조. 테스트 설정과 계정은 운영에 사용하지 않는다.
