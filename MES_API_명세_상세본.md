# MES Portal API 명세 상세본

## 1. 문서 목적
이 문서는 MES Portal의 API 인터페이스를 정의한다. 프론트엔드, 외부 시스템, 설비/ERP/AI 연계 모듈이 동일한 계약으로 개발될 수 있도록 요청/응답/오류/권한 기준을 상세화한다.

## 2. 공통 규칙

### 2.1 Base URL
- DEV: `/api`
- STAGING: `/api`
- PROD: `/api`

### 2.2 인증
- 방식: JWT Bearer Token
- 헤더: `Authorization: Bearer {access_token}`

### 2.3 공통 응답 형식
```json
{
  "success": true,
  "code": "OK",
  "message": "정상 처리되었습니다.",
  "data": {}
}
```

### 2.4 공통 오류 형식
```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "필수값이 누락되었습니다.",
  "errors": [
    {
      "field": "login_id",
      "reason": "required"
    }
  ]
}
```

## 3. 인증 API

### 3.1 로그인
**POST** `/api/auth/login`

**Request**
```json
{
  "login_id": "operator01",
  "password": "********"
}
```

**Response**
```json
{
  "success": true,
  "code": "OK",
  "message": "로그인 성공",
  "data": {
    "access_token": "jwt-access-token",
    "refresh_token": "jwt-refresh-token",
    "user": {
      "user_id": 101,
      "name": "홍길동",
      "role_code": "operator"
    }
  }
}
```

### 3.2 토큰 갱신
**POST** `/api/auth/refresh`

### 3.3 내 정보 조회
**GET** `/api/auth/me`

## 4. 대시보드 / 분석 API

### 4.1 대시보드 요약
**GET** `/api/dashboard/summary`

**권한**
- operator, supervisor, manager

**Query**
- `line_code` optional
- `shift_code` optional
- `base_date` optional

**Response**
```json
{
  "success": true,
  "code": "OK",
  "data": {
    "kpis": {
      "production_qty": 1250,
      "defect_rate": 1.8,
      "oee": 78.5,
      "downtime_minutes": 35
    },
    "alerts_open": 4,
    "line_status": [
      {
        "line_code": "L1",
        "status": "RUN",
        "current_order_no": "PO-20260603-001"
      }
    ]
  }
}
```

### 4.2 KPI 추이 조회
**GET** `/api/analytics/kpi`

### 4.3 월간 추이 조회
**GET** `/api/analytics/trends`

## 5. 생산 API

### 5.1 생산오더 목록 조회
**GET** `/api/production/orders`

### 5.2 생산오더 상세조회
**GET** `/api/production/orders/{order_id}`

### 5.3 작업지시 생성
**POST** `/api/production/work-orders`

**Request**
```json
{
  "order_id": 1001,
  "process_code": "PROC-10",
  "line_code": "L1",
  "equipment_id": 301,
  "plan_start_at": "2026-06-03T09:00:00",
  "plan_end_at": "2026-06-03T12:00:00"
}
```

### 5.4 작업지시 목록 조회
**GET** `/api/production/work-orders`

### 5.5 생산실적 등록
**POST** `/api/production/results`

**Request**
```json
{
  "work_order_id": 5001,
  "good_qty": 120,
  "defect_qty": 3,
  "scrap_qty": 1,
  "operator_id": 101,
  "shift_code": "DAY"
}
```

### 5.6 생산일정 수정
**PATCH** `/api/production/schedules/{work_order_id}`

## 6. 품질 API

### 6.1 검사 목록 조회
**GET** `/api/quality/inspections`

### 6.2 품질 결과 등록
**POST** `/api/quality/results`

**Request**
```json
{
  "work_order_id": 5001,
  "inspection_code": "INSP-01",
  "result_code": "FAIL",
  "defect_type_code": "BURR",
  "defect_qty": 2,
  "inspected_by": 210,
  "remark": "표면 burr 발생"
}
```

### 6.3 불량 목록 조회
**GET** `/api/quality/defects`

## 7. 설비 API

### 7.1 설비 상태 조회
**GET** `/api/equipment/status`

### 7.2 설비 알람 조회
**GET** `/api/equipment/alarms`

### 7.3 설비 이벤트 수신
**POST** `/api/equipment/events`

**Request**
```json
{
  "equipment_code": "EQ-L1-01",
  "event_type": "STATUS",
  "event_code": "RUN",
  "event_value": "1",
  "severity": "INFO",
  "occurred_at": "2026-06-03T10:15:20"
}
```

## 8. 재고 / WIP API

### 8.1 재고 조회
**GET** `/api/inventory/stocks`

### 8.2 WIP 조회
**GET** `/api/inventory/wip`

### 8.3 입출고 등록
**POST** `/api/inventory/movements`

**Request**
```json
{
  "item_code": "RM-100",
  "location_code": "WH-01",
  "movement_type": "ISSUE",
  "qty": 50,
  "reference_no": "WO-5001"
}
```

## 9. 관리자 API

### 9.1 사용자 목록 조회
**GET** `/api/admin/users`

### 9.2 사용자 생성
**POST** `/api/admin/users`

### 9.3 역할 목록 조회
**GET** `/api/admin/roles`

### 9.4 메뉴 권한 저장
**PUT** `/api/admin/roles/{role_code}/menus`

## 10. 통합 API

### 10.1 ERP 수주 동기화
**POST** `/api/integration/erp/orders/sync`

**Request**
```json
{
  "request_id": "ERP-SYNC-20260603-001",
  "orders": [
    {
      "erp_order_no": "SO-20260603-01",
      "product_code": "P-100",
      "plan_qty": 500,
      "due_date": "2026-06-05",
      "priority_code": "HIGH"
    }
  ]
}
```

### 10.2 ERP 품목 동기화
**POST** `/api/integration/erp/items/sync`

### 10.3 AI 예측 결과 반영
**POST** `/api/integration/ai/predictions`

**Request**
```json
{
  "prediction_type": "DEFECT_RISK",
  "target_type": "WORK_ORDER",
  "target_id": 5001,
  "risk_score": 0.83,
  "recommendation": "설비점검 후 재가동 권장"
}
```

## 11. 알람 API

### 11.1 실시간 알람 조회
**GET** `/api/alerts/live`

### 11.2 알람 확인 처리
**PATCH** `/api/alerts/{alert_id}/ack`

## 12. 이벤트 / 비동기 규칙
- `production.result.recorded`
- `quality.defect.detected`
- `equipment.status.changed`
- `inventory.shortage.detected`
- `alert.created`

## 13. 검증 기준
- 모든 생성/수정 API는 감사로그 적재
- 권한 없는 호출은 403 반환
- 필수값 누락 시 400 또는 422 반환
- ERP/설비/AI 연계 API는 `request_id` 또는 추적키 보관 권장

## 14. 다음 액션
- OpenAPI YAML 초안 작성
- TypeScript interface 생성
- Postman/Bruno 테스트 컬렉션 생성