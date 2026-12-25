# P14 설비·문서·AI·대시보드 합성 E2E

기준: AX-MES PR #21 head `a3bc72234d0a67f617767e46e80172bb8f2adfd5`. 모든 쓰기는 새 로컬 PostgreSQL `mes_e2e`와 합성 계정·설비·문서로만 수행했다.

## 확인한 흐름

- PM 요청 생성, 설비별 상태 조회, REQUESTED → IN_PROGRESS → COMPLETED, 시작/완료 시각과 다운타임 기록, 종료 건 재시작 거부, 작업자 권한 변경 거부
- 문서 작성 권한, 제목 검색, DRAFT → REVIEW → APPROVED, JWT 사용자 기준 승인자/시각 기록, 승인 우회 차단, 승인 후 OBSOLETE 처리 및 요약 집계
- 실행 중 설비 상태와 PM 집계를 KPI dashboard 응답과 DB 집계로 대조, Tact Time 및 생산분석 응답 확인
- AI health/요약/히트맵/추이/이상탐지 응답. AI 서비스 미기동 시 fallback 표시와 빈 데이터 확인

초기 실행에서 DRAFT 문서를 바로 승인할 수 있음을 재현해 `approve`가 REVIEW만 허용하도록 제한했다. 직접 APPROVED 생성/수정 및 본문 승인자 위조도 차단했다. API E2E 4/4와 실제 Chromium 업무 흐름 4/4가 통과했다. AI 서비스는 테스트 환경에 없어 모델 예측 정확도나 실서비스 연결은 검증하지 않았다. 브라우저 E2E에서 AI fetch에 bearer token이 빠져 401이 나고 fallback 응답을 연결 성공으로 표시하던 문제도 재현해, 현재 세션 토큰 전달 및 fallback 상태 판정을 수정했다.

브라우저 업무 흐름은 PM 등록·작업 시작·완료, SOP 등록·검토·승인·폐기, AI 200 fallback과 시뮬레이션 안내, 생산 대시보드 실시간 socket KPI 연결을 확인했다. 모든 쓰기는 합성 데이터다.

## 범위

이 결과는 합성 PostgreSQL/Nest/Next/Chromium E2E다. 실제 운영 데이터, 전표, 재고 반영, 파일 저장소, AI 모델, 운영 계정 및 배포를 검증하거나 변경하지 않았다. P13에서 확인된 MES 메뉴 164개 중 실제 구현 45개와 placeholder 119개를 구분한다. 이번 P14는 구현된 PM/문서/AI 품질/KPI 경로를 확인했으며, placeholder 메뉴는 완료로 계산하지 않는다.

재현: API 디렉터리에서 `MES_E2E=1 DATABASE_URL=postgresql://mes_test@127.0.0.1:<port>/mes_e2e node --test test/mes-p14-operations.test.cjs` (반드시 새 로컬 합성 DB 사용).
