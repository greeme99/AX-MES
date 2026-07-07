# MES Portal DB ERD / 테이블 상세정의서

## 1. 문서 목적
이 문서는 MES Portal의 데이터 구조를 정의한다. 개발명세서 v2를 기준으로 핵심 엔터티, 관계, 컬럼, 제약조건, 인덱스, 운영 규칙을 상세화한다.

## 2. ERD 개요
- 사용자/권한
- 생산오더/작업지시/실적
- 품질검사/불량
- 설비/설비이벤트/알람
- 재고/WIP
- 감사로그

## 3. 주요 관계
- `TB_ROLES` 1:N `TB_USERS`
- `TB_ROLES` 1:N `TB_MENU_PERMISSIONS`
- `TB_PRODUCTION_ORDER` 1:N `TB_WORK_ORDER`
- `TB_WORK_ORDER` 1:N `TB_PRODUCTION_RESULT`
- `TB_WORK_ORDER` 1:N `TB_QUALITY_RESULT`
- `TB_EQUIPMENT` 1:N `TB_EQUIPMENT_EVENT`
- `TB_PRODUCTION_ORDER` 1:N `TB_WIP`

## 4. 핵심 테이블

### TB_ROLES
| 컬럼명 | 타입 | PK | NN | 설명 |
|---|---|---:|---:|---|
| role_code | varchar(30) | Y | Y | 역할 코드 |
| role_name | varchar(100) |  | Y | 역할명 |
| description | varchar(300) |  |  | 설명 |
| created_at | timestamp |  | Y | 생성일시 |
| updated_at | timestamp |  | Y | 수정일시 |

### TB_USERS
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| user_id | bigint | Y | Y |  | 사용자 ID |
| login_id | varchar(100) |  | Y |  | 로그인 ID |
| password_hash | varchar(255) |  | Y |  | 비밀번호 해시 |
| name | varchar(100) |  | Y |  | 사용자명 |
| role_code | varchar(30) |  | Y | TB_ROLES.role_code | 역할 코드 |
| email | varchar(200) |  |  |  | 이메일 |
| status | varchar(20) |  | Y |  | ACTIVE/INACTIVE/LOCKED |
| last_login_at | timestamp |  |  |  | 마지막 로그인 |
| created_at | timestamp |  | Y |  | 생성일시 |
| updated_at | timestamp |  | Y |  | 수정일시 |

### TB_MENU_PERMISSIONS
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| role_code | varchar(30) | Y | Y | TB_ROLES.role_code | 역할 코드 |
| menu_code | varchar(50) | Y | Y |  | 메뉴 코드 |
| can_view | boolean |  | Y |  | 조회 권한 |
| can_edit | boolean |  | Y |  | 수정 권한 |
| can_approve | boolean |  | Y |  | 승인 권한 |
| created_at | timestamp |  | Y |  | 생성일시 |
| updated_at | timestamp |  | Y |  | 수정일시 |

### TB_PRODUCTION_ORDER
| 컬럼명 | 타입 | PK | NN | 설명 |
|---|---|---:|---:|---|
| order_id | bigint | Y | Y | 생산오더 ID |
| erp_order_no | varchar(100) |  | Y | ERP 오더번호 |
| product_code | varchar(100) |  | Y | 제품 코드 |
| product_name | varchar(200) |  |  | 제품명 |
| plan_qty | numeric(18,3) |  | Y | 계획 수량 |
| due_date | date |  | Y | 납기일 |
| priority_code | varchar(20) |  | Y | 우선순위 |
| order_status | varchar(20) |  | Y | 상태 |
| line_code | varchar(50) |  |  | 주 생산라인 |
| created_at | timestamp |  | Y | 생성일시 |
| updated_at | timestamp |  | Y | 수정일시 |

### TB_WORK_ORDER
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| work_order_id | bigint | Y | Y |  | 작업지시 ID |
| order_id | bigint |  | Y | TB_PRODUCTION_ORDER.order_id | 생산오더 ID |
| process_code | varchar(50) |  | Y |  | 공정 코드 |
| line_code | varchar(50) |  | Y |  | 라인 코드 |
| equipment_id | bigint |  |  | TB_EQUIPMENT.equipment_id | 설비 ID |
| plan_start_at | timestamp |  |  |  | 계획 시작 |
| plan_end_at | timestamp |  |  |  | 계획 종료 |
| actual_start_at | timestamp |  |  |  | 실제 시작 |
| actual_end_at | timestamp |  |  |  | 실제 종료 |
| work_status | varchar(20) |  | Y |  | 상태 |
| buffer_color | varchar(20) |  |  |  | 버퍼 신호 |
| created_at | timestamp |  | Y |  | 생성일시 |
| updated_at | timestamp |  | Y |  | 수정일시 |

### TB_PRODUCTION_RESULT
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| result_id | bigint | Y | Y |  | 실적 ID |
| work_order_id | bigint |  | Y | TB_WORK_ORDER.work_order_id | 작업지시 ID |
| good_qty | numeric(18,3) |  | Y |  | 양품 수량 |
| defect_qty | numeric(18,3) |  | Y |  | 불량 수량 |
| scrap_qty | numeric(18,3) |  |  |  | 폐기 수량 |
| operator_id | bigint |  |  | TB_USERS.user_id | 작업자 |
| shift_code | varchar(20) |  |  |  | 근무조 |
| recorded_at | timestamp |  | Y |  | 기록일시 |
| created_at | timestamp |  | Y |  | 생성일시 |

### TB_QUALITY_RESULT
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| quality_result_id | bigint | Y | Y |  | 품질결과 ID |
| work_order_id | bigint |  | Y | TB_WORK_ORDER.work_order_id | 작업지시 ID |
| inspection_code | varchar(50) |  | Y |  | 검사 코드 |
| result_code | varchar(20) |  | Y |  | PASS/FAIL |
| defect_type_code | varchar(50) |  |  |  | 불량 유형 |
| defect_qty | numeric(18,3) |  |  |  | 불량 수량 |
| inspected_by | bigint |  |  | TB_USERS.user_id | 검사자 |
| inspected_at | timestamp |  | Y |  | 검사일시 |
| remark | varchar(500) |  |  |  | 비고 |
| created_at | timestamp |  | Y |  | 생성일시 |

### TB_EQUIPMENT
| 컬럼명 | 타입 | PK | NN | 설명 |
|---|---|---:|---:|---|
| equipment_id | bigint | Y | Y | 설비 ID |
| equipment_code | varchar(100) |  | Y | 설비 코드 |
| equipment_name | varchar(200) |  | Y | 설비명 |
| line_code | varchar(50) |  | Y | 라인 코드 |
| equipment_type | varchar(50) |  |  | 설비 유형 |
| status | varchar(20) |  | Y | RUN/STOP/IDLE/MAINTENANCE |
| location_code | varchar(50) |  |  | 위치 코드 |
| last_signal_at | timestamp |  |  | 마지막 신호 수신 |
| created_at | timestamp |  | Y | 생성일시 |
| updated_at | timestamp |  | Y | 수정일시 |

### TB_EQUIPMENT_EVENT
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| event_id | bigint | Y | Y |  | 설비 이벤트 ID |
| equipment_id | bigint |  | Y | TB_EQUIPMENT.equipment_id | 설비 ID |
| event_type | varchar(50) |  | Y |  | STATUS/ALARM/SENSOR |
| event_code | varchar(100) |  |  |  | 이벤트 코드 |
| event_value | varchar(200) |  |  |  | 이벤트 값 |
| severity | varchar(20) |  |  |  | INFO/WARN/CRITICAL |
| occurred_at | timestamp |  | Y |  | 발생일시 |
| received_at | timestamp |  | Y |  | 수신일시 |
| raw_payload | text |  |  |  | 원문 데이터 |

### TB_INVENTORY_STOCK
| 컬럼명 | 타입 | PK | NN | 설명 |
|---|---|---:|---:|---|
| stock_id | bigint | Y | Y | 재고 ID |
| item_code | varchar(100) |  | Y | 품목 코드 |
| item_name | varchar(200) |  |  | 품목명 |
| location_code | varchar(50) |  | Y | 저장 위치 |
| lot_no | varchar(100) |  |  | LOT 번호 |
| qty_on_hand | numeric(18,3) |  | Y | 현재고 |
| qty_allocated | numeric(18,3) |  | Y | 할당수량 |
| unit_code | varchar(20) |  |  | 단위 |
| updated_at | timestamp |  | Y | 수정일시 |

### TB_WIP
| 컬럼명 | 타입 | PK | NN | FK | 설명 |
|---|---|---:|---:|---|---|
| wip_id | bigint | Y | Y |  | WIP ID |
| order_id | bigint |  | Y | TB_PRODUCTION_ORDER.order_id | 생산오더 ID |
| process_code | varchar(50) |  | Y |  | 공정 코드 |
| qty_wip | numeric(18,3) |  | Y |  | 재공 수량 |
| line_code | varchar(50) |  |  |  | 라인 코드 |
| updated_at | timestamp |  | Y |  | 수정일시 |

### TB_ALERT
| 컬럼명 | 타입 | PK | NN | 설명 |
|---|---|---:|---:|---|
| alert_id | bigint | Y | Y | 알람 ID |
| alert_type | varchar(50) |  | Y | 품질/설비/재고/일정 |
| severity | varchar(20) |  | Y | LOW/MEDIUM/HIGH/CRITICAL |
| source_type | varchar(50) |  | Y | 원천 엔터티 타입 |
| source_id | bigint |  | Y | 원천 엔터티 ID |
| message | varchar(500) |  | Y | 메시지 |
| status | varchar(20) |  | Y | OPEN/ACK/CLOSED |
| acknowledged_by | bigint |  |  | 확인자 |
| acknowledged_at | timestamp |  |  | 확인일시 |
| created_at | timestamp |  | Y | 생성일시 |
| closed_at | timestamp |  |  | 종료일시 |

### TB_AUDIT_LOG
| 컬럼명 | 타입 | PK | NN | 설명 |
|---|---|---:|---:|---|
| audit_id | bigint | Y | Y | 감사로그 ID |
| actor_id | bigint |  |  | 수행자 |
| action_type | varchar(50) |  | Y | CREATE/UPDATE/DELETE/APPROVE/LOGIN |
| target_type | varchar(50) |  | Y | 대상 엔터티 타입 |
| target_id | bigint |  | Y | 대상 ID |
| before_json | jsonb |  |  | 변경 전 |
| after_json | jsonb |  |  | 변경 후 |
| ip_address | varchar(100) |  |  | IP |
| created_at | timestamp |  | Y | 생성일시 |

## 5. 데이터 무결성 규칙
- `TB_USERS.role_code`는 반드시 `TB_ROLES.role_code`에 존재해야 한다.
- `TB_WORK_ORDER.order_id`는 반드시 유효한 생산오더를 참조해야 한다.
- `TB_PRODUCTION_RESULT` 수량 컬럼은 음수일 수 없다.
- `TB_QUALITY_RESULT.result_code='FAIL'`이면 `defect_type_code` 또는 `remark` 중 하나는 필수다.
- `TB_ALERT.status='ACK'`이면 `acknowledged_by`, `acknowledged_at`가 필수다.

## 6. 다음 액션
- 실제 ERD 다이어그램(draw.io / Mermaid) 생성
- 코드 테이블 상세정의 추가
- 테이블별 DDL 초안 작성