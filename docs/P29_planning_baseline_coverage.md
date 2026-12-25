# P29 작업달력·자원 기준정보 커버리지

기준 P28 #36 head 208eb9eefe5568f399edaeea66a87a4998bf1069. 합성 PostgreSQL, Nest API, Chromium CI만 사용합니다.

## 화면 및 범위

| 메뉴 | 상태 | 구현 범위 |
|---|---|---|
| mrm-030 작업달력 | 구현 | 명시한 달력의 IANA 시간대, 유효 기간, 날짜별 근무일/휴일, 순서가 있는 local wall-clock 구간. 구간이 자정을 넘으면 다음 날 종료 플래그를 저장 |
| prod-002 Resource Plan Master | 제한 구현 | 기존 활성 WorkCenter/Machine/Operator 중 정확히 하나를 FK 참조하고 코드·이름·유효 기간을 관리하는 내부 자원 catalog. 계획 시뮬레이션·가용능력 계산은 제공하지 않음 |
| mrm-042 자원 운영 | 보류(B) | 자원 종류별 운영 상태·용량·할당 정책·owner 계약이 추가로 필요 |

P28의 A 13 / B 42 / C 45 중, P24에서 내부 작업달력 구조가 B였던 mrm-030을 이 구현 범위에서 A로 이동합니다. prod-002는 내부 자원 catalog만 구현되어 계획용 능력·제약 계약이 없는 상태라 B에 유지합니다. 총 분류는 A 14 / B 41 / C 45. 기존 164 메뉴 smoke의 P28 기준 78개 매핑/86개 placeholder에서 두 메뉴 route가 추가되어 80개 매핑/84개 placeholder가 됩니다. CI 출력이 최종 확인값입니다.

## 규칙

- 달력 날짜는 calendar/date 조합으로 고유하며 설정한 유효 기간 안이어야 합니다.
- 근무 구간은 분 단위 현지 시각과 calendar IANA time zone을 저장합니다. 동일 날짜, 전날 자정 통과 구간 및 다음 날짜 구간과 겹치면 거부합니다.
- 휴일에는 활성 구간을 추가할 수 없습니다. 근무일을 휴일로 바꾸려면 연결 구간을 먼저 비활성화해야 합니다.
- 시작·종료 순서가 endsNextDay와 일치해야 합니다. 실제 경과 시간, DST 절단, 교대 배정 또는 계획 시간은 산출하지 않습니다.
- ResourceBaseline은 활성 WorkCenter/Machine/Operator 하나를 정확히 참조합니다. 자원 동일성 및 inclusive effective date overlap를 거부하며 capacity를 기본값으로 채우지 않습니다.
- 변경은 revision 조건 update 및 actor before/after history로 기록합니다. 조회 권한과 planning write 권한을 분리하고 데모 화면은 읽기 전용입니다.

## 운영 전 결정 필요

공장·사업장별 달력 소유자/상속, 교대 정의 및 자정/서머타임 규칙, 달력의 생산계획 적용 범위, 휴일 변경 승인, resource capacity 단위/값·유효기간 중첩 정책, 계획/실적 귀속, OEE 분모와 설비 정지 분류를 결정해야 합니다. 현재 레코드는 내부 입력값이며 실제 생산계획·KPI에 연결되지 않습니다.
