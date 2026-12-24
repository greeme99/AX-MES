# AX-MES ↔ AX-ERP 운영연계 사전 검토 (2026-12-24)
**판정: 수정 필요 / 실제 운영 연결 보류.** 양쪽 소스의 계약을 정적 대조했다. AX-ERP main `f45f09b12dd9c73bca496163961f401877c4a844`, AX-MES P7 backend `1cbc24501a2605570baadd74ddba94a79c5d88f7`. P8 테스트는 격리 합성 PostgreSQL/Chromium이며 실 ERP나 운영 DB에는 접속·기록하지 않았다. 운영 환경변수 및 실제 데이터 연결 여부는 미확인.

## 확인된 차이와 우선 조치
| 우선순위 | 양쪽 코드 근거 / 위험 | 최소 수정 및 검증 |
|---|---|---|
| P0 계약·인증 | MES `api/src/modules/operation/operation.service.ts` 공정실적 CloudEvent는 CUID workOrderId, operationId, itemId, 문자열 수량. ERP `prototype/app/integrations.py` /api/integrations/mes/production-result는 ERP 정수 work_order_id, qty_good, warehouse_id와 X-API-Key 필요. MES 개발 HTTP relay는 content-type만 전송. | 공통 versioned CloudEvent 또는 변환 어댑터, ERP/MES ID/품목/공장/라인/창고 매핑, 서비스계정/비밀관리. 매핑 없는 건 격리·재처리. |
| P0 중복·전표 | ERP webhook은 매 호출 INSERT 및 BOM 차감·완제품 입고·LOT 생성 후 WO/PO 완료. event_id 유니크 수신 키가 없고 integration_event_log는 자체 SERIAL. MES는 공정별 실적 보고마다 event 생성하고 relay는 at-least-once. | 공정 보고 이벤트는 생산 추적용; 최종공정/완료 승인 별도 이벤트, ERP inbox unique(source,eventId) 및 transaction. 재전송 및 부분실적에서 재고·LOT 1회만 반영, 미완료 WO/다른 WO 연계 생산오더 종료 금지. BOM/실제 자재소비·수율·창고·LOT 및 전표 소유자 합의. |
| P0 회계마감·검증 | ERP main.py의 일반 생산실적 등록은 assert_period_not_closed를 호출하지만 integrations.py webhook은 호출하지 않음. qty/단위/공장/창고 정합성 및 기간 마감 검증 흐름도 별도. | 공통 검증/전표 서비스 재사용, 음수·초과·단위 불일치·닫힌 기간·권한 오류 거부 및 원자적 롤백. 운영 도착일과 업무 이벤트일 분리. |
| P0 누락 전달 | MES `api/src/common/outbox/outbox-relay.service.ts`에서 relay 대상 빈 목록 또는 설정 파싱 실패 시 로그 모드로 publishedAt 처리. 운영 연결로 오해하면 이벤트 누락 가능. | 업무 이벤트에 대상/인증 미설정 시 미발행 유지 및 경보, 대상별 전달상태 및 retry/dead-letter, broker/서비스계정 정책·아카이브 분리. |
| P1 MPS/수주 이중 계획 | MES `api/src/modules/plm-integration/ppmrp-mps.consumer.ts`는 eventId만 중복 확인, mpsId 갱신 때 새 WO 생성, quantity 반올림/최소 1, periodWeek 미반영(now→24h), routing 활성 조건 없음. 수주 PO 배분 경로와 별개. | ERP 수주/PO와 PP/MRP MPS 중 계획 SoR 및 MES WO 실행 SoR 합의. mpsId+version+period 기준 upsert/취소/증감, 이미 배포된 WO 변경은 조정 경로, routing 활성 및 소수 단위 검증. 동일 계획 두 경로 중복 생성 차단. |
| P1 기준정보 | MES MDM/PLM consumer와 ERP item sync 스텁이 각각 품목 변경 경로를 가짐. ERP material_id와 MES itemId는 로컬 PK, ERP production_order.external_no와 MES erpOrderNo 매핑 필요. | 품목·UOM·공장·BOM revision 기준은 MDM/PLM, ERP 재고/회계 전표, MES 공정실적·현장 LOT, PP/MRP 계획 등 소유권·계약 명시. 변환/유효기간/이력, 매핑 누락 대사. |
| P1 운영데이터 | P8은 실제 WO/Operation/ProductionResult DB 기준으로 날짜, 단위별 집계, 최종공정 산출량을 보완. 실제 운영 DB/데모 모드, 설비 SCADA·PLC, 공급망/WMS ingress/egress 및 운영 TZ 미검증. | 데이터 원천·품질·완전성·단위/공장/업무일 정의, read-only shadow 대사, 현장 테스트로 데이터 수량 및 출하/재고 전표 교차검증. 운영 TZ·연결·백업·롤백은 승인 후 검증. |

## 권장 순서
1. P0 계약/ID 매핑과 ERP 수신 idempotency·부분실적/마감/재고 검증을 두 저장소 격리 환경에서 E2E. ERP 변경은 별도 승인·PR.
2. MES Outbox 대상별 실패·재시도·아카이브 독립 및 실제 운영 연계 설정 검증. MPS 0수량·수정·취소·동시 수주 배분 충돌 테스트.
3. 운영과 동일 스키마의 합성/비식별 데이터로 read-only shadow 대사: 수주/PO/WO/실적/LOT/재고 이동/전표 수·단위/사업장별 수량. 실패 시 어떤 항목의 누락/중복인지 식별.
4. 승인된 테스트 회사/창고에서 1개 PO→2개 WO→부분 실적→재전송→잔량 처리→최종 완료→전표 및 원장 대사. 실제 ERP/운영 DB 쓰기나 운영 배포는 별도 승인 후 실시.

## 원문 (확인된 revision)
- ERP [integrations.py](https://github.com/greeme99/AX-ERP/blob/f45f09b12dd9c73bca496163961f401877c4a844/prototype/app/integrations.py), [schema_postgres.sql](https://github.com/greeme99/AX-ERP/blob/f45f09b12dd9c73bca496163961f401877c4a844/prototype/app/schema_postgres.sql), [main.py](https://github.com/greeme99/AX-ERP/blob/f45f09b12dd9c73bca496163961f401877c4a844/prototype/app/main.py)
- MES [operation.service.ts](https://github.com/greeme99/AX-MES/blob/1cbc24501a2605570baadd74ddba94a79c5d88f7/api/src/modules/operation/operation.service.ts), [outbox-relay.service.ts](https://github.com/greeme99/AX-MES/blob/1cbc24501a2605570baadd74ddba94a79c5d88f7/api/src/common/outbox/outbox-relay.service.ts), [ppmrp-mps.consumer.ts](https://github.com/greeme99/AX-MES/blob/1cbc24501a2605570baadd74ddba94a79c5d88f7/api/src/modules/plm-integration/ppmrp-mps.consumer.ts).
