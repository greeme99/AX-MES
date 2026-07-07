# DECISION_LOG — AX-MES
<!-- 주요 설계 결정 기록 (MES_개발명세서_v2 §2.2 / §12.1) -->
<!-- 형식: DEC-NNN | 날짜 | 결정 | 근거 | 영향 -->

| ID | 날짜 | 결정 | 근거 | 영향 |
|----|------|------|------|------|
| DEC-001 | 2026-07-07 | Phase A 범위 = 재고/WIP + 알람 영속화 + 감사로그 (명세서 갭 P1) | 명세서 v2 §14 우선순위 + task-plan.md 갭 분석. 사용자 승인 | InventoryModule, AuditModule 신설 |
| DEC-002 | 2026-07-07 | 알람 영속화는 병행(이중화) 방식 — 인메모리 유지 + DB Alert 기록 | 기존 AlarmScreen/KpiGateway 무수정으로 리스크 최소. 사용자 승인 | AlarmService에 dbId 링크, /alerts alias 컨트롤러 추가 |
| DEC-003 | 2026-07-07 | Alert CLOSED 상태는 스키마만 정의, API 미노출 | API 명세 §11에 ack까지만 존재. 종결 플로우는 차기 | Phase B 이후 close API 검토 |
| DEC-004 | 2026-07-07 | 감사로그는 전역 인터셉터(APP_INTERCEPTOR) 자동 적재 | 명세서 §13 "모든 생성/수정 API 감사로그 적재" — 컨트롤러별 수동 호출은 누락 위험 | 민감키(password 등) 마스킹, 실패 시 본 요청 비차단 |
| DEC-005 | 2026-07-07 | 재고 화면은 기존 메뉴 log-060(완제품 재고현황) 재활용, 라벨을 '재고/WIP 현황'으로 변경 | 신규 MenuCategory 추가 시 3곳 동시 수정 필요 — 기존 물류 카테고리 재활용이 외과적 | ScreenRouter 1행 + 라벨 1행 수정으로 완료 |
| DEC-006 | 2026-07-07 | TRANSFER는 단일 API 호출로 원천 차감 + 목적지 입고 (트랜잭션) | 2회 호출 방식은 부분 실패 시 재고 불일치 | StockMovement 2건 생성 (ISSUE성 TRANSFER + RECEIPT) |
| DEC-007 | 2026-07-07 | WIP 시드는 52_Inventory_WIP.csv의 wip_qty>0 행을 해당 품목의 첫 WO에 연결 | CSV에 WO 참조 없음 — 데모 목적 근사 매핑 | 운영 전환 시 실적 기반 WIP 산출 로직으로 교체 필요 |
| DEC-008 | 2026-07-07 | 오더→WO 생성은 WorkOrderService.create() 재사용 후 productionOrderId 후속 연결 | WO번호/LOT/라우팅 자동화 로직 중복 방지, 기존 시그니처 무변경 | 2회 DB 쓰기 발생 (허용 — 트랜잭션 불요 수준) |
| DEC-009 | 2026-07-07 | 설비 이벤트 API는 202 Accepted + machineCode 미존재 시 accepted:false (404 아님) | SCADA 수집 파이프라인에서 예외는 이벤트 유실로 이어짐 — 명세서 §7.2 수집 우선 원칙 | unmatched 이벤트는 로그로만 기록, 추후 매핑 테이블(§9.2) 도입 시 보완 |
| DEC-010 | 2026-07-07 | ERP sync는 상태 보존 upsert — 기존 오더는 계획 필드만 갱신, status 불변 | 재동기화가 현장 진행 상태를 덮어쓰면 안 됨 | 오더 취소는 별도 상태 API로만 |
| DEC-011 | 2026-07-07 | ProductionOrder 화면은 기존 scm-ord-001/002 메뉴 재활용 | DEC-005와 동일 원칙 (메뉴 재활용 우선) | menu-data 무수정, ScreenRouter 2행 추가 |
