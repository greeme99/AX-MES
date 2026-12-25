# P33 누적 릴리스 후보: migration·ERP/MES 연결 검증

## 기준과 의존 체인

- MES main baseline: `aede695cacc05584443fdf39a2de4e964747b7c8`.
- P13–P32는 PR #21→#40의 순차 stacked 체인이다. #20은 P9 상위 브랜치에 병합되었지만 main은 아니다. #21 base는 main, 각 #22–#40은 바로 앞 PR 브랜치를 base로 둔다. 따라서 #40 후보는 main 위 #21–#40 전체 변경을 포함한다.
- P13–P25는 기존 MES 업무 테이블/계약을 확장했고 새 Prisma migration은 없다. #26–#32는 아래 순서대로 additive migration 7개를 추가한다. 변경은 신규 테이블/인덱스/FK 또는 Alert nullable 필드와 인덱스다. 기존 enum 및 Item/ProductionOrder/WorkOrder/NCR/Alert 업무 행을 재해석하거나 자동 수정하지 않는다.

| 순서 | 변경 | 선행 관계 |
|---|---|---|
| P26 | 코드 마스터 및 이력 | 기존 테이블 FK 없음 |
| P27 | 검사 매핑 초안 및 이력 | 기존 Item, RoutingStep, InspectionType |
| P28 | 품질 개선 추적 및 이력 | 기존 WorkCenter, User, NCR, Document |
| P29 | 작업달력·자원 기준 및 이력 | 기존 WorkCenter, Machine, Operator |
| P30 | 계획 예외·조정 초안과 이력 | 기존 User, ProductionOrder, WorkOrder, Alert 및 P29 자원 데이터 |
| P31 | 수요예측 모델/snapshot 초안과 이력 | 기존 User, Item |
| P32 | Alert 표시 메타데이터 | 기존 Alert 행; 새 필드 nullable |

## 누적 migration E2E

`api/test/p33-cumulative-migration-preservation.sh`는 loopback `mes_e2e`만 허용한다. GitHub CI에서 `origin/main`의 당시 Prisma schema로 별도 `p33_release_candidate` schema를 만든 다음 합성 Item과 Alert를 삽입하고, 위 7개 SQL을 순서대로 실제 PostgreSQL에 적용한다. 마지막에 원래 Item/Alert 값·상태가 보존되고 P32 nullable Alert 필드가 null이며 모든 draft/history table이 존재하고 초기에 비어 있는지 확인한다. 이어 같은 CI job에서 기존 `mes-integration.test.cjs`를 실행해 주문→WO→최종 공정 완료→outbox 생성/재전송·내부 durable-ACK 조건 회귀를 확인한다.

이 작업은 기존 main baseline → P32 누적 SQL 업그레이드 가능성을 합성 스키마에서 검증한다. 운영 DB migration baseline/stamp, 실운영 데이터 적재, 운영 ERP, 재고·회계 전표는 검증하지 않는다. 이 환경에 로컬 PostgreSQL server가 없어 새 P33 PostgreSQL suite의 실행 결과는 GitHub Actions run에서 확정해야 한다.

## 실제 ERP–MES 합성 HTTP 검증

- Exact PR #41 head `40f36186b68de1df69344dfd63683adad1767935`에서 GitHub Actions cross-app matrix를 실행했다. `main-only`는 ERP main `8c9bf264d489cb77573c30c814ddce04fa6e670f`, `pr6-pr7`은 #6 `0e2bba41335b5d56f253003ff89cea4ac64fb3d8` + #7 `d714ea8e45e0aa1e4e7be35d7378720c2096ab43`를 runner 안에서만 병합한 tree `f01259a9cebb9f3efe513eb4a6301079ddb472dc`를 사용했다.
- 각 variant에서 합성 PostgreSQL 16에 ERP DB를 분리 생성하고 0010→0011→0012 legacy 보존/재기동 검증 2/2, HTTP 권한/내구성/재고 불변 검증 4/4를 통과했다. `P11_BROWSER_E2E`를 해제한 채 P9–P11 fixture를 준비했다.
- 실제 localhost ERP HTTP를 향한 MES integration TAP 결과는 variant별 8 tests, 8 pass, 0 fail, 0 skipped였다. P9-04 실제 ERP 수신·동일 이벤트 재전송/idempotency가 양쪽 모두 실행됐다. ERP receipt 보존과 재고 미반영도 P12 assertion으로 확인했다.
- 이 실행에서 다른 기존 API matrix job은 `55432` 고정 host-port 충돌로 컨테이너 시작 전 실패했다. 이후 API 및 Portal PostgreSQL 서비스는 임의 매핑 host port를 export하도록 수정해 같은 runner 충돌 가능성을 제거한다. 이 수정 이후 전체 workflow 재실행 결과는 별도 기록한다.

## ERP #6/#7 조합 상태

ERP main baseline은 `8c9bf264d489cb77573c30c814ddce04fa6e670f`다. PR #6 head `0e2bba41335b5d56f253003ff89cea4ac64fb3d8`은 P11 browser seed fixture 파일만 수정하고, exact-head CI `51599693701` 성공이다. PR #7 head `d714ea8e45e0aa1e4e7be35d7378720c2096ab43`은 JWT verifier/test/문서 3개 파일을 수정하고, exact-head CI `51599131329` 성공이다. 두 변경 경로는 서로 겹치지 않아 소스 수준 충돌은 확인되지 않았다. 다만 둘을 합친 ERP 브랜치나 ERP main을 포함한 신규 cross-app runtime을 P33에서 실행하지 않았으며 PR #6/#7은 여전히 별도 미병합 검증 후보로 취급한다.

ERP 시나리오 영향: #6은 `P11_BROWSER_E2E=1`인 UI fixture 실행에서만 추가 P9-OUTPUT receipt를 seed해 MES cross-app API fixture를 오염시키지 않도록 하고, #7은 비정규 서명 alias/padding JWT를 거부한다. 두 변경 모두 ERP event contract/data shape를 바꾸지 않는다. P33의 `p33-cross-app` CI matrix는 각기 새 PostgreSQL 16 service를 써서 exact ERP main과 별도 local merge한 exact #6+#7 head를 비교한다. 각 runner에서 ERP `0010→0011→0012` 준비·legacy receipt 보존, FastAPI 시작, `P11_BROWSER_E2E` 없이 seed, P12 역할회수/승인/재고 불변 HTTP 검증을 한 다음 MES integration suite의 `P9_ERP_URL`을 실제 localhost FastAPI로 설정한다. 이때 P9-04 receipt 전달·재전송/idempotency가 skip되지 않아야 한다. ERP variant별 TAP artifact에서 test/pass/fail/skip 수를 기록하고 main-only와 local merged test branch 결과를 분리한다. ERP 브랜치 merge는 CI runner 안에서만 이뤄지며 원격 PR/main을 변경하지 않는다.

## 커버리지·운영 전제

- 164개 menu route의 최신 기록은 API-backed 구현/조회 route 83개, placeholder 81개다. Alias는 route로 셀 수 있지만 기능 수를 부풀리지 않는다: `mfgq-030`은 qa-002와, `mrm-013`은 기존 PM/BM과 같은 기능이다. Portal menu probe는 전체 164개 route 렌더를 확인하는 smoke이며 각 route의 업무 로직이 완성됐다는 뜻은 아니다.
- placeholder readiness 최신 문서 계열은 P24 분류표와 P25–P32 coverage를 합쳐 읽어야 한다. 남은 내부 B군에는 공식 검사 규격/CTQ(`qa-071/072`), 공장/교대/생산 용량 정책, SPC/측정값, Audit checklist 및 개선 승인·효과성, 정확도 공통 대사키, alert 운영 role 등이 있다. C군은 ERP/WMS 출하·입고 원장, PLC/AOI/센서/telemetry, 외부 자산/물류 연계 및 사업장 정책이다. 상세 100개 ID 목록은 `P24_100개_placeholder_분류.md`이며 이후 P26–P32 이동된 기능은 개별 coverage 문서가 우선한다.
- `alarm:ack`는 신규 권한이다. 운영 role에는 자동 부여하지 않았다. IAM 담당자가 부여 역할과 분리 책임을 승인해야 한다.
- P16 shipment HOLD/release, P20 생산–출하 공통 대사키, P31 수요예측 accuracy 기준은 보류다. 수동 대사 승인도 재고/회계 전표 반영이 아니다. ERP 실제 운영 key, WMS/PLC/HR 연결과 운영 DB migration 순서·rollback/backup 검토가 별도 필요하다.

## 다음 우선순위

1. P33 exact-head CI의 누적 migration job과 integration 회귀 결과를 확인한다.
2. 승인된 ERP #6/#7 exact heads를 각각 별도 합성 ERP 환경에서 평가하고, P32 MES candidate와 ERP main/#6/#7 조합의 P9–P12 real HTTP event, idempotent inbox, routing evidence, reconciliation permissions, inventory unchanged assertions를 실행한다. 결과를 main-only와 test-branch combinations로 분리 보고한다.
3. 그 뒤 현업 규격 승인 없이 출하/판정 자동화로 연결하지 않는 범위에서 B군 검사 기준정보 `qa-071/072` 설계 승인 또는 Audit/개선 증빙 schema 중 먼저 결정 가능한 업무를 선택한다.
