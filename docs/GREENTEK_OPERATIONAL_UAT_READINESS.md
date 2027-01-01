# 그린텍 디바이스·카트리지 운영 연계 및 현장 UAT 준비 현황

상태: **운영 판정 보류**. 합성 Playbook은 `GREENTEK_SYNTHETIC_PLAYBOOK.md`에 기록했다. 이 문서는 운영 전환의 확인 항목과 현재 코드 근거를 분리한다. 승인 제품 기준, 운영 자격증명, 실제 재고 또는 출하 데이터는 이 작업에 제공되지 않았다.

## 계약·기능 대조

| 영역 | 현재 확인한 사실 | 운영 통과 조건 |
| --- | --- | --- |
| 승인 BOM | MES `Bom`은 버전·유효일과 라인을 저장하지만 승인 상태/승인자 및 WO 고정 BOM FK가 없다. Batch 10은 실투입 당시 현재 유효 BOM 한 건을 대조한다. | 제품·공장별 승인 BOM 원본과 개정/유효일/승인자, MES 품목·WMS MDM UUID 매핑을 대조한다. WO 릴리즈 시 승인 개정을 고정하고 이후 변경을 새 개정으로 처리한다. |
| 검사 기준 | MES `Inspection`은 검사·합격·불합격 집계 수량이다. `InspectionMappingDraft`는 승인 규격이나 자동 판정에 사용되지 않는다. QMS에는 기준 활성화 계약이 있으나 MES 판정 경로에 연결되지 않았다. | 디바이스 기능 및 카트리지 충전·누설 특성별 승인 규격, 단위·공차·샘플링·설비 교정·판정 권한을 QMS 활성 개정과 대사하고 경계값/개정/철회 시험을 통과한다. |
| WMS 자재 선점 | MES Batch 10은 WMS `GET /api/v1/lots`, `GET /api/v1/stock` 조회 후 스캔 증거를 저장한다. 현재 WMS Rust 라우터에는 자재 LOT 투입 선점·확정·취소 API가 확인되지 않았다. | WMS 원장과 같은 트랜잭션에서 LOT·창고·품목·단위·수량을 선점하고 멱등키/만료/실패 대사를 제공한다. MES 저장 실패 시 선점을 안전하게 취소하거나 대사 상태로 막는다. 동시 투입 수량 초과 0건을 입증한다. |
| Box→Pallet 계보 | MES `Shipment`의 `palletId`와 `lotId`는 문자열이다. Box 구성, 재포장 이력, 물리 라벨 스캔 및 ERP 출하지시 연결에 대한 포장 원장은 없다. | Box/수량/원천 생산 LOT/라벨, Pallet 구성과 이동·해체·재포장 이벤트를 추적한다. 허용 혼재 정책, 수량 보존, 중복 Box 배정 방지, WMS 출고 단위/ERP 라인 연결을 승인받고 시험한다. |
| ERP/QMS | ERP 출하지시→MES Shipment 상관 투영과 QMS 검사 완료 증거 inbox가 존재한다. QMS 완료 수신 상태 `CORRELATED_PENDING_POLICY`는 출하 승인이나 재고 이동이 아니다. ERP/WMS 실제 출고 전 차단 계약도 별도다. | 회사·공장·품목·WO·생산 LOT·ERP 라인·QMS 검사 LOT의 불변 키를 합의하고, 미매핑/철회/불합격/중복/역순 이벤트를 차단·대사한다. ERP 전표와 WMS 물리 이동의 결과를 각각 원천에서 확인한다. |

위 사실은 로컬 `api/prisma/schema.prisma`, `api/src/modules/material-input/material-scan-gate.service.ts`, `api/src/modules/plm-integration/qms-evidence.consumer.ts`, `docs/P68_ERP_출하지시_Shipment_연결.md`, AX-WMS `services/crates/ax-wms-api/src/lib.rs`, AX-QMS `domains/core/contracts/qms-event-proposals.yaml`을 기준으로 확인했다. 연결된 Drive의 `검사항목 및 신뢰성 기준.docx`는 **커넥터 일반 샘플**이고 제품별 승인 규격이 아니라고 문서 자체에 명시돼 있어 그린텍 디바이스·카트리지 판정값으로 사용하지 않는다.

## 현장 UAT 실행표

운영 자료가 준비되면 각 행에 환경·시간·역할·제품/개정/LOT 식별자·원천 시스템 조회 링크·결과·결함 ID를 기록한다. 실제 출하나 재고 변경은 지정된 UAT 환경과 담당자의 실행 범위에서만 수행한다.

| ID | 수행 절차 | 합격 근거 |
| --- | --- | --- |
| UAT-01 | 승인된 두 제품 BOM·routing·검사 개정을 원본과 MES/QMS 화면에서 대조, 잘못된 개정으로 WO 릴리즈 시도 | 승인자·유효일·개정이 일치하고 잘못된 개정 차단 |
| UAT-02 | 두 제품 각각 정상 자재 LOT 스캔, 타품목/타창고/만료/부족 LOT 스캔 | 정상 건만 WMS 선점 ID와 MES 투입 ID 연결, 오류 건은 둘 다 기록 없음 |
| UAT-03 | 동일 LOT에 두 단말 동시 투입 및 네트워크 응답 유실 후 같은 멱등키 재시도 | WMS 원장 가용량 음수 없음, 중복 투입·선점 없음, 미확정 상태는 차단 |
| UAT-04 | 디바이스 기능 검사·카트리지 충전/누설 검사를 승인 규격의 경계값과 개정 철회 조건으로 수행 | QMS 원시값·규격 스냅샷·판정·검사자·교정 설비 증거와 MES 참조 일치 |
| UAT-05 | Box 구성→Pallet 적재→해체/재포장→출하지시 연결, 오류 라벨/중복 Box/정책 밖 혼재 시도 | 단위별 수량 보존·불변 계보·오류 차단, ERP 라인/WO/LOT 역추적 가능 |
| UAT-06 | QMS 불합격/철회와 ERP 출하지시를 역순·중복 전송하고 출고 시도 | HOLD 우선, 출고 불가, 멱등 수신, 승인된 해제 전까지 재시도 차단 |
| UAT-07 | 정상 출고 뒤 ERP 전표·WMS 물리 출고·MES Shipment·QMS 검사 LOT 대사 | 네 원천의 식별자/수량/단위가 일치하고 미대사 0건 |

현재 UAT-01~07은 **미실행**이다. 실제 환경과 승인 원본이 없으므로 합성 검사 통과를 현장 합격으로 대체하지 않는다. 배포 전에는 기존 빈 DB `prisma migrate deploy`의 선행 `InspectionType` enum 누락 문제도 해결하고, 전체 마이그레이션을 독립 DB에서 재검증해야 한다.

## 이번 로컬 보완

자재 스캔 증명 또는 증거가 남은 BOM의 라인을 API에서 다시 쓰지 못하게 막고, 증명 발급과 라인 교체를 동일한 BOM 잠금으로 직렬화했다. 라인 교체는 단일 DB 트랜잭션이다. 로컬 합성 PostgreSQL·WMS HTTP 회귀 `mes-material-scan.test.cjs` **2/2 통과**와 Nest API 빌드 통과를 확인했다. 이는 스캔 근거 변경을 막는 좁은 안전 장치이며 승인 BOM 고정과 WMS 원자적 선점을 대체하지 않는다.
