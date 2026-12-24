# P11 ERP 다중 작업지시 및 최종공정 증거 E2E
- ERP 연계 WO 완료 이벤트에 최종 Operation의 연결된 RoutingStep operationCode와 실제 sequence를 함께 포함한다. 참조 누락/불일치/비정상 sequence이면 증거 추정 금지, 쌍 없이 수신함 보류. 공정별 실적 합계를 최종 실적으로 합산하지 않음.
- 기존 UUID, 재전송 원문, ACK 계약 유지. **ERP 수신기 호환 보완 먼저 적용 후 MES sender 적용**, 구 ERP의 strict 수신 계약은 새 필드 422 반환. 신규 필드가 없는 legacy event는 ERP 수신되나 제출 불가. 코드/수량/권한/중복/마감 검증 및 실제 운영 전표 미반영.
- 현장 합성 E2E: ERP PO 10; A/B/B 라우팅 WO 3건; 실제 MES WO 6/4 각각 공정 A→B, 최종 B 코드/순서로 정확한 후보만 대사 선택 및 승인. 서로 다른 WO 6+6 동시 제출 시 PostgreSQL 예약 합계로 하나만 수락. 실물·회계 원장 무변경. ERP 코드와 MES sequence의 직접 순서 비교는 ERP에 기준 필드가 없으므로 하지 않는다.
- MES API 통합 스위트 P11-01/02는 실제 ERP FastAPI/별도 PostgreSQL 합성 DB 필요. ERP PR의 `prototype/scripts/seed_p11_contract_e2e.py`로 신규 ERP 테스트 DB 생성·데이터 준비. 운영 호출/배포/병합 금지.

검증: Nest API build, 신규 및 기존 API 74/74 (신규 P11 실제 ERP 연계/경합 포함, 66개 기존 회귀), ERP 전체 pytest 186/186, ERP production build 및 실제 Chromium 7/7 통과. 운영 데이터 0건.
