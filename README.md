# AX-MES

벤치마킹 부족분 Batch 1은 첫 파일럿의 [현장 작업지시 스캔·정확 조회](docs/BENCHMARK_BATCH1_POP_SCAN_E2E.md)를 보완합니다. 공유 터치 PC의 키보드형 바코드 입력으로 앞 30건 밖의 WO도 선택할 수 있으며, 데모는 로컬 fixture만 사용합니다. 실제 스캐너 장치·오프라인 큐·Reel 추적과 설비 인터락은 이 단계의 검증 범위가 아닙니다.

Batch 2는 [자재투입 작업지시 스캔·서버 검색](docs/BENCHMARK_BATCH2_MATERIAL_WO_SCAN_E2E.md)으로 첫 100건 제한과 첫 행 자동 선택을 해소합니다. 스캔·검색은 WO 선택만 수행하며 자재 LOT 검증이나 재고 차감을 뜻하지 않습니다.

Batch 3은 [WO 내부 공정 코드 스캔·대조](docs/BENCHMARK_BATCH3_OPERATION_CODE_E2E.md)를 추가합니다. 코드가 하나의 공정에만 정확히 대응할 때 그 공정을 보여주고, 중복·불일치 코드는 보류합니다. 공정 상태나 생산수량은 자동 변경하지 않습니다.

Batch 4는 [현재 자재투입 기록의 품목·LOT 역조회](docs/BENCHMARK_BATCH4_MATERIAL_LOT_TRACE_E2E.md)를 추가합니다. 선택 WO에서 스캔한 LOT가 한 품목에만 대응할 때 관련 WO의 실투입 기록을 페이지 단위로 조회합니다. 이는 재고/실물 LOT 검증이나 변경 불가능한 생산 이력, 검사·출하 승인 증거가 아닙니다.

Batch 5는 [현재 유효 BOM과 실투입 기록의 참고 대조](docs/BENCHMARK_BATCH5_BOM_REFERENCE_E2E.md)를 제공합니다. WO에 확정 BOM 버전이 저장되지 않아 원래 투입 기준이나 품질 판정으로 사용하지 않습니다. BOM이 없거나 유효기간이 겹치면 비교 불가로 표시합니다.

Batch 6는 [POP 공정 카드의 설비 상태 기록 증거](docs/BENCHMARK_BATCH6_MACHINE_STATE_E2E.md)를 표시합니다. 설비별 현재 열린 상태 로그가 정확히 한 건일 때만 해당 기록을 보여주고, 누락·중복·비활성은 확인 필요로 표시합니다. 실제 PLC 상태나 생산 허용 인터락으로 사용하지 않습니다.

Batch 7은 [검사 작업지시 번호 스캔·정확 조회](docs/BENCHMARK_BATCH7_QUALITY_WO_SCAN_E2E.md)로 첫 50건 밖의 검사 대상도 선택합니다. 스캔은 검사 대상 선택만 수행하며 판정이나 출하 허가를 자동 생성하지 않습니다. [Batch별 개발계획 대비 진척률](docs/BENCHMARK_PROGRESS.md)은 구현·합성 E2E와 운영 연동을 별도로 표시합니다.

전자부품·소형전자제품 제조현장의 생산, 품질, 설비, LOT 추적, 물류 및 운영 지표를 다루는 MES 포털입니다.

## 저장소 구성

| 경로 | 역할 | 주요 기술 |
| --- | --- | --- |
| api/ | MES REST API, 인증, 생산·품질·물류 처리, KPI WebSocket | NestJS 10, Prisma 5, PostgreSQL 16, Socket.IO |
| mes-portal/ | 현장 및 관리자 웹 화면 | Next.js 16, React 19, Tailwind CSS |
| api-ai/ | 별도 AI 품질 API 시제품 | FastAPI |
| docs/ | 현장 시나리오, 연계 계약, E2E 근거 | Markdown |

기본 로컬 포트는 포털 3000, API 4000, PostgreSQL 5432입니다. API 문서는 http://localhost:4000/api/docs, 공개 생존 확인은 http://localhost:4000/api/health/ping에서 볼 수 있습니다.

## 구현 범위와 상태

작업지시·공정실적·자재투입, 검사·NCR·LOT 추적, 설비·유지보수, 재고·이동·출하 조회, 제조 기준정보, KPI·알람 등의 화면과 API가 있습니다. 메뉴에는 실제 업무 화면과 별칭, 아직 계약이 필요한 안내 화면이 함께 있으므로 메뉴가 열린다는 사실만으로 해당 업무의 구현 또는 운영 연동 완료를 뜻하지 않습니다.

ERP 생산완료 전달·대사 및 출하지시·LOT 예약 증거 연계는 멱등성, 권한, mTLS 수신, 순서 역전과 실패 차단을 격리된 합성 데이터로 검증했습니다. 출하 HOLD와 내부 예약 상태도 실물 출고·재고·회계 전표와 분리되어 있습니다. 실제 ERP/WMS 운영 연결, MES Shipment ID의 ERP 예약 전달, 창고 기준정보 투영, WMS 출고 전 확인, 운영 인증서·환경 설정 및 실데이터 E2E는 별도의 연결 작업이 필요합니다. 고객 기준정보의 원천은 ERP/MDM 계약에 따라 확정해야 합니다. 현재 코드나 합성 테스트를 운영 물리 출하 승인으로 해석하지 마세요.

P01 전자조립 파일럿에서는 신규 MES 소유 생산 LOT에 한해 작업지시별 불변 `ProductionLot.id`를 등록하고, 이후 부분 생산실적과 재전송을 이 ID에 귀속합니다. 기존 작업지시의 문자 LOT 번호, 창고 재고 LOT, 출하 LOT는 자동 변환하거나 같은 키로 간주하지 않습니다. [MES–QMS 파일럿 계약과 남은 연결 조건](docs/P01_MES_QMS_생산LOT_연결계약.md)을 참고하세요. QMS 승인 규격의 PLM 제품 UUID와 MES의 MDM 품목 UUID 사이에 검증된 매핑이 없어 MES→QMS 자동 송신과 검사 결과에 따른 포장·출하 해제는 아직 연결되지 않았습니다.

P01 교차앱 CI는 명시적 **합성** MDM 품목↔PLM 제품↔승인 규격 관계를 테스트 안에만 주입해 실제 MES·QMS API, 분리된 PostgreSQL, 검증된 서비스 토큰으로 수신 계약을 확인합니다. 이 fixture는 운영 매핑이나 자동 송신 설정이 아닙니다.

QMS 완료·긴급 규격 철회 CloudEvent는 인증된 내부 수신 경로에서 원본 해시와 이벤트 ID로 보존합니다. MES 실적·작업지시·불변 생산 LOT 참조가 모두 맞는 완료 증거도 `CORRELATED_PENDING_POLICY`로만 기록하며, 철회는 `WITHDRAWN_REVIEW_REQUIRED`로 보류합니다. QMS outbox→MES 전달은 현재 합성 테스트 브리지로 검증하며 운영 릴레이·서비스 신원 배포·포장/출하 수량 정책은 연결되지 않았습니다.

## 로컬 실행

Node.js 20 이상, npm, Docker 및 Docker Compose가 필요합니다. 아래 Compose의 DB 계정과 비밀번호는 로컬 개발 예시이므로 운영에 사용하지 마세요.

~~~bash
# 저장소 루트에서 로컬 PostgreSQL만 실행
docker compose up -d postgres

# 터미널 1: API. api/.env의 JWT_SECRET 등은 로컬 전용 값으로 설정
cp api/.env.example api/.env
cd api
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
~~~

포털은 두 모드 중 하나로 실행합니다.

~~~bash
# 터미널 2: API에 접속하지 않는 읽기 전용 데모
cd mes-portal
npm ci
NEXT_PUBLIC_DEMO_MODE=true npm run dev

# 실제 로컬 API 연결은 .env.local.example을 .env.local로 복사해
# NEXT_PUBLIC_API_URL, NEXTAUTH_SECRET 및 인증 설정을 확인한 뒤
# NEXT_PUBLIC_DEMO_MODE=false로 실행
~~~

데모 데이터는 실제 운영 DB나 ERP/WMS 상태를 보여주지 않습니다. 실모드에서는 API 주소와 유효한 인증 구성이 필요하며, 연결 실패를 데모 성공으로 바꾸지 않습니다. 운영 DB에는 로컬 예시 계정, 샘플 시드, 스키마 강제 동기화를 적용하지 마세요.

## 사용자 가이드

상단 `사용자 가이드` 버튼에서 **E2E 시나리오 · Playbook · 사용설명서** 3탭을 본다(`STD-UI-10`). 플레이북 체크 진도는 로그인 계정에 저장한다(`GET/PATCH /api/me/playbook-progress`).

- 이 기능의 코드는 아직 이 저장소에 올라오지 않았다. 반영 후 아래 조건이 적용된다.
- 진도 테이블 SQL(`api/prisma/sql/playbook_progress.sql`) 적용이 필요하다. Prisma 스키마에 없는 테이블이므로 `db push`/`migrate dev`는 쓰지 않는다.
- E2E 결과는 개발 환경 기준이다. ERP 수주 수신은 연계 설정이 없어 미확인이다.

## 검증

~~~bash
cd api && npm run build && npm run test:e2e
cd mes-portal && npm run build && npm run test:contract
~~~

위 명령은 기본 빌드·계약 테스트의 시작점입니다. 브라우저와 격리 PostgreSQL이 필요한 전체 현장 E2E, ERP↔MES 합성 HTTP/mTLS 시험은 .github/workflows/ 및 docs/의 시나리오별 절차를 참고하세요. 테스트 통과는 운영 Keycloak, ERP/WMS, 실제 재고·전표 또는 물리 출하 검증을 대신하지 않습니다.

- P01 SMT 파일럿: [현장 인터뷰·업무 계약](docs/P01_SMT_벤치마킹_현장인터뷰_파일럿설계.md). QMS 수신 측의 MES 생산실적/WO/LOT 상관·승인 규격 스냅샷·긴급 철회 차단은 [AX-Platform Draft PR #14](https://github.com/greeme99/AX-Platform/pull/14)에서 합성 검증 중입니다. MES의 실제 서비스 송신·canonical LOT 확인·QMS 결과 재판정·포장/출하 게이트는 아직 미연결입니다.
- 현장 흐름: [E2E 시나리오북](docs/E2E_시나리오북.md), [현장 플레이북](docs/P34_현장플레이북_E2E.md)
- 출하 안전 경계: [HOLD 결정](docs/P54_SHIPMENT_HOLD_DECISION_AND_SCOPE.md), [예약 상태](docs/P57_INTERNAL_SHIPMENT_RESERVATION_STATE.md), [ERP 출하지시 상관 투영](docs/P63_ERP_출하지시_MES_상관투영.md)
- 인증 및 운영 선행 조건: [OIDC 합성 E2E](docs/P53_OIDC_합성인증_E2E.md), [시스템 운영 진단](docs/P48_시스템_운영_진단_E2E.md)

상세 API와 화면 매핑은 [구현 인덱스](docs/IMPLEMENTATION_INDEX.md) 및 [CLAUDE.md](CLAUDE.md)를 참고하세요.
