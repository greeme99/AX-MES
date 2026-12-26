# P53 OIDC 합성 인증 E2E와 운영 선행 조건

## 검증 범위와 제한

P53은 P51의 OIDC/JWKS 검증 경로에 격리된 테스트 발급자와 합성 RSA 키를 연결한다. 테스트 전용 JWKS는 127.0.0.1에만 열고 PostgreSQL은 CI의 ephemeral mes_e2e 데이터베이스만 사용한다. 운영 Keycloak, 운영 계정·토큰·데이터, 배포 환경은 접근하거나 변경하지 않는다.

HTTP와 Socket.IO에서 issuer, API audience, RS256 signature, exp, 필수 claim을 검증한다. 읽기 권한 토큰의 보호된 GET, viewer 쓰기 거부, 만료 후 socket 차단과 잘못된 토큰 handshake 거부를 확인한다. Portal의 NextAuth callback은 refresh 성공 시 access/refresh token 회전 계약을 합성 응답으로 검증한다. 이는 실제 Keycloak 서버 또는 실제 브라우저의 OIDC 로그인·PKCE callback E2E가 아니다.

P51의 별도 미해결 사항: legacy bearer는 브라우저 로그아웃만으로 서버에서 폐기되지 않고 고정 8시간 만료까지 재사용될 수 있다. denylist/세션 저장소 정책, 즉시 logout revoke 요구, refresh-token 관계와 감사 요건은 별도 운영 의사결정이다. 이번에는 임의 폐기 정책을 추가하지 않는다.

## 운영 설정 선행 조건

- API의 AUTH_MODE를 oidc로 전환하기 전에 OIDC_ISSUER와 OIDC_AUDIENCE를 실제 IdP 운영자와 확인한다. API audience는 추정하지 않는다. issuer/audience 설정 없이 strict oidc 모드는 시작을 거부한다.
- Portal의 KEYCLOAK_ISSUER, ax-mes-web client 등록, KEYCLOAK_CLIENT_SECRET 정책, redirect URI와 PKCE/public-vs-confidential client 결정을 확인한다.
- NEXT_PUBLIC_API_URL, FRONTEND_URL/CORS, NEXTAUTH_URL, NEXTAUTH_SECRET의 환경별 값과 HTTPS, 쿠키 SameSite/Secure, clock skew를 함께 점검한다. 비밀값은 공개·로그·PR에 넣지 않는다.
- DB migration은 P53에서 추가하지 않는다. 운영 전 API/Portal main tree, runtime env, network path, TLS/cert rotation and rollback plan을 배포 책임자가 확인한다. E2E green은 Keycloak 운영 준비나 실연동 증거가 아니다.
- P53은 #59 기반 stacked draft PR이다. 코드가 main에 반영되려면 부모 PR 순서와 exact-head CI 확인, 이후 별도 승인된 merge/deploy가 필요하다. 이 작업은 merge/deploy를 수행하지 않는다.

## 우선 현업/운영 결정 그룹

1. 출하 보류와 해제 (mfgq-014, qa-040): Shipment–LOT–Inspection–NCR 연결키, HOLD 진입 조건, 승인/해제 역할, 예외·재작업·이력 보존을 정한다.
2. 생산·품질 불량 대사 (mfgq-023): ProductionResult와 Inspection Fail 사이의 공통 작업/LOT/공정/단위/시점 키, 중복 정정과 책임 원천을 정한다.
3. 납기 및 생산계획 예외 (prod-003/004, scm-fc-003): 주문 납기 날짜/시간대, 계획 변경 권한, 예측 snapshot과 실적 대사 키·정확도 분모를 정한다.
4. 설비 가동/자원 제약 (eqp-033, mrm-042, prod-051): 사업장 달력·교대·계획시간 분모, 자원 소유자·용량·유효기간 및 승인 워크플로를 정한다.
5. 물류 이동·출하 정합성 (log-046, log-073, log-091): 계획·완료 timestamp와 허용 오차, 출하/생산 공통키, 재고 source-of-truth와 단위 기준을 정한다.

현재 P52 분류의 잔여 28개 B와 45개 C는 전체 placeholder 기능 완료로 산정하지 않는다. P53에서 새 메뉴 기능을 만들지 않는다.
