# AX-MES P1b — 인증/권한·내부 이벤트·계정 보호

P1 PR #4의 실제 PostgreSQL 검증 위에 별도 스택 PR. 합성 데이터만 사용했으며 운영 계정/비밀값/설정은 읽거나 변경하지 않았다.

## 실제 재현
기준 HTTP 테스트 8개 중 6개 실패: 익명 쓰기, 조회 전용 쓰기, 작업자의 사용자 관리, 잠금 이후 토큰, 만료 토큰, 무인증 내부 이벤트. 정상 관리자/조회 및 health는 성공.

## 보완
- Legacy/dual 개발은 익명 읽기만 호환. 운영·OIDC 환경은 익명 업무 접근 차단. 쓰기는 명시적 도메인 권한(운영 가이드의 기존 역할), 메타데이터 없는 쓰기는 관리자 전용. OPERATOR는 실적 등록 가능하지만 상태 변경, 관리자 기능 불가.
- Legacy 토큰은 서명 검증, 8시간 유효기간, 유저 상태와 현재 DB 역할 권한 재조회; 고정 기본 JWT secret 금지 및 32자 이상 구성 필요.
- PLM/PPMRP/MDM/HRP 내부 이벤트는 인증 헤더와 환경별 비밀값의 일치 필요. 비밀값 미설정은 실패. Health ping 공개 유지, 품질 AI 결과는 운영 인증 적용.
- 신규 비밀번호에 고유 salt + async scrypt (OWASP N=2^15/r=8/p=3), 기존 SHA-256 해시는 정상 로그인에서만 무중단 점진 전환. 초기 관리자는 serializable transaction으로 단일 생성; 운영에서 별도 설정 비밀값과 요청 검증 필요.
- 기본설정 예제에는 실제 비밀값 없음. [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) 참고.

## 검증
격리 PostgreSQL 16.16 + Nest HTTP API에서 AUTH-01~14 및 P1 업무 회귀 11개 통과. 초기 관리자 동시 생성 시 한 계정만 성공. 신규 DB 계정과 예전 해시는 테스트용 합성 데이터.
- AUTH-01~03: 익명/VIEWER/OPERATOR 쓰기 제한
- AUTH-04~06: 정상 권한, 잠금·만료 토큰
- AUTH-07~10: 내부 이벤트 비밀값/미설정, health 및 운영 익명 접근
- AUTH-11~12: 작업자 실적 권한, JWT 설정
- AUTH-13~14: 점진 해시 전환/고유 salt, 운영 최초 설정 보호

## 운영 이관 게이트 (자동 적용 금지)
- 운영 배포 전 JWT_SECRET(32자 이상), 같은 INTERNAL_EVENT_SECRET을 승인된 relay sender와 MES receiver에 안전하게 등록하고, 운영 초기화가 필요할 경우 SETUP_ADMIN_SECRET을 운영 책임자가 승인된 방식으로 전달. 기존 사용자의 토큰/연동 시크릿 회전과 앱 로그인 및 지원 기능 영향 점검.
- 인증 비밀값이 없는 기존 서버는 의도적으로 실패한다. 건강검진 endpoint ping은 공개 유지. 개발 익명 읽기 호환은 운영에 적용하지 않는다.
- 실제 Keycloak 발급·사용자 role/plant 범위, CSRF/세션/로그인 rate limit, 프론트 NextAuth secret, ERP/SCADA sender 연결 및 최초 설정 UX와 기타 권한별 화면 UI는 별도 UAT. 기존 read-only 역할의 세부 읽기 범위와 관리자 기본 권한(예: 알람 확인) 업무 정의 필요.
