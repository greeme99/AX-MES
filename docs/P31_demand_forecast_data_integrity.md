# P31 수요계획 데이터 정합성 및 내부 Snapshot 초안

## scm-fc-001 실모드

P31은 기존 `GET /api/production-orders` 계약만 사용한다. API에서 확인되는 ERP 오더 번호, 품목 코드/명, 품목 기본 단위, 계획수량, 납기일, 상태를 표시한다. 납기 필터는 API의 dueFrom/dueTo 계약을 사용하며, 표에는 ISO 연도-주차를 표시한다. API의 페이지 크기 한도(100)를 보이고 페이지 이동을 제공한다.

ProductionOrder의 planQty는 실제 판매·출하·소비 실적이 아니라 ERP 연계 생산 계획수량이다. 실모드에서 고객예측/영업예측의 임의 수량은 제거했다. 예측 snapshot과 실적에 공통인 품목·기간·단위·원천키가 없으므로 MAPE, Bias, 등급은 표시하거나 계산하지 않는다.

데모에서는 난수 대신 고정 수량 fixture만 사용하고 DEMO 라벨을 붙인다. 데모 fixture를 실모드 API 응답에 섞지 않는다.

## scm-fc-002 내부 초안

`DemandForecastModelDraft` 및 `DemandForecastSnapshotDraft`는 내부 수동 입력 초안이다. snapshot은 모델/품목/대상 ISO 연도·주차/수량/품목 기준 단위/기준시각/원천 메모로 기록한다. 단위 불일치, 존재하지 않는 ISO 주차, 음수 수량, 중복 모델·품목·주차·기준시각, 오래된 revision, 권한 없는 변경은 거절한다. 철회와 이력은 남긴다.

초안은 모델 계산/학습/실행/게시 결과가 아니며 ERP로 동기화하지 않는다. 모델별 snapshot 기록은 정확도 평가의 공통 대사키나 실제 수요 실적을 보장하지 않는다.

## 검증

- API 합성 PostgreSQL: 실제 ProductionOrder HTTP 조회의 품목·단위·수량·납기, 모델 권한, snapshot 단위와 ISO week/수량 검증, 중복, zero quantity, 철회 경합과 이력.
- 브라우저 합성 E2E: scm-fc-001 ERP 오더 표기 및 accuracy UI 부재, scm-fc-002 snapshot 초안 입력 및 권한 제어.
- additive migration은 P30 synthetic records 보존 및 신규 테이블만 추가한다.
- 전체 데모 메뉴 probe에서 고정 DEMO fixture 및 scm-fc-002 read-only 표시를 확인한다.

## 인접 mock/data scan

P31 기준 코드 검색에서 `Math.random`은 DemandForecastScreen의 무라벨 예측 수치 생성 외에 문서 업로드 식별자와 기존 alarm/maintenance 식별자 생성에 나타났다. 해당 사용처는 화면에 예측·실적 KPI를 만드는 데이터 경로가 아니라 식별자 생성 코드다. 이 patch에서 예측 숫자 생성은 demo-only deterministic fixture로 교체했다. 이 scan은 메뉴 전체에 존재하는 모든 외부/ERP mock data의 의미 검증을 뜻하지 않는다.

## 보류

- scm-fc-003 정확도: 모델 원천/version 시점과 실적 공통 대사키, 취소/변경 주문처리, 지표 분모/zero policy 승인 전까지 미구현.
- forecast quantity 단위 변환/환산 및 모델별 유효 기간 정책.
- 모델 운영, approval/publish, ERP/WMS actual demand sync.
