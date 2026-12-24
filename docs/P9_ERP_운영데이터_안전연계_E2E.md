# P9 ERP·운영데이터 연계 안전화
기준: P8 AX-MES #17, AX-ERP main. 실제 운영계/실제 ERP 데이터 변경 없이 분리 PostgreSQL과 합성 계정으로 개발·검증한다.

| 현장 시나리오 | 안전 기준 |
|---|---|
| 동일 WO 중간공정 9EA, 최종공정 7EA/불량 1EA | ERP WO 완료 이벤트 1건에 최종 7/1만 포함. 공정별 이력은 별개. |
| ERP 미구성, 키 누락, 응답 유실/비정상 200 | 미발행 보존, 동일 UUID로 재시도. ERP RECEIVED/DUPLICATE + eventId 일치 후에만 publishedAt 기록. |
| ERP 이중 수신 및 부분실적 | ERP 별도 durable inbox 1건, 재고·LOT·전표 및 오더 상태 불변. 원문은 대사 대기. |
| 복수 HTTP 대상 중 일부 실패 | 전체 at-least-once 재전송, 동일 event ID 유지. 소비자 멱등 필수(정확히 한 번 전달 주장 금지). Archive 보관 결과와 업무 전달 독립. |
| MPS 0·NaN·과대 정밀도·월단위 cycle 또는 ID 충돌 | HTTP 400/409, 작업지시 생성 없음. |
| PP/MRP 같은 mpsId 재전송 또는 수정 | 같은 품목/수량/주간은 DUPLICATE_PLAN; 다른 계획은 409 및 운영 대사. 신규 WO 중복 없음. |
| 미매핑/비활성 routing | 409, 수신 성공 처리하지 않음. 기준정보 보완 뒤 동일 이벤트 재처리. |

## 설정 및 배포 게이트
- ERP_COMPLETION_URL은 새 ERP 수신 엔드포인트 전용, ERP_EVENT_API_KEY와 ERP의 ERP_MES_COMPLETION_KEY(최소 32자)를 동일한 회전 전용 키로 설정. Generic EVENT_RELAY_MAP과 키 분리. TLS 운영 게이트, 실제 환경 URL/키는 본 변경에 포함하지 않음.
- 기존 process-result event는 PP/MRP 등 운영 분석용. 중앙 event schema 카탈로그에 새 WO completion v1 등록 및 호환성 합의 필요.
- 생산 DB는 신규 nullable mpsId와 unique index (005 SQL)의 additive 마이그레이션 필요. 기존 MPS timestamp 채번 WO는 원본 mpsId 추정 금지. MPS_AUTO_CREATE_ENABLED 기본 false; 기존 WOs 대사, 계획 SoR 확정, producer 인증/주간 계약 보완 이후 활성화.
- PP/MRP 원본 AX-FPnMRP commit 8c69ffd613c4b558513b1b849e45b39f9f962b8a에서 mpsId=MPS-PlanEntry ID, periodWeek가 SOP cycle로 대체될 수 있고, 발신 내부 인증 헤더 없음. MES가 ISO week 또는 월요일 날짜만 허용하므로 해당 원본 발행 규약 보완·재전송 경로가 다음 과제. 이 저장소 변경은 본 PR에 포함하지 않음.
- ERP inbox는 수신·대사만, 회계/재고 전표·ERP 오더 완료 자동화 금지. ERP WO·plant·warehouse·UOM·LOT 매핑 및 출고 SoR 합의 후 승인 흐름 필요. 생산마감 및 partial/재작업 경정 정책 확정 후 단계적 운영 전환.
- Generic relay는 운영에서 대상 미설정/오류도 미발행 보존, attempts 낮은 건 우선. 개발 로그 모드 유지. 대상별 ACK 저장은 구현하지 않음; 중복 소비자 보호 필요.
- 운영 main merge·배포·데이터 및 키 변경 없음.

## 재현
MES API: fresh local DB mes_e2e, MES_E2E=1, npm ci / prisma generate / prisma db push / npm run build / node --test test/mes-integration.test.cjs. Cross-app optional P9-04: 별도 local ERP FastAPI (별도 신규 erp_e2e PG), 합성 ERP production_order external_no=P9-OUTPUT, 품목 ERP-P7-ITEM/EA 준비. P9_ERP_URL=http://127.0.0.1:<port>/api/integrations/mes/work-order-completed 및 P9_ERP_KEY=합성 ERP 수신 키. 절대로 운영 URL/DB로 실행하지 않는다.

### 실검증 결과 (2026-12-24)
- NestJS API build 성공. 실제 PostgreSQL+HTTP 업무 회귀 66/66, 신규 P9 6/6(실제 ERP FastAPI 수신/재전송 포함) = 72/72. ERP pytest 162/162, 신규 수신함 migration 0001→0011 신규 PG 적용 확인. 실제 운영 데이터 변경 0건.

PR 기준 재확인: P8 #17의 기존 스택 브랜치는 종료/삭제되었으며 main 064674e97b18f36b35c523e1ed2ec6e67280c159에 통합된 후 P9 변경 파일의 기존 blob이 #17과 동일함을 확인했다. 최신 main 기준으로 P9 변경만 별도 반영한다.
