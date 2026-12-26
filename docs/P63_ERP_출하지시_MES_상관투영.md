# P63 ERP 출하지시 선행 이벤트와 MES 상관 투영

## 범위
MES는 인증된 com.ax.erp.shipment-instruction.issued.v1 CloudEvent를 받아 ERP 출하지시 UUID, 버전, ERP line UUID, sales-order line UUID, MDM item UUID, 수량/UOM, company/warehouse code를 immutable version row로 보존합니다. 같은 instruction/version의 같은 업무 payload는 재전송해도 한 버전만 유지하고, 변경된 payload는 409, 더 낮은 버전은 stale(202)로 돌려보냅니다. advisory lock과 DB unique key가 동일 이벤트 및 동시 제출을 직렬화합니다.

이 투영은 MES Shipment를 생성하거나 특정 Shipment/작업지시/LOT와 자동 결합하지 않습니다. ERP 지시에는 per-LOT 예약 할당 UUID와 WMS canonical warehouse UUID가 없으므로 LOT/warehouse identity, 수불/재고, 예약, 출고 착수 또는 물리 출고를 주장하지 않습니다. P60의 내부 LOT allocation 및 HOLD 상태도 변경하지 않습니다. 이후 결합은 명시적인 MES correlation 및 ERP reservation evidence 계약을 통해서만 가능합니다.

## 전송 경계
전용 POST /internal/erp/shipment-instruction-issued HTTPS listener는 아래 설정이 모두 제공될 때만 시작합니다.

- ERP_SHIPMENT_INSTRUCTION_MTLS_KEY_FILE
- ERP_SHIPMENT_INSTRUCTION_MTLS_CERT_FILE
- ERP_SHIPMENT_INSTRUCTION_MTLS_CA_FILE
- ERP_SHIPMENT_INSTRUCTION_MTLS_EXPECTED_SPIFFE_URI
- ERP_SHIPMENT_INSTRUCTION_MTLS_BIND_HOST
- ERP_SHIPMENT_INSTRUCTION_MTLS_PORT

설정이 전부 없으면 listener는 열리지 않습니다. 일부만 설정되면 서버 부팅이 실패합니다. TLS client certificate는 지정 CA로 검증되고 peer SAN URI가 명시된 exact SPIFFE URI와 일치해야 합니다. 요청 헤더의 인증 주장은 사용하지 않습니다. 운영 CA, 실제 ERP producer/outbox 또는 네트워크 배치는 이 PR에서 구성하지 않습니다.

## 검증
api/test/mes-p63-erp-instruction-correlation.test.cjs는 CI 전용 PostgreSQL에서 단기 synthetic CA/cert를 생성하여 정상 mTLS, 재전송, same-version payload conflict, 신규/역순 version, 동시 동일 이벤트, 비인증 요청, 잘못된 event type/중복 line을 실제 HTTPS와 DB로 검증합니다. 테스트 DB는 mes_e2e이며 운영 연결 금지 조건을 검사합니다.

## 운영 전 남은 선행 작업
1. ERP transactional outbox producer가 중앙 계약 이벤트를 발행하고 안정적 event ID/version을 재시도에 유지해야 합니다.
2. WMS Warehouse UUID의 신뢰 가능한 동기화 producer/consumer와 ERP code pair 일치 검증이 필요합니다. 현재 accessible source scan에서 producer는 확인되지 않았습니다.
3. 업무/플랫폼 담당자가 listener의 bind host, 인증서 발급·회전·폐기, exact ERP SPIFFE URI, 네트워크 ACL 및 장애 재시도를 배치해야 합니다.
4. ERP reservation evidence와 MES Shipment/LOT 연결의 명시적 선행 계약 및 WMS pre-dispatch/unknown-outcome 대사는 별도 작업입니다.

P63은 draft PR의 격리 코드 검증이며, 실제 ERP/WMS/MES 운영 연결 완료나 운영 데이터 변경을 의미하지 않습니다.
