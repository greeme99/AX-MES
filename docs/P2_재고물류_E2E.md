# P2 재고·물류 실거래 플레이북 (2026-12-24)

## 현장 적용 범위
- 창고 담당자가 품목·저장 위치·LOT를 확인해 입고/출고/이동을 처리한다. 재고 원장과 잔량은 하나의 DB 거래로 일치해야 한다.
- API: POST /api/inventory/movements, GET /api/inventory/stocks, GET /api/inventory/movements. 테스트는 별도의 신규 PostgreSQL 16 DB와 합성 품목, Nest HTTP로 실행한다.
- 기준: qty > 0, 소수점 이하 3자리(Decimal(15,3)); 기존 ADJUST는 양수 증가만 지원. 가용재고에 대한 할당·예약 소비 정책은 확정하지 않는다.

| Case | 현장 상황 | 성공 기준 |
|---|---|---|
| INV-01 | 한 창고에 동시 입고 15+20 (기존 10) | 최종 45, 원장 3건 |
| INV-02 | 현재 100에서 두 작업자가 각 75 출고 | 한 건만 성공, 잔량 25 |
| INV-03 | LOT 미관리 품목 신규 동시 입고 | 동일 품목/위치/NULL LOT 1행, 합계 30 |
| INV-04 | 같은 LOT 신규 동시 입고 | 두 요청 성공, 재고 1행 |
| INV-05 | 100에서 35를 WH-A→WH-B | 65/35, 동일 LOT, 같은 참조번호 이력 2건 |
| INV-06 | 동일 위치 이동 입력 실수 | 400, 원장 및 잔량 불변 |
| INV-07 | 부족 출고·0·음수·목적지 누락 | 거절, 불필요한 재고/원장 생성 없음 |
| INV-08 | 원장 DB 정밀도 초과 수량 | 거절, 반올림에 의한 이력 불일치 방지 |
| INV-09 | 소수 재고 전량 출고 | 0, 정확한 수량 및 원장 |
| INV-10 | 과거 NULL LOT 중복 행 발견 | 409, 임의 정산/삭제 없음 |
| INV-11 | 이동과 출고 동시에 원천 100 중 80 사용 | 한 건만 성공, 각 위치 원장과 잔량 일치 |
| INV-12 | 목적지 저장 실패(시험 DB 전용 제약) | 원천 차감 및 원장 전체 롤백 |

## 확인 결과
기존 P1b 기준 4/12 성공, 8/12 실패. 실제 동시 입고 45 기대 대비 30 저장, 동시 출고 2건 성공, NULL LOT 2행 생성, named LOT 충돌 500 등 확인. P2 반영 후 12/12 성공.
- 기존 Serializable 재시도 유틸리티 재사용, 이동 양쪽 및 원장 원자성 유지, Decimal 연산 사용.
- 모든 신규 API 거래의 NULL LOT 경합 방지 및 과거 중복은 409 반환. 기존 DB 스키마의 nullable unique는 직접 SQL/외부 로더의 NULL 중복까지 막지는 못한다. 운영 데이터의 중복 여부에 대한 사전 읽기 전용 점검 및 정산 승인 후 DB 차원의 NULLS NOT DISTINCT 또는 부분 unique 도입 검토가 필요하다. 자동 정산/삭제 없음.
- 합성 데이터로만 확인. DDL은 시험 DB에만 사용. 실서비스 DB, ERP, 외부 WMS 및 운영 배포 변경 없음.

## 운영 전 점검
1. 기존 운영 재고의 중복 키 확인(읽기 전용, 승인된 연결에서만): `SELECT "itemId", "locationCode", "lotNo", COUNT(*) FROM "InventoryStock" GROUP BY 1,2,3 HAVING COUNT(*) > 1;`
2. 실제 현장 실사/원장 근거로 중복 정산 책임자와 승인 절차 정의. 생산 LOT, 단위/배수 및 할당·반납 기준 확인.
3. 현재 Shipment/LogisticsMove 컨트롤러는 조회만 제공하며 WO 완료·자재투입과 StockMovement 간 자동 거래 연계가 없다. 따라서 출하 확정/부분출하, ERP/WMS 문서 대응, 완제품 입고 및 LOT 기반 출고는 다음 별도 설계/검증 과제다. 임의 출하 차감이나 주문 연계는 만들지 않았다.

## 재현 방법
`cd api && npm ci && npm run db:generate && npm run build`
새로 만든 로컬 `mes_e2e` DB URL과 `MES_E2E=1`로 `npx prisma db push --skip-generate`, `node --test test/mes-inventory.test.cjs`. 운영 DB 금지. CI는 전용 PostgreSQL 16 서비스로 inventory/workflow/auth 각 독립 검증.
