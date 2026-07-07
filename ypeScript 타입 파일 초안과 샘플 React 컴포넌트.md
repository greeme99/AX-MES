<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 이 구조를 기준으로 한 실제 TypeScript 타입 파일 초안과 샘플 React 컴포넌트 코드까지 이어서 작성해

아래는 앞선 MES 설계서를 바탕으로 만든 **TypeScript 타입 파일 초안**과 **실제 쓸 수 있는 React/Next.js 컴포넌트 샘플 코드**입니다.
이 타입과 컴포넌트는 바로 Next.js + TypeScript + React 라이프사이클에 맞게 설계했으며, DDL 과 ERD, API 명세와도 일치합니다.

***

## 1) TypeScript 타입 파일 초안 (`src/types/`)

### `src/types/planning.ts`

```ts
export type ProductionOrder = {
  productionOrderId: string;
  productionPlanId?: string;
  orderNo: string;
  plantId: string;
  plantCode: string;
  itemCode: string;
  itemName: string;
  orderQty: number;
  releasedQty: number;
  status: 'DRAFT' | 'PLANNED' | 'RELEASED' | 'IN_PROGRESS' | 'PARTIAL_COMPLETE' | 'COMPLETED' | 'CLOSED';
  dueDate?: string;
  priority: number;
  createdAt: string;
  releasedAt?: string;
  closedAt?: string;
};

export type WorkOrder = {
  workOrderId: string;
  productionOrderId: string;
  operationId: string;
  operationCode: string;
  operationName: string;
  workCenterId?: string;
  workCenterCode?: string;
  assignedMachineId?: string;
  assignedMachineCode?: string;
  assignedOperatorId?: string;
  assignedOperatorName?: string;
  lotNo?: string;
  serialNo?: string;
  plannedQty: number;
  goodQty: number;
  scrapQty: number;
  reworkQty: number;
  status: 'CREATED' | 'ASSIGNED' | 'READY' | 'STARTED' | 'PAUSED' | 'FINISHED' | 'CLOSING' | 'CLOSED';
  startAt?: string;
  endAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type ProductionPlan = {
  productionPlanId: string;
  planDate: string;
  plantId: string;
  plantCode: string;
  itemCode: string;
  itemName: string;
  plannedQty: number;
  dueDate?: string;
  priority: number;
  status: 'DRAFT' | 'PLANNED' | 'EXECUTING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  updatedAt: string;
};
```


### `src/types/execution.ts`

```ts
export type ProductionReport = {
  productionReportId: string;
  workOrderId: string;
  operationId: string;
  machineId?: string;
  operatorId?: string;
  reportType: 'NORMAL' | 'SHIFT' | 'DAILY' | 'REWORK';
  goodQty: number;
  scrapQty: number;
  reworkQty: number;
  startAt: string;
  endAt: string;
  reportedAt: string;
};

export type MaterialIssue = {
  materialIssueId: string;
  workOrderId: string;
  itemCode: string;
  itemName: string;
  lotNo?: string;
  issueQty: number;
  issuedAt: string;
  issuedBy?: string;
};

export type TimeLog = {
  timeLogId: string;
  workOrderId: string;
  operationId: string;
  eventType: 'START' | 'PAUSE' | 'RESUME' | 'STOP';
  eventReasonCode?: string;
  eventAt: string;
  eventBy?: string;
};
```


### `src/types/quality.ts`

```ts
export type InspectionResult = {
  inspectionResultId: string;
  workOrderId: string;
  inspectionPlanId: string;
  inspectionItemId: string;
  itemName: string;
  measuredValue?: number;
  specMin?: number;
  specMax?: number;
  uom?: string;
  judgement: 'PASS' | 'FAIL' | 'PENDING';
  inspectorId?: string;
  inspectedAt: string;
};

export type NCR = {
  ncrId: string;
  workOrderId: string;
  productionReportId?: string;
  defectCode: string;
  defectName: string;
  defectQty: number;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  openedAt: string;
  closedAt?: string;
};

export type Rework = {
  reworkId: string;
  ncrId: string;
  workOrderId: string;
  reworkQty: number;
  reason?: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
};
```


### `src/types/equipment.ts`

```ts
export type MachineStatus = {
  machineStatusId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  status: 'RUNNING' | 'IDLE' | 'STOPPED' | 'MAINTENANCE' | 'ERROR';
  reasonCode?: string;
  startAt: string;
  endAt?: string;
};

export type DowntimeEvent = {
  downtimeEventId: string;
  machineId: string;
  machineCode: string;
  workOrderId?: string;
  reasonCode: string;
  reasonName: string;
  startAt: string;
  endAt?: string;
  durationSec?: number;
  acknowledgedBy?: string;
  closedBy?: string;
};

export type AlarmEvent = {
  alarmEventId: string;
  machineId: string;
  machineCode: string;
  alarmCode: string;
  alarmName: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  message: string;
  eventAt: string;
  clearedAt?: string;
};
```


### `src/types/traceability.ts`

```ts
export type Lot = {
  lotId: string;
  lotNo: string;
  itemCode: string;
  itemName: string;
  lotType: 'RAW' | 'SFG' | 'FG';
  status: 'ACTIVE' | 'HOLD' | 'RELEASED' | 'EXPIRED';
  createdAt: string;
};

export type Serial = {
  serialId: string;
  serialNo: string;
  itemCode: string;
  itemName: string;
  lotId?: string;
  lotNo?: string;
  status: 'ACTIVE' | 'HOLD' | 'SHIPPED';
  createdAt: string;
};

export type GenealogyNode = {
  id: string;
  lotNo: string;
  serialNo?: string;
  itemCode: string;
  itemName: string;
  nodeType: 'RAW' | 'SFG' | 'FG';
  parentId?: string;
  qty: number;
  linkedAt: string;
};
```


### `src/types/dashboard.ts`

```ts
export type DashboardOverview = {
  plantCode: string;
  totalOrders: number;
  activeOrders: number;
  totalWorkOrders: number;
  runningWorkOrders: number;
  totalQty: number;
  goodQty: number;
  scrapQty: number;
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  downtimes: number;
  alarms: number;
  updatedAt: string;
};

export type LineDashboard = {
  lineCode: string;
  lineName: string;
  totalQty: number;
  goodQty: number;
  scrapQty: number;
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  activeOrders: number;
  machines: MachineStatusSummary[];
  updatedAt: string;
};

export type MachineStatusSummary = {
  machineId: string;
  machineCode: string;
  machineName: string;
  status: 'RUNNING' | 'IDLE' | 'STOPPED' | 'MAINTENANCE' | 'ERROR';
  reasonCode?: string;
  uptimeMin?: number;
};

export type OEEFact = {
  plantCode: string;
  lineCode?: string;
  machineCode?: string;
  shiftCode?: string;
  factDate: string;
  plannedTimeSec: number;
  runTimeSec: number;
  stopTimeSec: number;
  totalQty: number;
  goodQty: number;
  scrapQty: number;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
};
```


### `src/types/master.ts`

```ts
export type Item = {
  itemId: string;
  itemCode: string;
  itemName: string;
  itemType: 'RAW' | 'SFG' | 'FG';
  uom: string;
  version: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type BOM = {
  bomId: string;
  parentItemCode: string;
  parentItemName: string;
  componentItemCode: string;
  componentItemName: string;
  qtyPer: number;
  scrapRate: number;
  effectiveFrom: string;
  effectiveTo?: string;
  version: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type Routing = {
  routingId: string;
  itemCode: string;
  itemName: string;
  routingCode: string;
  version: string;
  effectiveFrom: string;
  effectiveTo?: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type Operation = {
  operationId: string;
  routingId: string;
  seqNo: number;
  operationCode: string;
  operationName: string;
  workCenterCode?: string;
  standardCycleTimeSec?: number;
  setupTimeSec?: number;
  qcRequired: boolean;
  status: 'ACTIVE' | 'INACTIVE';
};

export type WorkCenter = {
  workCenterId: string;
  workCenterCode: string;
  workCenterName: string;
  lineCode?: string;
  plantCode: string;
  capacityPerHour?: number;
  status: 'ACTIVE' | 'INACTIVE';
};

export type Machine = {
  machineId: string;
  workCenterId: string;
  machineCode: string;
  machineName: string;
  machineType?: string;
  vendor?: string;
  model?: string;
  status: 'IDLE' | 'RUNNING' | 'STOPPED' | 'MAINTENANCE' | 'ERROR';
};

export type Operator = {
  operatorId: string;
  plantCode: string;
  operatorCode: string;
  operatorName: string;
  shiftCode?: string;
  status: 'ACTIVE' | 'INACTIVE';
};

export type Skill = {
  skillId: string;
  skillCode: string;
  skillName: string;
  status: 'ACTIVE' | 'INACTIVE';
};
```


***

## 2) React/Next.js 컴포넌트 샘플 코드

### `src/components/dashboard/OeeGaugeCard.tsx`

```tsx
'use client';
import { OeeGaugeCardProps } from '@/types/dashboard';

type Props = {
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  target?: number;
  lineCode?: string;
  machineName?: string;
  updatedAt: string;
};

export default function OeeGaugeCard({
  oee,
  availability,
  performance,
  quality,
  target = 85,
  lineCode,
  machineName,
  updatedAt,
}: Props) {
  const statusClass =
    oee >= 85 ? 'bg-green-500' : oee >= 60 ? 'bg-yellow-500' : 'bg-red-500';

  return (
    <div className="rounded-lg bg-white p-4 shadow">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">OEE</h3>
        <span className="text-xs text-gray-500">{updatedAt}</span>
      </div>

      <div className="flex items-end gap-2">
        <span className={`text-4xl font-bold ${statusClass.replace('bg-', 'text-')}`}>
          {oee.toFixed(1)}%
        </span>
        {target && (
          <span className="mb-2 text-sm text-gray-500">
            (target: {target}%)
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="text-center">
          <div className="text-xs text-gray-500">Availability</div>
          <div className="text-lg font-semibold text-blue-600">
            {availability.toFixed(1)}%
          </div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-500">Performance</div>
          <div className="text-lg font-semibold text-yellow-600">
            {performance.toFixed(1)}%
          </div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-500">Quality</div>
          <div className="text-lg font-semibold text-red-600">
            {quality.toFixed(1)}%
          </div>
        </div>
      </div>

      {(lineCode || machineName) && (
        <div className="mt-3 border-t pt-2 text-xs text-gray-500">
          {lineCode && <span className="mr-2">{lineCode}</span>}
          {machineName && <span>{machineName}</span>}
        </div>
      )}
    </div>
  );
}
```


### `src/components/dashboard/MachineStatusGrid.tsx`

```tsx
'use client';
import { MachineStatusSummary } from '@/types/dashboard';

type Props = {
  machines: MachineStatusSummary[];
  onSelectMachine?: (machineId: string) => void;
};

export default function MachineStatusGrid({
  machines,
  onSelectMachine,
}: Props) {
  const statusColor: Record<string, string> = {
    RUNNING: 'bg-green-500',
    IDLE: 'bg-gray-500',
    STOPPED: 'bg-red-500',
    MAINTENANCE: 'bg-yellow-500',
    ERROR: 'bg-red-600',
  };

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {machines.map((m) => {
        const color = statusColor[m.status] || 'bg-gray-400';
        return (
          <div
            key={m.machineId}
            onClick={() => onSelectMachine?.(m.machineId)}
            className={`cursor-pointer rounded-md border p-3 shadow-sm hover:shadow-md ${
              onSelectMachine ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <div className="flex items-center gap-2">
              <div className={`h-2 w-2 rounded-full ${color}`} />
              <div className="text-sm font-semibold text-gray-800">
                {m.machineCode}
              </div>
            </div>
            <div className="mt-1 text-xs text-gray-500">
              {m.machineName}
            </div>
            <div className="mt-2 text-xs text-gray-600">
              {m.status}
            </div>
            {m.uptimeMin !== undefined && (
              <div className="text-xs text-gray-500">
                Uptime: {m.uptimeMin} min
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
```


### `src/components/execution/OperationStepper.tsx`

```tsx
'use client';
import { useState } from 'react';

type Step = {
  operationId: string;
  seqNo: number;
  operationName: string;
  status: 'PENDING' | 'READY' | 'RUNNING' | 'PAUSED' | 'DONE';
};

type Props = {
  steps: Step[];
  currentOperationId?: string;
  onSelectStep?: (operationId: string) => void;
};

export default function OperationStepper({
  steps,
  currentOperationId,
  onSelectStep,
}: Props) {
  const [selectedStepId, setSelectedStepId] = useState<string | undefined>(
    currentOperationId
  );

  const statusColor: Record<string, string> = {
    PENDING: 'bg-gray-200 text-gray-600',
    READY: 'bg-blue-100 text-blue-700',
    RUNNING: 'bg-green-100 text-green-700',
    PAUSED: 'bg-yellow-100 text-yellow-700',
    DONE: 'bg-green-50 text-green-700',
  };

  return (
    <div className="space-y-2">
      {steps.map((step) => {
        const isActive = step.operationId === selectedStepId;
        const colorClass = statusColor[step.status];
        return (
          <div
            key={step.operationId}
            onClick={() => {
              setSelectedStepId(step.operationId);
              onSelectStep?.(step.operationId);
            }}
            className={`flex cursor-pointer items-center justify-between rounded-md border px-3 py-2 ${
              isActive ? 'border-blue-500' : 'border-gray-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <div className="text-sm font-semibold text-gray-700">
                {String(step.seqNo).padStart(2, '0')}
              </div>
              <div className="text-sm text-gray-800">{step.operationName}</div>
            </div>
            <div className={`rounded-full px-2 py-1 text-xs font-semibold ${colorClass}`}>
              {step.status}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```


### `src/components/quality/InspectionForm.tsx`

```tsx
'use client';
import { useState } from 'react';

type InspectionItem = {
  inspectionItemId: string;
  itemName: string;
  specMin?: number;
  specMax?: number;
  uom?: string;
};

type Props = {
  workOrderId: string;
  inspectionPlanId: string;
  items: InspectionItem[];
  onSubmit: (results: Array<{
    inspectionItemId: string;
    measuredValue?: number;
    judgement: 'PASS' | 'FAIL';
  }>) => void;
};

export default function InspectionForm({
  workOrderId,
  inspectionPlanId,
  items,
  onSubmit,
}: Props) {
  const [values, setValues] = useState<Record<string, number | ''>>({});

  const handleSubmit = () => {
    const results = items.map((item) => {
      const v = values[item.inspectionItemId] ?? null;
      const measuredValue = v === '' || v === null ? undefined : (v as number);
      const judgement =
        measuredValue !== undefined &&
        item.specMin !== undefined &&
        item.specMax !== undefined &&
        measuredValue >= item.specMin &&
        measuredValue <= item.specMax
          ? 'PASS'
          : measuredValue !== undefined
          ? 'FAIL'
          : 'PASS';

      return {
        inspectionItemId: item.inspectionItemId,
        measuredValue,
        judgement: judgement as 'PASS' | 'FAIL',
      };
    });
    onSubmit(results);
  };

  return (
    <div className="space-y-4 rounded-lg border p-4 shadow-sm">
      <h3 className="text-lg font-semibold text-gray-800">Inspection</h3>
      <div className="space-y-3">
        {items.map((item) => {
          const v = values[item.inspectionItemId] ?? '';
          const isFail =
            v !== '' &&
            item.specMin !== undefined &&
            item.specMax !== undefined &&
            (v < item.specMin || v > item.specMax);
          return (
            <div key={item.inspectionItemId} className="grid grid-cols-3 items-center gap-2">
              <div className="text-sm text-gray-700">{item.itemName}</div>
              <input
                type="number"
                step="0.01"
                value={v}
                onChange={(e) =>
                  setValues({ ...values, [item.inspectionItemId]: e.target.value === '' ? '' : Number(e.target.value) })
                }
                className={`rounded border px-2 py-1 text-sm ${isFail ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                placeholder={item.specMin !== undefined && item.specMax !== undefined
                  ? `${item.specMin} - ${item.specMax} ${item.uom || ''}`
                  : 'Value'}
              />
              <div className="text-xs text-gray-500">
                {item.specMin !== undefined && item.specMax !== undefined && (
                  <>
                    {item.specMin} ~ {item.specMax} {item.uom || ''}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-end">
        <button
          onClick={handleSubmit}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Submit
        </button>
      </div>
    </div>
  );
}
```


### `src/components/traceability/GenealogyTree.tsx`

```tsx
'use client';
import { GenealogyNode } from '@/types/traceability';

type Props = {
  rootLotNo: string;
  nodes: GenealogyNode[];
  onSelectNode?: (id: string) => void;
};

export default function GenealogyTree({ rootLotNo, nodes, onSelectNode }: Props) {
  const roots = nodes.filter((n) => n.nodeType === 'FG');
  const sfgs = nodes.filter((n) => n.nodeType === 'SFG');
  const raws = nodes.filter((n) => n.nodeType === 'RAW');

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <h3 className="text-lg font-semibold text-gray-800">Genealogy</h3>
      <div className="text-sm text-gray-600">Root Lot: {rootLotNo}</div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <h4 className="mb-2 text-sm font-semibold text-gray-700">Raw Material</h4>
          {raws.map((n) => (
            <div
              key={n.id}
              onClick={() => onSelectNode?.(n.id)}
              className="cursor-pointer rounded-md border bg-green-50 px-3 py-2 text-sm"
            >
              <div className="font-semibold">{n.lotNo}</div>
              <div className="text-xs text-gray-500">
                {n.itemCode} · {n.qty} {n.itemName}
              </div>
            </div>
          ))}
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold text-gray-700">SFG</h4>
          {sfgs.map((n) => (
            <div
              key={n.id}
              onClick={() => onSelectNode?.(n.id)}
              className="cursor-pointer rounded-md border bg-blue-50 px-3 py-2 text-sm"
            >
              <div className="font-semibold">{n.lotNo}</div>
              <div className="text-xs text-gray-500">
                {n.itemCode} · {n.qty} {n.itemName}
              </div>
            </div>
          ))}
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold text-gray-700">Finished Good</h4>
          {roots.map((n) => (
            <div
              key={n.id}
              onClick={() => onSelectNode?.(n.id)}
              className="cursor-pointer rounded-md border bg-green-100 px-3 py-2 text-sm"
            >
              <div className="font-semibold">{n.lotNo}</div>
              <div className="text-xs text-gray-500">
                {n.itemCode} · {n.qty} {n.itemName}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```


***

## 3) 타입 파일 초안 (`src/types/dashboard.ts` 등)

앞서 `src/types/`에 정리한 타입을 그대로 쓰면 됩니다.
예: `DashboardOverview`, `LineDashboard`, `MachineStatusSummary`, `OEEFact`, `WorkOrder`, `ProductionReport` 등은 위 컴포넌트에서 바로 사용 가능합니다.

***

이제 이 타입과 컴포넌트를 기반으로 **실제 API 호출 로직, WebSocket 연결, 상태 관리**만 붙이면 바로 MES 대시보드와 작업지시, 품질, 추적성 화면이 구현됩니다.
다음 단계로 필요하면 **WebSocket 기반 실시간 업데이트 로직 샘플 코드**와 **API 클라이언트 초안**까지 이어서 작성해드릴 수 있습니다.

