# MES 작업 컨텍스트 노트

## 2026-07-21 · Wave 3 W3-1 PLM Revision 소비 구현 (Claude)

C3 Design-to-Release 체인의 첫 소비자를 구현했다(06 ADR-017·020, 문서 15 Wave 3).

**설계 판단.** PLM 발행 3종에 소비자가 0개였다. ADR-020 (b)안으로 PLM→MDM은 이벤트가 아닌 내부 API 위임으로 정해졌으므로, 실질 소비자는 MES다. **설계 원본이 바뀌면 현장 작업지시가 따라가야 한다**는 제조업 C3의 본질을 최소 범위로 구현했다.

**구현.**

- `prisma/schema.prisma`에 `MesInboxEvent` 추가, `db/migrations/002_mes_inbox.sql` 생성
- `src/modules/plm-integration/plm-revision.consumer.ts` — 멱등 소비, 품목 Revision·도면번호 갱신, 진행 중 작업지시에 설계변경 통지
- `plm-integration.controller.ts` — `POST /api/internal/events/plm-revision-released`
- `app.module.ts`에 모듈 등록

**동작.** PLM `productCode` ↔ MES `itemCode` 대사 후 다음을 한 트랜잭션으로 처리한다.

1. Inbox 멱등 확인
2. `Item.revision`·`drawingNo` 갱신
3. 미완료 작업지시(PLANNED·RELEASED·IN_PROGRESS·ON_HOLD)마다 Alert 생성

**설계 결정 3건.**

1. **IN_PROGRESS는 CRITICAL, 나머지는 WARNING.** 이미 가공 중인 작업지시의 도면이 바뀌는 것이 가장 위험하다.
2. **완료·마감·취소 작업지시는 통지하지 않는다.** 소급 알림은 소음이다.
3. **미매핑 건은 Inbox에 기록하지 않는다.** 품목 등록 후 재처리가 가능해야 한다. Wave 2 PP/MRP 소비자와 동일 원칙이다.

**MES는 판단하지 않는다.** 설계변경 통지만 하고 작업 중단 여부는 현장이 결정한다. 자동 중단은 생산 리스크가 커서 범위에서 제외했다.

**검증.** `prisma validate` 통과, `prisma generate` 성공, **typecheck EXIT=0**. 실제 소스에 프레임워크 import만 국소 스텁으로 교체해 Node 런타임으로 **14건 검증 FAIL 0**이다. 멱등·미매핑·심각도 분기·완료 WO 제외·도면번호 기본값 유지를 포함한다.
