<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# Prisma 트랜잭션을 사용한 MES 생산 실적 등록 서비스 구현

아래는 **Prisma 트랜잭션**을 사용하여 **생산 실적 (Production Report) 등록** 시 다음 작업을 **원자성 (ATOMIC)**으로 수행하는 서비스입니다:

1. **ProductionReportINSERT**
2. **WorkOrder 에 goodQty, scrapQty, reworkQty 누적 업데이트**
3. **WorkOrder 상태 변경** (CREATED → STARTED → FINISHED 등)
4. **Lot/Serial 생성 및 Genealogy 연결** (선택)
5. **OEE Fact 집계 업데이트** (선택)
6. **WebSocket 이벤트 브로드캐스트** (선택)

이 구조는 데이터 불일치를 방지하고, MES 에서 매우 중요한 **실적-작업지시-LOT 추적성**을 보장합니다.

***

## 1) 트랜잭션 기반 ProductionReportService

### `src/services/execution/ProductionReportService.ts`

```ts
import { db } from '@/lib/db';
import type { ProductionReport } from '@/types/execution';
import { broadcastToTopic } from '@/lib/websocket/mesWebSocket';

export class ProductionReportService {
  /**
   * 생산 실적 등록 (트랜잭션 사용)
   * - ProductionReport 생성
   * - WorkOrder goodQty/scrapQty/reworkQty 누적
   * - WorkOrder 상태 업데이트
   * - Lot/Serial/Genealogy 연결 (선택)
   * - OEE Fact 업데이트 (선택)
   * - WebSocket 이벤트 브로드캐스트
   */
  async createWithTransaction(
    payload: {
      workOrderId: string;
      operationId: string;
      machineId?: string;
      operatorId?: string;
      goodQty: number;
      scrapQty?: number;
      reworkQty?: number;
      startAt: string;
      endAt: string;
      lotNo?: string;
      serialNo?: string;
      parentLotNo?: string;
    }
  ): Promise<ProductionReport> {
    const {
      workOrderId,
      operationId,
      machineId,
      operatorId,
      goodQty,
      scrapQty = 0,
      reworkQty = 0,
      startAt,
      endAt,
      lotNo,
      serialNo,
      parentLotNo,
    } = payload;

    // 트랜잭션 시작
    const result = await db.$transaction(
      async (tx) => {
        // 1. WorkOrder 조회
        const workOrder = await tx.workOrder.findUnique({
          where: { workOrderId },
          lock: { upgrade: true }, // 낙관적 락 대안
        });

        if (!workOrder) {
          throw new Error(`WorkOrder not found: ${workOrderId}`);
        }

        // 2. ProductionReport 생성
        const report = await tx.productionReport.create({
          data: {
            workOrderId,
            operationId,
            machineId,
            operatorId,
            reportType: 'NORMAL',
            goodQty,
            scrapQty,
            reworkQty,
            startAt: new Date(startAt),
            endAt: new Date(endAt),
          },
        });

        // 3. WorkOrder 누적 업데이트
        const newGoodQty = Number(workOrder.goodQty) + goodQty;
        const newScrapQty = Number(workOrder.scrapQty) + scrapQty;
        const newReworkQty = Number(workOrder.reworkQty) + reworkQty;
        const totalProduced = newGoodQty + newScrapQty + newReworkQty;

        let newStatus = workOrder.status;

        // 상태 전이 로직
        if (workOrder.status === 'CREATED' || workOrder.status === 'ASSIGNED') {
          if (goodQty > 0 || scrapQty > 0) {
            newStatus = 'STARTED';
          }
        } else if (workOrder.status === 'STARTED' || workOrder.status === 'PAUSED') {
          if (totalProduced >= Number(workOrder.plannedQty)) {
            newStatus = 'FINISHED';
          } else {
            newStatus = 'STARTED';
          }
        }

        await tx.workOrder.update({
          where: { workOrderId },
          data: {
            goodQty: newGoodQty,
            scrapQty: newScrapQty,
            reworkQty: newReworkQty,
            status: newStatus,
            ...(newStatus === 'STARTED' && { startAt: new Date() }),
            ...(newStatus === 'FINISHED' && { endAt: new Date() }),
          },
        });

        // 4. Lot 생성 (LOT 관리가 필요한 경우)
        let lotId: string | null = null;
        if (lotNo) {
          const lot = await tx.lot.upsert({
            where: { lotNo },
            create: {
              lotNo,
              itemId: workOrder.operationId, // 실제 itemId 참조 필요
              lotType: 'SFG',
              status: 'ACTIVE',
            },
            update: {},
          });
          lotId = lot.lotId;

          // 5. Serial 생성 (시리얼 관리가 필요한 경우)
          let serialId: string | null = null;
          if (serialNo) {
            const serial = await tx.serial.upsert({
              where: { serialNo },
              create: {
                serialNo,
                itemId: workOrder.operationId,
                lotId: lot.lotId,
                status: 'ACTIVE',
              },
              update: {},
            });
            serialId = serial.serialId;

            // 6. Genealogy 연결 (parentLotNo 가 있는 경우)
            if (parentLotNo) {
              const parentLot = await tx.lot.findUnique({
                where: { lotNo: parentLotNo },
              });

              if (parentLot) {
                await tx.genealogy.create({
                  data: {
                    parentLotId: parentLot.lotId,
                    childLotId: lot.lotId,
                    relationType: 'PRODUCED',
                    qty: goodQty,
                  },
                });
              }
            }
          }
        }

        // 7. OEE Fact 업데이트 (同日 집계)
        const factDate = new Date(startAt);
        factDate.setHours(0, 0, 0, 0);

        const [oeeFact] = await tx.$queryRaw`
          SELECT * FROM oee_fact
          WHERE plant_id = (SELECT plant_id FROM work_center WHERE work_center_id = (SELECT work_center_id FROM operation WHERE operation_id = ${operationId}))
            AND machine_id = ${machineId}
            AND fact_date = ${factDate}
          LIMIT 1
        `;

        if (oeeFact) {
          await tx.oeeFact.update({
            where: { oeeFactId: oeeFact.oee_fact_id },
            data: {
              totalQty: Number(oeeFact.total_qty) + goodQty + scrapQty,
              goodQty: Number(oeeFact.good_qty) + goodQty,
              scrapQty: Number(oeeFact.scrap_qty) + scrapQty,
            },
          });
        }

        return {
          productionReportId: report.productionReportId,
          workOrderId: report.workOrderId,
          operationId: report.operationId,
          machineId: report.machineId ?? undefined,
          operatorId: report.operatorId ?? undefined,
          reportType: report.reportType,
          goodQty: Number(report.goodQty),
          scrapQty: Number(report.scrapQty),
          reworkQty: Number(report.reworkQty),
          startAt: report.startAt.toISOString(),
          endAt: report.endAt.toISOString(),
          reportedAt: report.reportedAt.toISOString(),
        };
      },
      {
        timeout: 10000, // 10 초 타임아웃
        maxWait: 5000,  //Lock 대기 최대 5 초
      }
    );

    // 트랜잭션 성공 후 WebSocket 이벤트 브로드캐스트
    try {
      broadcastToTopic('production-report.created', {
        workOrderId,
        goodQty,
        scrapQty,
        reworkQty,
        status: result.reportedAt,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[WebSocket] Failed to broadcast production-report.created', err);
    }

    return result;
  }

  /**
   * 생산 실적 목록 조회
   */
  async list(params?: {
    workOrderId?: string;
    from?: string;
    to?: string;
  }): Promise<ProductionReport[]> {
    const result = await db.productionReport.findMany({
      where: {
        ...(params?.workOrderId && { workOrderId: params.workOrderId }),
        ...(params?.from && { startAt: { gte: new Date(params.from) } }),
        ...(params?.to && { endAt: { lte: new Date(params.to) } }),
      },
      orderBy: { reportedAt: 'desc' },
    });

    return result.map((r) => ({
      productionReportId: r.productionReportId,
      workOrderId: r.workOrderId,
      operationId: r.operationId,
      machineId: r.machineId ?? undefined,
      operatorId: r.operatorId ?? undefined,
      reportType: r.reportType,
      goodQty: Number(r.goodQty),
      scrapQty: Number(r.scrapQty),
      reworkQty: Number(r.reworkQty),
      startAt: r.startAt.toISOString(),
      endAt: r.endAt.toISOString(),
      reportedAt: r.reportedAt.toISOString(),
    }));
  }
}

export const productionReportService = new ProductionReportService();
```


***

## 2) Route Handler 에서 사용

### `src/app/api/v1/execution/production-reports/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { productionReportService } from '@/services/execution/ProductionReportService';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      workOrderId,
      operationId,
      machineId,
      operatorId,
      goodQty,
      scrapQty = 0,
      reworkQty = 0,
      startAt,
      endAt,
      lotNo,
      serialNo,
      parentLotNo,
    } = body;

    // 필수 체크
    if (!workOrderId || !operationId || !goodQty || !startAt || !endAt) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const report = await productionReportService.createWithTransaction({
      workOrderId,
      operationId,
      machineId,
      operatorId,
      goodQty: Number(goodQty),
      scrapQty: Number(scrapQty),
      reworkQty: Number(reworkQty),
      startAt,
      endAt,
      lotNo,
      serialNo,
      parentLotNo,
    });

    return NextResponse.json(report, { status: 201 });
  } catch (err) {
    console.error(err);
    
    if (err instanceof Error && err.message.includes('not found')) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
```


***

## 3) 트랜잭션의 핵심 포인트

### 3-1. 원자성 보장

```ts
const result = await db.$transaction(async (tx) => {
  // 1. ProductionReport 생성
  // 2. WorkOrder 누적 업데이트
  // 3. Lot/Serial/Genealogy 연결
  // 4. OEE Fact 업데이트
  // 모두 동시 실행, 실패 시 전체 롤백
});
```


### 3-2. 상태 전이 로직

```ts
if (workOrder.status === 'CREATED' || workOrder.status === 'ASSIGNED') {
  if (goodQty > 0 || scrapQty > 0) {
    newStatus = 'STARTED';
  }
} else if (workOrder.status === 'STARTED' || workOrder.status === 'PAUSED') {
  if (totalProduced >= Number(workOrder.plannedQty)) {
    newStatus = 'FINISHED';
  } else {
    newStatus = 'STARTED';
  }
}
```


### 3-3. 낙관적 락 대안

```ts
const workOrder = await tx.workOrder.findUnique({
  where: { workOrderId },
  lock: { upgrade: true }, // Prisma 에서 pessimistic lock 지원 (PostgreSQL)
});
```


### 3-4. 타임아웃 설정

```ts
await db.$transaction(
  async (tx) => { /* ... */ },
  {
    timeout: 10000, // 10 초
    maxWait: 5000,  //Lock 대기 5 초
  }
);
```


***

## 4) WebSocket 이벤트 브로드캐스트

트랜잭션 성공 후에만 이벤트를 브로드캐스트합니다:

```ts
broadcastToTopic('production-report.created', {
  workOrderId,
  goodQty,
  scrapQty,
  reworkQty,
  updatedAt: new Date().toISOString(),
});
```

이로써 프론트엔드는 실시간으로 대시보드와 작업지시 화면을 갱신할 수 있습니다.

***

## 5)MES 에서 중요한 이유

1. **데이터 무결성**: 실적과 작업지시가 항상 일치해야 함.
2. **추적성**: LOT/Serial/Genealogy 가 실시간으로 연결되어야 함.
3. **KPI 정확성**: OEE, Throughput, Scrpa Rate 가 실시간 집계되어야 함.
4. **상태 일관성**: WorkOrder 상태가 실적과 동기화되어야 함.

Prisma 트랜잭션은 이 모든 것을 **원자성**으로 보장합니다.

***

원하시면 다음 단계로 **생산 실적 등록 시 Lot/Serial 생성 전체 흐름을 포함한 통합 테스트 코드**나 **React Query 사용 예시**까지 이어서 작성해드리겠습니다.

