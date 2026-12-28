# P01 MES–QMS 생산 LOT 연결 경계

## 이번 구현

- 대상: `P01 / SMT 1라인 / 커넥터 모델 A`의 **신규 MES 소유 생산 LOT**. 한 작업지시에는 하나의 생산 LOT ID만 등록한다.
- 등록: `POST /api/work-orders/:id/production-lot`에 기존 작업지시의 정확한 `lotNo`를 제출한다. 활성 품목의 MDM UUID, 작업지시 상태, 기존 실적 부재를 확인한다. 같은 요청은 같은 ID를 반환한다.
- 보고: 등록 후에는 `POST /api/operations/:id/results`의 `productionLotId`가 필수다. 동일 작업지시의 정확한 ID만 허용하며 `submissionKey` 동일 내용 재전송은 기존 실적 한 건을 반환한다. 각 부분실적과 `com.ax.mes.production-result.recorded.v1` outbox에 생산 LOT ID를 남긴다.
- 기존 실적·문자 LOT·창고/출하 LOT를 추정 소급 연결하지 않는다. DB 변경은 새 테이블과 nullable 결과 FK만 추가한다.

## QMS 송신 전 검증 조건

QMS [수신 계약](https://github.com/greeme99/AX-Platform/pull/14)은 MES 결과 ID·작업지시 ID·생산 LOT ID와 **PLM 제품 UUID**, 승인 규격 버전을 요구하고, 검증된 `ax-mes-api` 서비스 토큰만 생산실적 원천으로 받는다. 반면 이 저장소 `Item.mdmItemId`는 **MDM 품목 UUID**다. 두 UUID가 동일하거나 `itemCode`만으로 안전하게 변환된다는 계약이 없다. 따라서 현재 MES는 QMS 검사 요청을 자동 전송하지 않는다.

후속 연결은 PLM/MDM이 발행하고 MES가 검증할 수 있는 품목↔제품 불변 매핑, 승인 규격 선택 근거, 서비스 인증 정보, QMS 응답의 생산실적별 영속 연결이 준비된 후 진행한다. 정상 규격 개정은 기존 스냅샷을 보존하고 긴급 철회는 재판정 전 품질·포장·출하 해제를 막아야 한다. 기존 재고·전표·물리 출고를 자동 변경하지 않는다.

## 합성 검증 범위

격리 PostgreSQL의 HTTP E2E에서 등록 중복, 잘못된 LOT, 동일 LOT의 두 부분실적, 다른 LOT ID와 재전송 충돌, 기존 실적의 소급 연결 거부, 결과/outbox 귀속을 확인한다. 마이그레이션 검증은 기존 결과를 보존하고 신규 nullable FK를 확인한다. QMS 수신 테스트와 MES 송신 테스트는 **독립 범위**이며 두 서비스의 실제 교차앱 완료 검증으로 합산하지 않는다.

추가 교차앱 CI는 QMS #14의 정확한 코드와 MES 후보를 별도 합성 PostgreSQL에서 기동한다. 시험용 `mdmItemId`와 별개인 PLM `productId`를 명시적 fixture로 연결하고, 매핑 누락·변경·LOT 불일치 때 QMS 호출을 보류한다. 테스트 전용 송신기가 실제 MES 결과를 읽어 검증된 `ax-mes-api` 토큰으로 QMS에 전송한 뒤 QMS 영속 상관 ID, 응답 유실 후 동일 검사 ID, 규격 개정 스냅샷, 긴급 철회 차단을 확인한다. QMS 완료 이벤트에는 QMS가 실제 저장한 MES 실적·WO·LOT와 승인 규격 ID·개정 정보를 추가한다. 합성 브리지가 QMS 영속 outbox 원문을 인증된 MES 내부 수신기로 전달하여 동일 ID 재전송, 내용 충돌, 참조 불일치, 선행·후행 철회를 시험한다. MES 수신 inbox의 ACK는 **증거 영속화**만 뜻하며 `CORRELATED_PENDING_POLICY`도 포장·출하 승인이나 가용량이 아니다. 운영 MES 자동 송신기, QMS outbox 릴레이와 서비스 신원 배포, 운영 매핑의 발행자·버전·회사/사업장 범위, 판정별 수량 및 포장/출하 차단 계약은 아직 선행 조건이다.
