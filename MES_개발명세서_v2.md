# MES Portal 개발명세서 v2

## 1. 문서 목적
이 문서는 MES Portal 구축을 위한 구현 기준서다. 기능정의서, 화면정의서, 기술스택 가이드를 실제 개발 단위로 내려서 프론트엔드, 백엔드, 데이터, 연계, 테스트, 배포 항목까지 연결한다. v2는 기존 명세 방식에 Hermes/Skill 방법론의 `Verify → Reflect → Skillize → Curator Review` 루프를 추가한 실행형 명세다.

## 2. 개발 원칙

### 2.1 구현 원칙
- 프론트는 역할 기반 화면으로 분리한다.
- 백엔드는 도메인 단위 API로 나눈다.
- 실시간 처리와 배치 집계를 분리한다.
- ERP/MES/설비 데이터 흐름은 양방향 추적 가능해야 한다.
- 모든 핵심 기능은 테스트 시나리오와 함께 명세한다.

### 2.2 v2 품질 원칙
- 기능 구현 후 반드시 검증 항목을 통과해야 한다.
- 반복되는 설계/구현 패턴은 스킬로 승격한다.
- 주요 설계 결정은 `DECISION_LOG`에 기록한다.
- 단계 완료 후 `Curator Review`를 수행한다.

## 3. 논리 아키텍처

### 3.1 구성 계층
1. Presentation Layer
   - Operator Portal
   - Supervisor Dashboard
   - Admin Console
2. Application Layer
   - Auth Service
   - Production Service
   - Quality Service
   - Equipment Service
   - Inventory/WIP Service
   - Analytics Service
   - Integration Service
3. Data Layer
   - PostgreSQL
   - Redis Cache
   - Event Broker
   - File/Object Storage
4. Integration Layer
   - ERP API
   - SCADA/PLC/MQTT
   - AI/ML Service

### 3.2 기술 적용 기준
- **HTML/CSS/JavaScript**: 빠른 프로토타입, 공통 레이아웃, 단순 위젯, 현장 실험용 화면
- **TypeScript**: 장기 유지보수 화면, 대시보드, 상태 보드, 폼 검증, 권한 기반 UI
- **Python**: API, 데이터 처리, ERP 연계, AI/ML, 리포트 자동화, 배치 작업

## 4. 프론트엔드 명세

### 4.1 공통 규칙
- 레이아웃: 좌측 사이드 메뉴 + 상단 상태바 + 본문 작업 영역
- 상태 컬러: Green 정상, Yellow 주의, Red 긴급, Gray 비활성
- 모든 표는 필터, 검색, 정렬 지원
- 모든 주요 리스트는 CSV/XLSX 내보내기 지원
- 모바일은 조회 중심, 데스크톱은 조작 중심

### 4.2 화면 모듈

#### FE-01 대시보드
- 목적: 전체 생산 상태, 품질, 설비, 경보 요약
- 주요 컴포넌트:
  - KPI 카드
  - 실시간 라인 현황 보드
  - 경보 패널
  - 생산량/불량률 추이 차트
- 데이터 소스:
  - `/api/dashboard/summary`
  - `/api/alerts/live`
  - `/api/analytics/kpi`
- 권한: operator, supervisor, manager
- 검증:
  - 5초 내 핵심 상태 파악 가능
  - 경보 우선 노출 확인

#### FE-02 생산일정 관리
- 목적: 생산계획 조회, 우선순위 조정, 일정 수정
- 주요 컴포넌트:
  - 일정 테이블
  - 캘린더/간트 뷰
  - 버퍼 상태 표시
  - 우선순위 변경 모달
- 데이터 소스:
  - `/api/production/schedules`
  - `/api/production/orders`
- 권한: supervisor, planner
- 검증:
  - 일정 변경 후 즉시 상태 반영
  - 버퍼 색상 규칙 일치

#### FE-03 작업지시/실적 입력
- 목적: 오더별 작업지시 확인, 실적 등록
- 주요 컴포넌트:
  - 작업지시 카드
  - 공정 단계 버튼
  - 실적 입력 폼
  - 작업 완료 확인 다이얼로그
- 데이터 소스:
  - `/api/production/work-orders`
  - `/api/production/results`
- 권한: operator, supervisor
- 검증:
  - 실적 입력 후 대시보드 연동 확인

#### FE-04 품질관리
- 목적: 검사 결과 등록, 불량 분석
- 주요 컴포넌트:
  - 검사 체크리스트
  - 불량 유형 선택
  - 판정 결과 저장 버튼
  - 불량 추이 차트
- 데이터 소스:
  - `/api/quality/inspections`
  - `/api/quality/defects`
- 권한: quality, supervisor
- 검증:
  - 불량 등록 시 경보 생성 여부 확인

#### FE-05 설비/알람 관리
- 목적: 설비 상태 조회, 다운타임 및 경보 확인
- 주요 컴포넌트:
  - 설비 카드
  - 상태 아이콘
  - 다운타임 타임라인
  - 경보 상세 패널
- 데이터 소스:
  - `/api/equipment/status`
  - `/api/equipment/alarms`
- 권한: maintenance, supervisor
- 검증:
  - 설비 상태 변경 이벤트 10초 이내 반영

#### FE-06 재고/WIP 관리
- 목적: 자재, 재공품, 입출고 상태 조회
- 주요 컴포넌트:
  - 재고 테이블
  - WIP 현황판
  - 부족 자재 경고
  - 입출고 이력 패널
- 데이터 소스:
  - `/api/inventory/stocks`
  - `/api/inventory/wip`
- 권한: inventory, supervisor
- 검증:
  - WIP 수량과 생산실적 연결 검증

#### FE-07 사용자/권한 관리
- 목적: 계정 생성, 역할 할당, 메뉴 권한 제어
- 주요 컴포넌트:
  - 사용자 목록
  - 역할 선택
  - 메뉴 권한 매트릭스
- 데이터 소스:
  - `/api/admin/users`
  - `/api/admin/roles`
- 권한: admin
- 검증:
  - 권한별 메뉴 노출 차이 확인

## 5. 백엔드 명세

### 5.1 서비스 목록

#### BE-01 Auth Service
- 기능:
  - 로그인/로그아웃
  - JWT 발급/갱신
  - 역할 기반 접근 제어
- 엔드포인트:
  - `POST /api/auth/login`
  - `POST /api/auth/refresh`
  - `POST /api/auth/logout`
  - `GET /api/auth/me`

#### BE-02 Production Service
- 기능:
  - 생산오더 조회
  - 일정 관리
  - 작업지시 생성
  - 실적 집계
- 엔드포인트:
  - `GET /api/production/orders`
  - `POST /api/production/work-orders`
  - `POST /api/production/results`
  - `PATCH /api/production/schedules/{id}`

#### BE-03 Quality Service
- 기능:
  - 검사 기준 관리
  - 검사 결과 등록
  - 불량 집계
  - 품질 경보 트리거
- 엔드포인트:
  - `GET /api/quality/inspections`
  - `POST /api/quality/results`
  - `GET /api/quality/defects`

#### BE-04 Equipment Service
- 기능:
  - 설비 상태 수집
  - 다운타임 계산
  - 경보 이력 관리
  - 예방정비 연계
- 엔드포인트:
  - `GET /api/equipment/status`
  - `GET /api/equipment/alarms`
  - `POST /api/equipment/events`

#### BE-05 Inventory/WIP Service
- 기능:
  - 자재 재고 조회
  - WIP 수량 추적
  - 입출고 기록
  - Full-kitting 계산
- 엔드포인트:
  - `GET /api/inventory/stocks`
  - `GET /api/inventory/wip`
  - `POST /api/inventory/movements`

#### BE-06 Analytics Service
- 기능:
  - KPI 집계
  - OEE/FPY 계산
  - 대시보드 요약 제공
  - 기간 비교 분석
- 엔드포인트:
  - `GET /api/dashboard/summary`
  - `GET /api/analytics/kpi`
  - `GET /api/analytics/trends`

#### BE-07 Integration Service
- 기능:
  - ERP 수주/품목/재고 동기화
  - 설비 이벤트 수집
  - AI 예측 결과 반영
- 엔드포인트:
  - `POST /api/integration/erp/orders/sync`
  - `POST /api/integration/erp/items/sync`
  - `POST /api/integration/ai/predictions`

## 6. 데이터 모델 명세

### 6.1 핵심 테이블

#### TB_USERS
- user_id
- login_id
- name
- role_code
- status
- created_at

#### TB_ROLES
- role_code
- role_name
- description

#### TB_MENU_PERMISSIONS
- role_code
- menu_code
- can_view
- can_edit
- can_approve

#### TB_PRODUCTION_ORDER
- order_id
- erp_order_no
- product_code
- plan_qty
- due_date
- priority_code
- status

#### TB_WORK_ORDER
- work_order_id
- order_id
- process_code
- line_code
- start_at
- end_at
- status

#### TB_PRODUCTION_RESULT
- result_id
- work_order_id
- good_qty
- defect_qty
- operator_id
- recorded_at

#### TB_QUALITY_RESULT
- quality_result_id
- work_order_id
- inspection_code
- result_code
- defect_type_code
- inspected_by
- inspected_at

#### TB_EQUIPMENT
- equipment_id
- equipment_code
- equipment_name
- line_code
- status
- last_signal_at

#### TB_EQUIPMENT_EVENT
- event_id
- equipment_id
- event_type
- event_value
- occurred_at

#### TB_INVENTORY_STOCK
- stock_id
- item_code
- location_code
- qty_on_hand
- qty_allocated
- updated_at

#### TB_WIP
- wip_id
- order_id
- process_code
- qty_wip
- updated_at

#### TB_ALERT
- alert_id
- alert_type
- severity
- source_type
- source_id
- message
- acknowledged_by
- acknowledged_at

#### TB_AUDIT_LOG
- audit_id
- actor_id
- action_type
- target_type
- target_id
- before_json
- after_json
- created_at

## 7. 이벤트 명세

### 7.1 실시간 이벤트
- `equipment.status.changed`
- `production.result.recorded`
- `quality.defect.detected`
- `inventory.shortage.detected`
- `alert.created`

### 7.2 이벤트 처리 규칙
- 설비 이벤트 수신 → Equipment Service 저장 → Alert 판단 → Dashboard 푸시
- 실적 등록 → Production Result 저장 → KPI 재계산 큐 적재
- 품질 불량 등록 → Quality 저장 → Alert 생성 → 관리자 알림
- 재고 부족 감지 → Inventory 이벤트 생성 → 생산지시 차단 조건 평가

## 8. 권한 명세

### 8.1 역할
- operator
- supervisor
- planner
- quality
- maintenance
- inventory
- manager
- admin

### 8.2 메뉴 접근 기준
- operator: 작업지시, 실적입력, 내 라인 상태
- supervisor: 대시보드, 생산일정, 공정상태, 알람
- quality: 품질관리, 불량분석
- maintenance: 설비상태, 유지보수
- inventory: 재고/WIP, 입출고
- manager: KPI, 분석, 보고
- admin: 사용자/권한, 환경설정

## 9. 외부 연계 명세

### 9.1 ERP 연계
- 동기화 대상:
  - 수주오더
  - 품목마스터
  - BOM
  - 재고 기준정보
- 연계 방식:
  - REST API 우선
  - 필요 시 배치 파일 보조
- 주기:
  - 수주/계획: 5~10분
  - 마스터: 일 1회
- 장애 처리:
  - 실패 로그 적재
  - 재시도 큐 운영

### 9.2 설비/SCADA 연계
- 방식: MQTT, OPC-UA, TCP Adapter
- 수집 항목:
  - run/stop
  - cycle time
  - alarm code
  - temperature/current 등 주요 센서
- 기준:
  - 이벤트 timestamp 표준화
  - equipment_code 표준 매핑 테이블 운영

### 9.3 AI/ML 연계
- 적용 대상:
  - 불량 예측
  - 다운타임 예측
  - 일정 최적화 추천
- 처리 흐름:
  - Analytics 데이터셋 생성
  - Python 모델 추론
  - 예측 결과 API 반영
  - 화면 경고/추천 표시

## 10. 테스트 명세

### 10.1 기능 테스트
- 로그인 성공/실패
- 생산오더 조회
- 작업지시 생성
- 실적 등록
- 품질 판정
- 설비 상태 반영
- 재고 부족 경보

### 10.2 통합 테스트
- ERP 수주 동기화 후 생산오더 생성 여부
- 설비 이벤트 후 알람 생성 여부
- 실적 입력 후 KPI 반영 여부
- 불량 등록 후 관리자 화면 반영 여부

### 10.3 사용자 시나리오 테스트
1. 오더 수신 → 작업지시 생성 → 실적 등록 → 대시보드 반영
2. 설비 다운 → 경보 생성 → 관리자 확인 → 상태 복구
3. 품질 불량 발생 → 검사 등록 → 불량 추세 반영

### 10.4 성능 기준
- 대시보드 첫 로드: 3초 이내
- 주요 API 응답: 1초 이내
- 실시간 이벤트 반영: 10초 이내
- 월 단위 KPI 조회: 5초 이내

## 11. 배포 명세

### 11.1 환경
- DEV
- STAGING
- PROD

### 11.2 배포 기준
- 모든 API 테스트 통과
- 주요 화면 시나리오 테스트 통과
- 권한 테스트 통과
- 장애 롤백 절차 준비 완료

### 11.3 운영 체크리스트
- 환경변수 검증
- DB 마이그레이션 백업
- ERP 연결 점검
- 설비 인터페이스 테스트
- 관리자 계정 검증
- 모니터링 대시보드 확인

## 12. Hermes/Skill 적용 명세

### 12.1 프로젝트 메모리 파일
- `PROJECT_MEMORY.md`
- `DECISION_LOG.md`
- `SESSION_LOG.md`
- `LESSONS.md`
- `SKILLS/`

### 12.2 스킬화 대상
- 요구사항 분해
- 화면 템플릿 생성
- ERP-MES 매핑
- KPI 검증
- 파일럿 전환 체크리스트

### 12.3 Curator Review 시점
- 기능정의 완료 후
- 화면정의 완료 후
- 기술스택 확정 후
- 개발명세 완료 후
- MVP 완료 후
- 파일럿 완료 후

### 12.4 Curator 점검 항목
- 중복 기능 제거
- 미검증 항목 체크
- 화면/API/DB 추적성 확인
- 재사용 가능한 패턴 스킬화

## 13. 단계별 완료 기준

### Gate 1 요구정의 완료
- 핵심 기능, 역할, KPI, 외부연계 확정

### Gate 2 UX 완료
- 핵심 시나리오 3개 화면 흐름 확인

### Gate 3 기술확정 완료
- 기능별 언어/프레임워크 매핑 완료

### Gate 4 개발명세 완료
- API/DB/이벤트/권한/테스트 연결 완료

### Gate 5 MVP 완료
- End-to-End 시나리오 3개 통과

## 14. 우선 개발 순서
1. Auth + RBAC
2. Dashboard Summary
3. Production Order / Schedule
4. Work Order / Result Entry
5. Quality Result / Defect Alert
6. Equipment Event / Alarm
7. Inventory / WIP
8. ERP Sync
9. KPI Analytics
10. AI Recommendation

## 15. 다음 액션
- 이 명세서를 기준으로 API 명세 상세본 작성
- DB ERD 초안 작성
- MVP 백로그로 분해
- 첫 번째 Skill `mes:requirements-breakdown` 등록
