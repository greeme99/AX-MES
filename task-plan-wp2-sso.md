# WP2-b Task Plan — MES SSO 전환 (OIDC/Keycloak)

난이도. **T2** (다중 파일·인증 경계 변경, 오류 시 전면 로그인 불가 위험). 근거 — 09 문서 §5 모델 할당 기준.
기준 문서. 08_IAM_SSO_설계서(Approved), 09_MES_수렴_PoC_계획서(Approved), ADR-006.

## 실사 결과 (2026-07-17)

| 영역 | 현황 | 시사점 |
|---|---|---|
| 프론트 인증 | next-auth 4.24 + CredentialsProvider(+데모 모드). accessToken을 api-client에 주입 | KeycloakProvider 내장 — 전환 비용 낮음 |
| 세션 소비 | useAuth 훅 1곳에 집중, 화면은 can(permission)만 사용 | 훅 인터페이스 유지 시 화면 수정 0건 |
| 백엔드 Guard | JwtAuthGuard가 사실상 무검증(MVP 주석 — 헤더 없어도 통과) | **보안 구멍. Keycloak JWKS 검증 도입이 시급** |
| 자체 토큰 | SHA-256+salt 해시, makeToken 커스텀(8h) | 과도기 병행 후 제거 |
| 역할 | DEFAULT_ROLES 6종(ADMIN/MANAGER/OPERATOR/QUALITY/MAINTENANCE/VIEWER) + permissions 문자열 | Keycloak 4단계 역할과 매핑 테이블 필요 |
| User 테이블 | 자체 User·Role — 시드 없음, setup으로 생성됨 | keycloak_sub 컬럼 추가, 프로파일 캐시 강등 |

## 설계 결정

1. **어댑터 유지 전략.** useAuth 인터페이스(AuthUser, can)를 변경하지 않는다. next-auth 콜백에서 Keycloak 클레임 → 기존 형태(roleCode, permissions)로 변환한다. 화면 무수정 = 성공기준 1(무중단) 달성 수단.
2. **역할 매핑 (Keycloak → MES permissions).** mes:admin→`*`, mes:supervisor→MANAGER 권한셋, mes:operator→OPERATOR 권한셋, mes:viewer→`*:read`. 매핑은 Configuration(파일)으로 외부화.
3. **Dual-mode 과도기.** `AUTH_MODE=oidc|legacy|dual` 환경변수. dual에서 Keycloak RS256 검증 실패 시 legacy 토큰 검증 시도. PoC 판정 후 oidc로 고정하고 legacy 제거.
4. **검증 로직은 packages/auth 소유.** JWKS 검증(jose)·클레임 파싱·역할 매핑 함수를 공통 패키지에 구현, mes-api는 얇은 NestJS Guard로 감싼다. 이후 MDM 서비스가 재사용.

## 작업 단계

```
1. [packages/auth] jose 기반 verifyAxJwt(JWKS)·클레임 파서 구현
   → 검증: 단위 테스트(유효/만료/서명오류/클레임 매핑) + tsc
2. [mes-api] AxJwtGuard 추가(dual-mode), JwtAuthGuard 교체, User에 keycloak_sub 마이그레이션
   → 검증: dev.admin 토큰으로 보호 API 200, 무토큰 401(oidc 모드), legacy 토큰 200(dual)
3. [mes-portal] KeycloakProvider 추가 + jwt/session 콜백 클레임 변환, 로그인 화면에 "SSO 로그인" 버튼
   → 검증: dev.admin 브라우저 로그인 E2E, useAuth.can() 동작 확인
4. [정리] AUTH_MODE=oidc 고정, 자체 login 경로 Deprecated, Runbook 기록
   → 검증: 기존 E2E 전건 + 자체 로그인 경로 차단 확인
```

단계별 독립 롤백 — 각 단계는 환경변수로 즉시 이전 동작 복원 가능해야 한다.

## 리스크

- next-auth 4.x의 Keycloak Provider는 confidential client 권장 — 웹은 public+PKCE이므로 client_secret 없이 동작 확인 필요. 문제 시 ax-mes-web을 confidential로 전환(서버사이드 next-auth라 secret 보관 가능) [확인 필요 — 3단계에서 판정].
- Socket.io 핸드셰이크 토큰은 WP2 범위 외(09 문서 리스크 표) — 후속.
