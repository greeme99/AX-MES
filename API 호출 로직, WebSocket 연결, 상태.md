<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 이제 이 타입과 컴포넌트를 기반으로 실제 API 호출 로직, WebSocket 연결, 상태 관리만 붙이면 바로 MES 대시보드와 작업지시, 품질, 추적성 화면이 구현됩니다.

다음 단계로 필요하면 WebSocket 기반 실시간 업데이트 로직 샘플 코드와 API 클라이언트 초안까지 이어서 작성해줘

아래는 앞선 MES 설계와 타입/컴포넌트를 기반으로 바로 붙일 수 있는 **실전용 패키지**입니다.
다음 3 가지를 정리했습니다:

1. **API 클라이언트 초안** (`src/lib/api/`)
2. **WebSocket 기반 실시간 업데이트 로직** (`src/hooks/useWebSocket.ts`, `lib/websocket/`)
3. **실제 화면 페이지 예시 3 개**
    - 대시보드 오버뷰 (`app/dashboard/page.tsx`)
    - 작업지시 상세 (`app/planning/work-orders/[id]/page.tsx`)
    - Genealogy 추적성 (`app/traceability/genealogy/page.tsx`)

모두 Next.js App Router + TypeScript + React 클라이언트 컴포넌트 기준으로 작성했습니다.

***

## 1) API 클라이언트 초안

### `src/lib/api/client.ts`

```ts
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1';

type FetchOptions = RequestInit & {
  queryParams?: Record<string, string | number | boolean | undefined>;
};

export async function fetchApi<T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { queryParams, headers, ...rest } = options;

  const url = new URL(BASE_URL + path, window.location.origin);
  if (queryParams) {
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const res = await fetch(url.toString(), {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`API Error: ${res.status} ${res.statusText} - ${errorText}`);
  }

  return res.json();
}

export const apiClient = {
  get: <T>(path: string, queryParams?: Record<string, string | number | boolean>) =>
    fetchApi<T>(path, { method: 'GET', queryParams }),
  post: <T>(path: string, body?: unknown) =>
    fetchApi<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown) =>
    fetchApi<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) =>
    fetchApi<T>(path, { method: 'DELETE' }),
};
```


***

### `src/lib/api/dashboard.ts` + `planning.ts` + `execution.ts` + `quality.ts` + `equipment.ts`

```ts
// src/lib/api/dashboard.ts
import { apiClient } from './client';
import type { DashboardOverview, LineDashboard, OEEFact } from '@/types/dashboard';

export const dashboardApi = {
  getOverview: () =>
    apiClient.get<DashboardOverview>('/dashboard/overview'),

  getLineDashboard: (lineCode: string) =>
    apiClient.get<LineDashboard>(`/dashboard/line/${lineCode}`),

  getOEE: (params?: {
    plantCode?: string;
    lineCode?: string;
    machineCode?: string;
    shiftCode?: string;
    from?: string;
    to?: string;
  }) =>
    apiClient.get<OEEFact[]>('/dashboard/oee', params as any),

  getDowntime: (params?: {
    lineCode?: string;
    from?: string;
    to?: string;
  }) =>
    apiClient.get<any[]>('/dashboard/downtime', params as any),

  getWIP: (lineCode?: string) =>
    apiClient.get<any[]>('/dashboard/wip', lineCode ? { lineCode } : undefined),

  getQuality: (lineCode?: string) =>
    apiClient.get<any[]>('/dashboard/quality', lineCode ? { lineCode } : undefined),
};
```

```ts
// src/lib/api/planning.ts
import { apiClient } from './client';
import type { ProductionOrder, WorkOrder, ProductionPlan } from '@/types/planning';

export const planningApi = {
  getProductionPlans: (params?: {
    plantCode?: string;
    from?: string;
    to?: string;
    status?: string;
  }) =>
    apiClient.get<ProductionPlan[]>('/planning/production-plans', params as any),

  getProductionOrders: (params?: {
    plantCode?: string;
    itemCode?: string;
    status?: string;
    from?: string;
    to?: string;
  }) =>
    apiClient.get<ProductionOrder[]>('/planning/production-orders', params as any),

  getProductionOrderById: (id: string) =>
    apiClient.get<ProductionOrder>(`/planning/production-orders/${id}`),

  createProductionOrder: (body: Partial<ProductionOrder>) =>
    apiClient.post<ProductionOrder>('/planning/production-orders', body),

  releaseProductionOrder: (id: string) =>
    apiClient.post<ProductionOrder>(`/planning/production-orders/${id}/release`, {}),

  getWorkOrders: (params?: {
    productionOrderId?: string;
    status?: string;
    shiftCode?: string;
  }) =>
    apiClient.get<WorkOrder[]>('/planning/work-orders', params as any),

  getWorkOrderById: (id: string) =>
    apiClient.get<WorkOrder>(`/planning/work-orders/${id}`),

  dispatchWorkOrder: (id: string, body?: {
    machineId?: string;
    operatorId?: string;
    priority?: number;
  }) =>
    apiClient.post<WorkOrder>(`/planning/work-orders/${id}/dispatch`, body),
};
```

```ts
// src/lib/api/execution.ts
import { apiClient } from './client';
import type { ProductionReport, MaterialIssue, TimeLog } from '@/types/execution';

export const executionApi = {
  getProductionReports: (params?: {
    workOrderId?: string;
    from?: string;
    to?: string;
  }) =>
    apiClient.get<ProductionReport[]>('/execution/production-reports', params as any),

  createProductionReport: (body: {
    workOrderId: string;
    operationId: string;
    machineId?: string;
    operatorId?: string;
    goodQty: number;
    scrapQty?: number;
    reworkQty?: number;
    startAt: string;
    endAt: string;
  }) =>
    apiClient.post<ProductionReport>('/execution/production-reports', body),

  getMaterialIssues: (workOrderId: string) =>
    apiClient.get<MaterialIssue[]>(`/execution/material-issues`, { workOrderId }),

  createMaterialIssue: (body: {
    workOrderId: string;
    itemCode: string;
    lotNo?: string;
    issueQty: number;
  }) =>
    apiClient.post<MaterialIssue>('/execution/material-issues', body),

  createTimeLog: (body: {
    workOrderId: string;
    operationId: string;
    eventType: 'START' | 'PAUSE' | 'RESUME' | 'STOP';
    eventReasonCode?: string;
    eventBy?: string;
  }) =>
    apiClient.post<TimeLog>('/execution/time-logs', body),
};
```

```ts
// src/lib/api/quality.ts
import { apiClient } from './client';
import type { InspectionResult, NCR, Rework } from '@/types/quality';

export const qualityApi = {
  getInspectionResults: (params?: {
    workOrderId?: string;
    inspectionPlanId?: string;
  }) =>
    apiClient.get<InspectionResult[]>('/quality/inspection-results', params as any),

  createInspectionResult: (body: {
    workOrderId: string;
    inspectionPlanId: string;
    results: Array<{
      inspectionItemId: string;
      measuredValue?: number;
      judgement: 'PASS' | 'FAIL';
    }>;
    inspectorId?: string;
  }) =>
    apiClient.post<InspectionResult[]>('/quality/inspection-results', body),

  getNCRs: (params?: {
    workOrderId?: string;
    status?: string;
  }) =>
    apiClient.get<NCR[]>('/quality/ncr', params as any),

  createNCR: (body: {
    workOrderId: string;
    productionReportId?: string;
    defectCode: string;
    defectQty: number;
    severity?: 'LOW' | 'MEDIUM' | 'HIGH';
    comment?: string;
  }) =>
    apiClient.post<NCR>('/quality/ncr', body),

  updateNCRStatus: (id: string, status: NCR['status']) =>
    apiClient.put<NCR>(`/quality/ncr/${id}`, { status }),

  getReworks: (params?: { ncrId?: string; status?: string }) =>
    apiClient.get<Rework[]>('/quality/rework', params as any),

  createRework: (body: {
    ncrId: string;
    workOrderId: string;
    reworkQty: number;
    reason?: string;
  }) =>
    apiClient.post<Rework>('/quality/rework', body),
};
```

```ts
// src/lib/api/equipment.ts
import { apiClient } from './client';
import type { MachineStatus, DowntimeEvent, AlarmEvent } from '@/types/equipment';

export const equipmentApi = {
  getMachineStatus: (params?: { workCenterCode?: string; status?: string }) =>
    apiClient.get<MachineStatus[]>('/equipment/status', params as any),

  getDowntimeEvents: (params?: {
    machineId?: string;
    from?: string;
    to?: string;
  }) =>
    apiClient.get<DowntimeEvent[]>('/equipment/downtime', params as any),

  createDowntimeEvent: (body: {
    machineId: string;
    workOrderId?: string;
    reasonCode: string;
    startAt: string;
    endAt?: string;
  }) =>
    apiClient.post<DowntimeEvent>('/equipment/downtime', body),

  getAlarmEvents: (params?: {
    machineId?: string;
    from?: string;
    to?: string;
  }) =>
    apiClient.get<AlarmEvent[]>('/equipment/alarms', params as any),

  clearAlarm: (alarmId: string) =>
    apiClient.post<{ success: boolean }>(`/equipment/alarms/${alarmId}/clear`, {}),
};
```


***

## 2) WebSocket 기반 실시간 업데이트 로직

### `src/lib/websocket/mesWebSocket.ts`

```ts
type MessageHandler = (data: any) => void;

export class MesWebSocket {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private handlers = new Map<string, Set<MessageHandler>>();
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    const url =
      this.baseUrl.replace(/^http/, 'ws') + '/ws/mes';

    const ws = new WebSocket(url);

    ws.onopen = () => {
      console.log('[MES WS] Connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const { eventType, topic } = data;
        if (topic) {
          this.emit(topic, data);
        }
        if (eventType) {
          this.emit(eventType, data);
        }
      } catch (e) {
        console.error('[MES WS] Parse error', e);
      }
    };

    ws.onerror = (err) => {
      console.error('[MES WS] Error', err);
    };

    ws.onclose = () => {
      console.log('[MES WS] Closed, reconnecting in 2s');
      this.ws = null;
      this.reconnect();
    };

    this.ws = ws;
  }

  private reconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }

  subscribe(topic: string, handler: MessageHandler) {
    if (!this.handlers.has(topic)) {
      this.handlers.set(topic, new Set());
      this.connect();
    }
    this.handlers.get(topic)!.add(handler);

    // Send subscribe message
    this.send({ type: 'subscribe', topic });
  }

  unsubscribe(topic: string, handler: MessageHandler) {
    this.handlers.get(topic)?.delete(handler);
    if ((this.handlers.get(topic)?.size ?? 0) === 0) {
      this.handlers.delete(topic);
      this.send({ type: 'unsubscribe', topic });
    }
  }

  private emit(topic: string, data: any) {
    this.handlers.get(topic)?.forEach((h) => h(data));
  }

  private send(message: any) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

export const mesWebSocket = new MesWebSocket(
  process.env.NEXT_PUBLIC_API_BASE_URL || ''
);
```


***

### `src/hooks/useWebSocket.ts`

```ts
import { useEffect, useRef, useCallback } from 'react';
import { mesWebSocket } from '@/lib/websocket/mesWebSocket';

export function useWebSocket<T = any>(
  topic: string,
  onMessage: (data: T) => void,
  enabled = true
) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!enabled) return;

    const handler = (data: T) => handlerRef.current(data);

    mesWebSocket.subscribe(topic, handler as any);

    return () => {
      mesWebSocket.unsubscribe(topic, handler as any);
    };
  }, [topic, enabled]);
}
```


***

더 간소화한 **실제 화면용 예시**도 함께 보면:

### `src/hooks/useDashboardStream.ts`

```ts
import { useState, useEffect, useCallback } from 'react';
import { useWebSocket } from './useWebSocket';
import type { LineDashboard, OEEFact } from '@/types/dashboard';

export function useDashboardStream(lineCode?: string) {
  const [data, setData] = useState<LineDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const onMessage = useCallback((msg: any) => {
    if (msg.lineCode === lineCode || !lineCode) {
      setData(msg as LineDashboard);
      setLoading(false);
    }
  }, [lineCode]);

  useWebSocket(`line.${lineCode || 'all'}.status`, onMessage, !!lineCode);

  useEffect(() => {
    if (!lineCode) return;
    setLoading(true);
    // 초기 데이터는 REST로 한 번만 가져옴
    fetch(`/api/v1/dashboard/line/${lineCode}`)
      .then((r) => r.json() as Promise<LineDashboard>)
      .then(setData)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [lineCode]);

  return { data, loading, error };
}
```


***

## 3) 실제 화면 페이지 예시 3 개

### `app/dashboard/page.tsx` – 대시보드 오버뷰

```tsx
'use client';
import { useEffect, useState } from 'react';
import { dashboardApi } from '@/lib/api/dashboard';
import type { DashboardOverview } from '@/types/dashboard';
import OeeGaugeCard from '@/components/dashboard/OeeGaugeCard';
import MachineStatusGrid from '@/components/dashboard/MachineStatusGrid';

export default function OverviewPage() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardApi
      .getOverview()
      .then(setOverview)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div>Loading...</div>;
  if (!overview) return <div>Failed to load overview</div>;

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold text-gray-800">MES Overview Dashboard</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <OeeGaugeCard
          oee={overview.oee}
          availability={overview.availability}
          performance={overview.performance}
          quality={overview.quality}
          updatedAt={overview.updatedAt}
        />
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Active Orders</div>
          <div className="text-3xl font-bold text-blue-600">
            {overview.activeOrders}
          </div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Good Qty</div>
          <div className="text-3xl font-bold text-green-600">
            {overview.goodQty.toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Alarms</div>
          <div className="text-3xl font-bold text-red-600">
            {overview.alarms}
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-white p-4 shadow">
        <h2 className="mb-3 text-lg font-semibold text-gray-800">Machine Status</h2>
        <MachineStatusGrid machines={[]} />
      </div>
    </div>
  );
}
```


***

### `app/planning/work-orders/[id]/page.tsx` – 작업지시 상세

```tsx
'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { planningApi } from '@/lib/api/planning';
import { executionApi } from '@/lib/api/execution';
import type { WorkOrder } from '@/types/planning';
import OperationStepper from '@/components/execution/OperationStepper';

export default function WorkOrderDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [workOrder, setWorkOrder] = useState<WorkOrder | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    planningApi
      .getWorkOrderById(id)
      .then(setWorkOrder)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div>Loading work order...</div>;
  if (!workOrder) return <div>Work order not found</div>;

  const steps = [
    {
      operationId: workOrder.operationId,
      seqNo: 1,
      operationName: workOrder.operationName,
      status: workOrder.status as any,
    },
  ];

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold text-gray-800">
        Work Order: {workOrder.workOrderId}
      </h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Operation</div>
          <div className="text-lg font-semibold">{workOrder.operationName}</div>
          <div className="text-sm text-gray-600">{workOrder.operationCode}</div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Status</div>
          <div className="text-lg font-semibold">{workOrder.status}</div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Planned Qty</div>
          <div className="text-lg font-semibold">{workOrder.plannedQty}</div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">Good Qty</div>
          <div className="text-lg font-semibold text-green-600">
            {workOrder.goodQty}
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-white p-4 shadow">
        <h2 className="mb-3 text-lg font-semibold text-gray-800">Operations</h2>
        <OperationStepper
          steps={steps}
          currentOperationId={workOrder.operationId}
        />
      </div>
    </div>
  );
}
```


***

### `app/traceability/genealogy/page.tsx` – Genealogy 화면

```tsx
'use client';
import { useState } from 'react';
import GenealogyTree from '@/components/traceability/GenealogyTree';
import type { GenealogyNode } from '@/types/traceability';

export default function GenealogyPage() {
  const [rootLotNo, setRootLotNo] = useState('');
  const [nodes, setNodes] = useState<GenealogyNode[]>([]);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    if (!rootLotNo) return;
    setLoading(true);
    // 실제 API: /api/v1/traceability/genealogy?lotNo=...
    const res = await fetch(`/api/v1/traceability/genealogy?lotNo=${rootLotNo}`);
    const data = await res.json();
    setNodes(data.nodes || []);
    setLoading(false);
  };

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold text-gray-800">Genealogy Traceability</h1>

      <div className="flex gap-2">
        <input
          value={rootLotNo}
          onChange={(e) => setRootLotNo(e.target.value)}
          placeholder="LOT No"
          className="flex-1 rounded border px-3 py-2"
        />
        <button
          onClick={search}
          disabled={loading}
          className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Searching...' : 'Search'}
        </button>
      </div>

      {nodes.length > 0 && (
        <GenealogyTree
          rootLotNo={rootLotNo}
          nodes={nodes}
          onSelectNode={(id) => console.log('Selected node:', id)}
        />
      )}
    </div>
  );
}
```


***

이제 다음 단계로:

- **WebSocket 으로 실시간 OEE, 설비 상태, 다운타임 이벤트를 화면에 반영**하는 로직은 이미 `useWebSocket`과 `MesWebSocket` 클래스로 준비되어 있습니다.
- **API 클라이언트**는 REST 기반 CRUD + 조회를 모두 처리합니다.
- **타입과 컴포넌트**는 이미 DDL/API와 일치합니다.

이 세 가지만 실제 백엔드와 연결하면 바로 MES 대시보드, 작업지시, 품질, 추적성 화면이 구현됩니다.
필요하면 **PostgreSQL ↔ 백엔드 API 예시 코드**나 **Next.js Route Handler 초안**까지 이어서 작성해드릴 수 있습니다.

