# Batch 10 — 자재 LOT 투입 직전 스캔·대조·차단

## 파일럿 수용 범위

- `MES_MATERIAL_SCAN_GATE=required`인 P01 파일럿에서 양수 실투입 생성·수정은 `AX1|MAT|P01|WMS_LOT_UUID` 라벨 스캔 증명이 있어야 한다.
- MES 품목의 MDM UUID와 현재 유효 BOM의 구성품, WMS LOT의 회사·창고·품목·유효기간, WMS 재고 조회 시점의 LOT 가용 수량·단위를 대조한다.
- 일회성 60초 증명은 사용자·WO·품목·수정 대상·수량·LOT·BOM·창고에 묶인다. 저장 시 소비하고, WMS LOT UUID와 추가 검증 증거를 기록한다.
- WMS 연결·응답·설정 오류, BOM 부재·중복, 부족·만료 LOT는 양수 실투입을 차단한다. 증거가 남은 투입 행은 삭제할 수 없다.

## 설정 및 적용 경계

`MES_MATERIAL_SCAN_GATE=required`, `MES_PILOT_PLANT_CODE=P01`, `WMS_API_URL`, `WMS_BEARER_TOKEN`, `WMS_WAREHOUSE_ID`, `WMS_COMPANY_CODE`를 설정해야 한다. WMS 원천 URL은 HTTPS여야 하며, 합성 테스트에서만 loopback HTTP를 허용한다. 미설정 상태에서는 게이트가 비활성으로 기존 기록 흐름이 유지된다. 실운영 활성화 전에는 WMS 계정·회사·창고·MDM 품목 매핑을 현장 계약으로 검증해야 한다.

WMS `GET /api/v1/lots`와 `GET /api/v1/stock`의 **조회 시점** 스냅샷만 사용한다. WMS 투입 예약·차감 API는 연결되지 않았으므로 동시 투입 시 가용 수량을 보장하지 않는다. LOT 목록은 최대 200건 응답이어서 그 밖의 유효 LOT는 조회되지 않으면 차단된다. WO에 고정된 승인 BOM 버전도 아직 없고, 저장 시 현재 유효 BOM의 ID만 재대조한다. 따라서 전 공장 genealogy, 재고 원장, 품질 판정 또는 벤치마크 전 기능 동등성을 뜻하지 않는다.

## 로컬 합성 검증

- 격리 PostgreSQL `mes_e2e`와 로컬 합성 WMS HTTP 서버 사용. 실제 WMS·운영 자재 데이터 사용 없음.
- `api/test/mes-material-scan.test.cjs`: 2/2 통과. 직접 양수 저장 거부, 정상 스캔·증거, 재사용 거부, 수정 재검증, 삭제 거부, 잘못된 라벨, 만료일 형식·만료·부족·WMS 장애·BOM 부재·검증 후 BOM 변경 차단.
- `api/test/mes-material.test.cjs`: 기존 자재 기능 회귀 8/8 통과. 게이트 미활성 조건.
- Nest API 빌드 및 Portal TypeScript 검사 통과. 브라우저 E2E와 실제 스캐너 검증은 미실행.
- 별도 합성 DB `mes_b10_migration`에 HEAD 스키마를 만든 뒤 Batch 9·10 SQL을 순서대로 적용했고, 최종 Prisma 스키마와 `migrate diff` 결과 차이 없음.
- 전체 빈 DB `prisma migrate deploy`는 기존 `20261225130000_inspection_mapping_draft`에서 `InspectionType` 선행 타입이 없어 실패. Batch 10 이전 마이그레이션 계보 문제로 운영 배포 차단.

## Cloud·배포 상태

Cloud PR CI, Cloud E2E 및 운영 환경 실행 결과는 확인하지 않았다. Batch 10 변경은 로컬 작업 트리의 미커밋 구현이며 배포하지 않았다. Batch 9의 미커밋 변경과 같은 트리에 있으므로 릴리스 전 변경 범위와 선행 마이그레이션을 정리해야 한다.
