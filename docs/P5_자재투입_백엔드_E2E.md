# P5 자재투입 원장·Full-kitting 수량 E2E

실제 Nest HTTP + 신규 PostgreSQL16.16, 합성 작업지시·자재. 기존 2/6 → 수정 6/6, 기존 workflow 11, auth 14, inventory 12 포함 43/43 통과. 
- Decimal(15,6) 계획량은 양수, 실투입량 0 이상. 소수 7자리/범위 초과/null은 400, DB 반올림이나 500 방지. 계획량 0으로 반올림된 과거 행은 허위 완료 처리 금지.
- 1.234567의 부분/완료 투입과 LOT·operatorId 보존, 실투입 0 정정 시 현재 입력 시각 해제. LOT null은 명시적 해제.
- 자재투입 수량과 Full-kitting은 기존 자재 행 수준의 달성률이며 중복 BOM·예약·실재고 충분 여부를 자동 판단하지 않는다. 실제 창고 10 입고 후 자재투입 2→5를 기록해도 재고 10 및 입출고 원장 1건은 유지됨을 테스트했다. 재고 자동 차감이 **미구현**임을 명시. 향후 WMS/ERP 책임, 위치/LOT/단위·분할투입·반납·정산·멱등성 합의 후 원장 거래 연계 개발이 필요하다.
- 실제 운영 DB, 기존 데이터 정산, 계정·환경변수·main 변경/배포 없음. 기존 0 계획 행은 읽어 정합성 판정만 수정하고 자동 삭제/정산하지 않는다.
- 재현: 새 LOCAL mes_e2e DB, MES_E2E=1, API build 후 node --test test/mes-material.test.cjs. CI PostgreSQL suite 추가.
