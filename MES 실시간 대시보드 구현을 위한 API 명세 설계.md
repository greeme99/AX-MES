<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# MES 실시간 대시보드 구현을 위한 API 명세 설계

MES 실시간 대시보드용 API는 **REST + WebSocket(또는 SSE)** 조합으로 설계하는 것이 가장 적합합니다. AVEVA MES Web API V3는 RESTful 표준에 맞춘 모델 기반 API를 제공하고, 실시간 상태 반영은 이벤트 스트림 방식이 필요합니다.[^1][^2]

## API 설계 원칙

API는 조회성 데이터와 실시간 이벤트를 분리해야 합니다. 조회는 REST, 실시간 갱신은 WebSocket, 알림 브로드캐스트는 이벤트 토픽으로 나누면 유지보수가 쉽습니다.[^2][^1]
모든 응답은 `timestamp`, `siteId`, `lineId`, `machineId`, `seqNo`, `traceId`를 포함해 대시보드와 로그를 쉽게 연결해야 합니다.
이벤트는 중복 수신 가능성을 고려해 `eventId`와 `idempotencyKey`를 둬야 합니다.
대시보드는 결국 “현재값”보다 “변화 이벤트”를 받는 구조가 안정적입니다.[^3][^4]

## 권장 API 구조

아래처럼 4개 계층으로 나누면 깔끔합니다.[^3][^2]


| 계층 | 역할 | 예시 |
| :-- | :-- | :-- |
| Master API | 기준정보 조회 | 라인, 설비, 품목, 공정 |
| Snapshot API | 현재 상태 조회 | 현재 OEE, 설비 상태, WIP |
| History API | 기간 조회 | 교대별 실적, 다운타임 이력 |
| Realtime API | 이벤트 수신 | machine-status, production-report |

## 핵심 엔드포인트

MES 실시간 대시보드에서 자주 쓰는 엔드포인트는 다음 구성이 좋습니다.[^5][^2]


| Method | Endpoint | 설명 |
| :-- | :-- | :-- |
| GET | `/api/v1/dashboard/overview` | 공장/라인 요약 KPI |
| GET | `/api/v1/dashboard/line/{lineId}` | 특정 라인 현재 상태 |
| GET | `/api/v1/dashboard/machine/{machineId}` | 설비 상세 상태 |
| GET | `/api/v1/dashboard/oee?siteId=&date=` | OEE 조회 |
| GET | `/api/v1/dashboard/downtime?lineId=&from=&to=` | 다운타임 이력 |
| GET | `/api/v1/dashboard/production?woId=` | 작업지시 실적 |
| GET | `/api/v1/dashboard/wip?lineId=` | 공정별 WIP |
| GET | `/api/v1/dashboard/quality?lineId=` | 품질/불량 요약 |
| GET | `/api/v1/dashboard/alerts?siteId=` | 활성 알람 |
| GET | `/api/v1/dashboard/trend/oee?lineId=&range=` | OEE 트렌드 |

## WebSocket 채널

실시간 대시보드는 이벤트 구독 모델이 핵심입니다. 이벤트 토픽을 화면 단위로 설계하면 프론트가 단순해집니다.[^1][^3]


| Topic | 용도 | 갱신 주기 |
| :-- | :-- | :-- |
| `dashboard.overview` | 공장 요약 KPI | 5~10초 |
| `line.{lineId}.status` | 라인 상태 | 즉시 |
| `machine.{machineId}.status` | 설비 상태 | 즉시 |
| `machine.{machineId}.alarm` | 알람 | 즉시 |
| `line.{lineId}.production` | 생산실적 | 1~5초 |
| `line.{lineId}.downtime` | 다운타임 | 즉시 |
| `line.{lineId}.quality` | 검사/불량 | 즉시 |
| `shift.summary` | 교대 집계 | 30~60초 |

WebSocket 연결 후에는 `subscribe` 메시지로 필요한 토픽만 받게 하는 방식이 효율적입니다.[^6][^1]

## 응답 모델

응답 모델은 화면에서 바로 쓸 수 있게 **평탄화된 형태**가 좋습니다. 예를 들면 다음 구조가 적합합니다.

```json
{
  "traceId": "c9d2...",
  "timestamp": "2026-05-30T11:15:00+09:00",
  "siteId": "S1",
  "lineId": "L01",
  "oee": 85.3,
  "availability": 92.1,
  "performance": 89.2,
  "quality": 97.8,
  "status": "RUNNING",
  "wipQty": 38,
  "goodQty": 423,
  "scrapQty": 12,
  "activeAlarms": 2
}
```

이렇게 하면 대시보드 렌더링이 단순해지고, 프론트에서 추가 조인이 거의 필요 없습니다.
상세 화면은 별도 상세 API로 분리하고, 대시보드는 요약값만 받는 구조가 좋습니다.[^2]

## 이벤트 모델

실시간 이벤트는 공통 헤더와 도메인 payload를 분리해야 합니다.[^1][^3]

```json
{
  "eventId": "evt-001",
  "eventType": "machine-status",
  "siteId": "S1",
  "lineId": "L01",
  "machineId": "M01",
  "ts": "2026-05-30T11:15:00+09:00",
  "payload": {
    "status": "RUNNING",
    "reasonCode": null,
    "runTimeSec": 7200
  }
}
```

권장 이벤트 타입은 다음과 같습니다.

- `machine-status`.
- `production-report`.
- `downtime-event`.
- `alarm-event`.
- `quality-event`.
- `wip-update`.
- `oee-update`.
- `shift-close`.


## 인증과 보안

실시간 API는 인증 만료와 재연결을 반드시 고려해야 합니다. 토큰 기반 인증과 토픽 단위 권한을 함께 두는 것이 좋습니다.[^6][^1]
권장 방식은 `JWT + Refresh Token + RBAC/ABAC` 조합입니다.
공장/라인/설비 단위 접근제어를 넣어야 다공장 운영에서 데이터 노출을 막을 수 있습니다.
WebSocket에는 `ping/pong` heartbeat와 재접속 로직을 넣어 세션 끊김을 최소화해야 합니다.[^6][^1]

## 백엔드 구현 구조

백엔드는 5개 레이어로 나누면 유지보수가 쉽습니다.

1. API Gateway.
2. Realtime Ingestion Service.
3. Dashboard Query Service.
4. Aggregation Service.
5. Alert/Rule Service.

이 구조는 MES처럼 이벤트 빈도가 높은 시스템에서 특히 유리합니다.[^3][^2]

## 추천 MVP 범위

처음에는 아래 6개 API만으로도 충분합니다.

- `GET /dashboard/overview`.
- `GET /dashboard/line/{lineId}`.
- `GET /dashboard/machine/{machineId}`.
- `GET /dashboard/downtime`.
- `GET /dashboard/oee`.
- `WS /realtime`.

그 다음 `quality`, `wip`, `shift summary`, `trend`를 확장하면 됩니다.
이 순서가 바이브 코딩으로 개발할 때 가장 빠르고 안정적입니다.[^2][^3]

원하시면 다음 답변에서 **이 API 명세를 바로 OpenAPI 3.1 형식 초안**으로 정리해드리겠습니다.
<span style="display:none">[^10][^7][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://docs.recall.ai/docs/real-time-websocket-endpoints

[^2]: https://docs.aveva.com/bundle/mes-web-api-v3/page/topic1.html

[^3]: https://simplico.net/2026/03/09/building-a-real-time-oee-tracking-system-for-manufacturing-plants/

[^4]: https://arxiv.org/pdf/2201.06465.pdf

[^5]: https://docs.sepasoft.com/resources/Storage/mes-module-tutorials/OEE Demo Getting Started (20425).pdf

[^6]: https://help.yeastar.com/en/p-series-cloud-edition/developer-guide/monitor-websocket-api-events-with-postman.html

[^7]: https://www.linkedin.com/posts/dsiinnovationsllc_mes-oee-manufacturing-activity-7458151480898945026-Rf0F

[^8]: https://community.grafana.com/t/manufacturing-execution-system-mes-with-grafana/82891

[^9]: https://docs.aveva.com/bundle/manufacturing-execution-system/page/73930.html

[^10]: https://sgsystemsglobal.com/glossary/mes-manufacturing-execution-system/

