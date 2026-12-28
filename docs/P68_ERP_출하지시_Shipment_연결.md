# P68 ERP 출하지시와 MES Shipment 연결

- 원천: ERP/MDM의 버전이 있는 활성 CUSTOMER 역할과 활성 MDM 품목 UUID·기본 단위. 수신은 기존 ERP 서비스 mTLS 신원만 허용한다.
- 검증된 출하지시의 각 ERP 라인 UUID에 대해 MES가 Shipment를 한 건 생성하고 내부 `Shipment.id`를 돌려준다. 같은 이벤트 재전송은 같은 ID를 돌려주며, 변경된 원문·라인 충돌은 거절한다.
- ERP는 이 ID를 원래 라인과 불변으로 저장한 뒤에만 FIFO LOT 예약을 받는다. 예약 증거의 `mesShipmentId`가 MES 연결과 다르면 대사 필요 상태로 보존한다.
- 품목 투영 또는 고객 증거가 없으면 Shipment 연결은 보류된다. 구버전 이벤트와 이미 저장된 증거의 원문은 변경하지 않는다.
- 정확한 MES Shipment 연결 뒤에도 WMS canonical 창고 UUID 투영이 없으므로 예약 증거는 `PENDING`이다. 이 단계는 HOLD 최종 해제, 물리 출고, 재고·전표 반영을 승인하지 않는다. 새 Shipment에는 아직 LOT가 없으며 LOT별 HOLD 게이트와의 원자적 운영 경로는 별도 WMS 계약 검증이 필요하다.
