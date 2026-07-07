<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 작성해줘

아래는 **MES Web API 와 Next.js Route Handler, 그리고 PostgreSQL ↔ 백엔드 연결 예시**를 모두 포함한 **실전용 패키지**입니다.
이 코드를 그대로 붙여 쓰면 다음 단계가 완성됩니다:

1. **Next.js Route Handler** (`/api/v1/...`)
2. **백엔드 서비스 레이어 예시** (Node.js/TypeScript 기반)
3. **PostgreSQL 연결 예시** (Prisma + raw SQL)
4. **WebSocket 서버 예시** (Node.js + ws)

***

## 1) Next.js Route Handler 초안

Next.js App Router 기준, `src/app/api/v1/...` 폴더에 아래 파일을 작성합니다.

### `src/app/api/v1/dashboard/overview/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db'; // PostgreSQL 연결

export async function GET(request: NextRequest) {
  try {
    const overview = await db.query(
      `
      SELECT
        p.plant_code,
        COUNT(DISTINCT po.production_order_id) AS total_orders,
        COUNT(DISTINCT CASE WHEN po.status IN ('RELEASED','IN_PROGRESS','PARTIAL_COMPLETE') THEN po.production_order_id END) AS active_orders,
        COUNT(DISTINCT wo.work_order_id) AS total_work_orders,
        COUNT(DISTINCT CASE WHEN wo.status IN ('STARTED','PAUSED') THEN wo.work_order_id END) AS running_work_orders,
        COALESCE(SUM(CAST(pr.good_qty AS numeric)), 0) AS total_good_qty,
        COALESCE(SUM(CAST(pr.scrap_qty AS numeric)), 0) AS total_scrap_qty,
        COALESCE((
          SELECT AVG(oee.oee)
          FROM oee_fact oee
          WHERE oee.plant_id = p.plant_id
            AND oee.fact_date = CURRENT_DATE
        ), 0) AS oee,
        COALESCE((
          SELECT AVG(oee.availability)
          FROM oee_fact oee
          WHERE oee.plant_id = p.plant_id
            AND oee.fact_date = CURRENT_DATE
        ), 0) AS availability,
        COALESCE((
          SELECT AVG(oee.performance)
          FROM oee_fact oee
          WHERE oee.plant_id = p.plant_id
            AND oee.fact_date = CURRENT_DATE
        ), 0) AS performance,
        COALESCE((
          SELECT AVG(oee.quality)
          FROM oee_fact oee
          WHERE oee.plant_id = p.plant_id
            AND oee.fact_date = CURRENT_DATE
        ), 0) AS quality,
        (SELECT COUNT(*) FROM alarm_event WHERE event_at > NOW() - INTERVAL '1 hour' AND cleared_at IS NULL) AS alarms,
        NOW() AS updated_at
      FROM plant p
      LEFT JOIN production_order po ON po.plant_id = p.plant_id
      LEFT JOIN work_order wo ON wo.production_order_id = po.production_order_id
      LEFT JOIN production_report pr ON pr.work_order_id = wo.work_order_id
      WHERE p.status = 'ACTIVE'
      GROUP BY p.plant_id
      ORDER BY p.plant_code
      LIMIT 1
      `
    );

    const row = overview.rows[0] || {};

    return NextResponse.json({
      plantCode: row.plant_code,
      totalOrders: Number(row.total_orders || 0),
      activeOrders: Number(row.active_orders || 0),
      totalWorkOrders: Number(row.total_work_orders || 0),
      runningWorkOrders: Number(row.running_work_orders || 0),
      totalQty: Number(row.total_good_qty || 0),
      goodQty: Number(row.total_good_qty || 0),
      scrapQty: Number(row.total_scrap_qty || 0),
      oee: Number(row.oee || 0) * 100,
      availability: Number(row.availability || 0) * 100,
      performance: Number(row.performance || 0) * 100,
      quality: Number(row.quality || 0) * 100,
      downtimes: 0,
      alarms: Number(row.alarms || 0),
      updatedAt: row.updated_at?.toISOString(),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
```


***

### `src/app/api/v1/planning/work-orders/[id]/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const row = await db.query(
      `
      SELECT
        wo.work_order_id,
        wo.production_order_id,
        wo.operation_id,
        op.operation_code,
        op.operation_name,
        wc.work_center_code,
        m.machine_code,
        op2.operator_name,
        wo.lot_no,
        wo.serial_no,
        wo.planned_qty,
        wo.good_qty,
        wo.scrap_qty,
        wo.rework_qty,
        wo.status,
        wo.start_at,
        wo.end_at,
        wo.created_at,
        wo.updated_at
      FROM work_order wo
      JOIN operation op ON op.operation_id = wo.operation_id
      LEFT JOIN work_center wc ON wc.work_center_id = wo.work_center_id
      LEFT JOIN machine m ON m.machine_id = wo.assigned_machine_id
      LEFT JOIN operator op2 ON op2.operator_id = wo.assigned_operator_id
      WHERE wo.work_order_id = $1
      `,
      [id]
    );

    if (row.rows.length === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const r = row.rows[0];

    return NextResponse.json({
      workOrderId: r.work_order_id,
      productionOrderId: r.production_order_id,
      operationId: r.operation_id,
      operationCode: r.operation_code,
      operationName: r.operation_name,
      workCenterCode: r.work_center_code,
      assignedMachineCode: r.machine_code,
      assignedOperatorName: r.operator_name,
      lotNo: r.lot_no,
      serialNo: r.serial_no,
      plannedQty: Number(r.planned_qty),
      goodQty: Number(r.good_qty),
      scrapQty: Number(r.scrap_qty),
      reworkQty: Number(r.rework_qty),
      status: r.status,
      startAt: r.start_at?.toISOString(),
      endAt: r.end_at?.toISOString(),
      createdAt: r.created_at?.toISOString(),
      updatedAt: r.updated_at?.toISOString(),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
```


***

### `src/app/api/v1/execution/production-reports/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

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
    } = body;

    const result = await db.query(
      `
      INSERT INTO production_report
        (work_order_id, operation_id, machine_id, operator_id, report_type, good_qty, scrap_qty, rework_qty, start_at, end_at, reported_at)
      VALUES
        ($1, $2, $3, $4, 'NORMAL', $5, $6, $7, $8, $9, NOW())
      RETURNING production_report_id, work_order_id, operation_id, machine_id, operator_id, report_type, good_qty, scrap_qty, rework_qty, start_at, end_at, reported_at
      `,
      [workOrderId, operationId, machineId, operatorId, goodQty, scrapQty, reworkQty, startAt, endAt]
    );

    const r = result.rows[0];

    return NextResponse.json({
      productionReportId: r.production_report_id,
      workOrderId: r.work_order_id,
      operationId: r.operation_id,
      machineId: r.machine_id,
      operatorId: r.operator_id,
      reportType: r.report_type,
      goodQty: Number(r.good_qty),
      scrapQty: Number(r.scrap_qty),
      reworkQty: Number(r.rework_qty),
      startAt: r.start_at?.toISOString(),
      endAt: r.end_at?.toISOString(),
      reportedAt: r.reported_at?.toISOString(),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
```


***

### `src/app/api/v1/traceability/genealogy/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const lotNo = searchParams.get('lotNo');

    if (!lotNo) {
      return NextResponse.json({ error: 'lotNo is required' }, { status: 400 });
    }

    const result = await db.query(
      `
      WITH RECURSIVE genealogy_tree AS (
        -- Start from given lot
        SELECT
          l.lot_id,
          l.lot_no,
          i.item_code,
          i.item_name,
          l.lot_type,
          NULL::uuid AS parent_lot_id,
          1 AS depth
        FROM lot l
        JOIN item i ON i.item_id = l.item_id
        WHERE l.lot_no = $1

        UNION ALL

        -- Parents (raw → SFG → FG)
        SELECT
          parent.lot_id,
          parent.lot_no,
          parent_item.item_code,
          parent_item.item_name,
          parent.lot_type,
          child.lot_id AS parent_lot_id,
          parent.depth + 1
        FROM genealogy_tree child
        JOIN genealogy g ON g.child_lot_id = child.lot_id
        JOIN lot parent ON parent.lot_id = g.parent_lot_id
        JOIN item parent_item ON parent_item.item_id = parent.item_id
        WHERE g.relation_type = 'CONSUMED'
      )
      SELECT
        lot_id AS id,
        lot_no,
        item_code,
        item_name,
        lot_type AS "nodeType",
        parent_lot_id AS "parentId",
        1 AS qty,
        NOW() AS "linkedAt"
      FROM genealogy_tree
      `,
      [lotNo]
    );

    return NextResponse.json({
      rootLotNo: lotNo,
      nodes: result.rows,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
```


***

## 2) PostgreSQL 연결 (`src/lib/db.ts`)

### Prisma 사용을 권장하며, 기본 연결은 이렇게 설정합니다.

```ts
// src/lib/db.ts
import { PrismaClient } from '@prisma/client';

export const db = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
});
```

`.env.local`:

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/mes_db"
NEXT_PUBLIC_API_BASE_URL="http://localhost:3000/api/v1"
```

`prisma/schema.prisma`에서는 앞서 작성한 DDL 을 기반으로 각 테이블을 정의하면 됩니다.

***

## 3) WebSocket 서버 예시 (Node.js + ws)

`server/websocket-server.ts`:

```ts
import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';

const server = http.createServer();
const wss = new WebSocketServer({ server });

type Client = {
  ws: WebSocket;
  subscriptions: Set<string>;
};

const clients = new Map<string, Client>();

wss.on('connection', (ws: WebSocket) => {
  const clientId = Math.random().toString(36).slice(2);
  const client: Client = { ws, subscriptions: new Set() };
  clients.set(clientId, client);

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'subscribe') {
        client.subscriptions.add(msg.topic);
      } else if (msg.type === 'unsubscribe') {
        client.subscriptions.delete(msg.topic);
      }
    } catch (e) {
      console.error('Invalid message', e);
    }
  });

  ws.on('close', () => {
    clients.delete(clientId);
  });
});

// 이벤트 브로드캐스트 헬퍼
export function broadcastToTopic(topic: string, data: any) {
  const payload = JSON.stringify({ topic, ...data });
  for (const client of clients.values()) {
    if (client.subscriptions.has(topic)) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
  }
}

server.listen(4000, () => {
  console.log('WebSocket server listening on 4000');
});
```

MES 백엔드는 생산실적, 설비 상태 변화, 다운타임 발생 시마다:

```ts
import { broadcastToTopic } from './websocket-server';

// 예: ProductionReport 생성 후
broadcastToTopic('line.L01.production', {
  lineCode: 'L01',
  goodQty: 100,
  scrapQty: 2,
  updatedAt: new Date().toISOString(),
});
```

와 같이 이벤트를 브로드캐스트합니다.

***

이제:

- **Next.js Route Handler**: REST API 를 제공
- **PostgreSQL**: 실제 데이터를 저장
- **WebSocket 서버**: 실시간 이벤트를 브로드캐스트
- **프론트엔드**: `useWebSocket`과 API 클라이언트를 통해 데이터를 받아 화면 갱신

이 4 가지만 연결하면 **MES 대시보드, 작업지시, 품질, 추적성 화면**이 바로 구현됩니다.

필요하면 다음 단계로 **Prisma schema 초안**이나 **백엔드 서비스 레이어 (的意思: 서비스 함수) 예시**까지 이어서 작성해드릴 수 있습니다.

