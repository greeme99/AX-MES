# P32 알람 영속성 및 확인 동시성

## 확인한 결함

- `AlarmService`가 메모리 배열을 읽기 원천으로 사용하고 DB 저장은 fire-and-forget이어서 프로세스 재기동 시 목록/미확인 수가 초기화될 수 있었다.
- create가 반환된 뒤 DB id가 채워지기 전 ACK가 들어오면 ACK 저장을 건너뛸 수 있었다.
- DB ACK 경로는 `findUnique` 후 `update`라 경쟁 요청의 상태를 원자적으로 검사하지 않았고 호출자 식별자를 받지 않았다.

## 변경 범위

- Alert DB를 목록, 건수, ACK의 단일 원천으로 사용한다. 기존 `/alarms`, `/alarms/count`, `/alarms/:id/acknowledge`, `/alerts/live`, `/alerts/:id/ack` 경로는 유지한다.
- Alert 생성을 await하고 저장된 DB id를 반환한다. DB 오류는 삼키지 않는다. 동일 code/source의 미확인 알람 5분 중복 억제는 직렬화 DB 트랜잭션으로 유지한다.
- ACK는 `OPEN` 조건을 포함한 원자적 `updateMany`로 한 번만 상태를 바꾸고, 인증된 username을 `acknowledgedBy`에 기록한다. ACK 권한은 `alarm:ack`; 기본 운영 역할에는 이 권한을 임의 부여하지 않았다.
- P31 데이터의 기존 Alert 행을 유지하는 additive nullable display/code 컬럼과 조회 인덱스를 추가했다. 기존 외부 alertType 호환을 위해 `EQUIPMENT` 표시는 `MACHINE`으로 정규화한다.
- 설비 상태 변경 트랜잭션이 커밋된 뒤 알람을 저장/브로드캐스트한다. 다른 재고 부족·작업지시 보류·설비 이벤트·KPI 발생 조건은 변경하지 않는다.

## 합성 검증

`api/test/mes-p32-alarm-durability.test.cjs`는 DB 저장 완료 응답, 5분 중복 억제, 읽기 목록/건수 일치, 미권한 403, 두 사용자 동시 ACK, 인증자 보존, 앱 재기동 뒤 알람/ACK 유지, 저장 실패 전파를 검증한다. `api/test/p32-migration-preservation.sh`는 P31 Alert 데이터를 삽입한 뒤 additive migration을 적용해 원문/status 보존을 확인한다.

## 운영 전 보류

- 현재 기본 역할 중 `alarm:ack`가 부여된 역할은 없다. 운영에서 확인 권한을 줄 역할을 IAM 담당자가 결정해야 한다.
- 운영 DB 마이그레이션/데이터 점검, threshold 및 공식 alert 발생 정책, 운영 배포는 이번 범위에 포함하지 않았다.
