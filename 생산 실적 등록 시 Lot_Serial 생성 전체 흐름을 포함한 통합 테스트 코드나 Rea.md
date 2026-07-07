<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 생산 실적 등록 시 Lot/Serial 생성 전체 흐름을 포함한 통합 테스트 코드나 React Query 사용 예시까지 이어서 작성해줘

아래는 **생산 실적 등록 시 Lot/Serial 생성 전체 흐름**을 테스트하는 **통합 테스트 코드**와, 프론트엔드에서 **React Query 를 사용한 실시간 데이터 가져오기 예시**입니다.

***

## 1) 통합 테스트 코드 (Jest + Prisma)

### 테스트 목적

-productionReport 생성

- WorkOrder 누적 업데이트
- Lot 생성 (lotNo 기반)
- Serial 생성 (serialNo 기반)
- Genealogy 연결 (parentLotNo → childLotNo)
- 상태 전이 (CREATED → STARTED → FINISHED)

***

### `src/services/execution/__tests__/ProductionReportService.test.ts`

```ts
import { db } from '@/lib/db';
import { productionReportService } from '../ProductionReportService';

describe('ProductionReportService', () => {
  let testWorkOrderId: string;
  let testOperationId: string;
  let testMachineId: string;
  let testOperatorId: string;

  beforeAll(async () => {
    // 테스트용 데이터 준비 (실제 DB 에서 동작)
    const workCenter = await db.workCenter.create({
      data: {
        plantId: 'plant-test',
        workCenterCode: 'WC-TEST',
        workCenterName: 'Test Work Center',
        status: 'ACTIVE',
      },
    });

    const machine = await db.machine.create({
      data: {
        workCenterId: workCenter.workCenterId,
        machineCode: 'MACHINE-TEST',
        machineName: 'Test Machine',
        status: 'IDLE',
      },
    });
    testMachineId = machine.machineId;

    const operator = await db.operator.create({
      data: {
        plantId: 'plant-test',
        operatorCode: 'OPER-TEST',
        operatorName: 'Test Operator',
        status: 'ACTIVE',
      },
    });
    testOperatorId = operator.operatorId;

    const item = await db.item.create({
      data: {
        itemCode: 'ITEM-TEST',
        itemName: 'Test Item',
        itemType: 'SFG',
        uom: 'PCS',
        status: 'ACTIVE',
      },
    });

    const routing = await db.routing.create({
      data: {
        itemId: item.itemId,
        routingCode: 'ROUTING-TEST',
        status: 'ACTIVE',
        effectiveFrom: new Date(),
      },
    });

    const operation = await db.operation.create({
      data: {
        routingId: routing.routingId,
        seqNo: 10,
        operationCode: 'OP-TEST',
        operationName: 'Test Operation',
        workCenterId: workCenter.workCenterId,
        status: 'ACTIVE',
      },
    });
    testOperationId = operation.operationId;

    const productionOrder = await db.productionOrder.create({
      data: {
        plantId: 'plant-test',
        itemId: item.itemId,
        orderNo: 'ORDER-TEST',
        orderQty: 100,
        status: 'RELEASED',
      },
    });

    const workOrder = await db.workOrder.create({
      data: {
        productionOrderId: productionOrder.productionOrderId,
        operationId: operation.operationId,
        workCenterId: workCenter.workCenterId,
        assignedMachineId: machine.machineId,
        assignedOperatorId: operator.operatorId,
        plannedQty: 100,
        goodQty: 0,
        scrapQty: 0,
        reworkQty: 0,
        status: 'CREATED',
      },
    });
    testWorkOrderId = workOrder.workOrderId;
  });

  afterAll(async () => {
    // 테스트 데이터 정리
    await db.workOrder.deleteMany({});
    await db.productionOrder.deleteMany({});
    await db.operation.deleteMany({});
    await db.routing.deleteMany({});
    await db.item.deleteMany({});
    await db.machine.deleteMany({});
    await db.operator.deleteMany({});
    await db.workCenter.deleteMany({});
    await db.plant.deleteMany({});
    await db.lot.deleteMany({});
    await db.serial.deleteMany({});
    await db.genealogy.deleteMany({});
  });

  it('생산 실적 등록 시 Lot/Serial/Genealogy 를 함께 생성해야 한다', async () => {
    const lotNo = `LOT-${Date.now()}`;
    const serialNo = `SERIAL-${Date.now()}`;
    const parentLotNo = `PARENT-LOT-${Date.now()}`;

    // 부모 Lot 생성
    await db.lot.create({
      data: {
        lotNo: parentLotNo,
        itemId: (await db.item.findFirst({})!).itemId,
        lotType: 'RAW',
        status: 'ACTIVE',
      },
    });

    const report = await productionReportService.createWithTransaction({
      workOrderId: testWorkOrderId,
      operationId: testOperationId,
      machineId: testMachineId,
      operatorId: testOperatorId,
      goodQty: 10,
      scrapQty: 1,
      reworkQty: 0,
      startAt: new Date().toISOString(),
      endAt: new Date().toISOString(),
      lotNo,
      serialNo,
      parentLotNo,
    });

    expect(report.goodQty).toBe(10);
    expect(report.scrapQty).toBe(1);
    expect(report.reworkQty).toBe(0);

    // WorkOrder 업데이트 확인
    const updatedWorkOrder = await db.workOrder.findUnique({
      where: { workOrderId: testWorkOrderId },
    });
    expect(Number(updatedWorkOrder!.goodQty)).toBe(10);
    expect(Number(updatedWorkOrder!.scrapQty)).toBe(1);
    expect(updatedWorkOrder!.status).toBe('STARTED');

    // Lot 생성 확인
    const lot = await db.lot.findUnique({
      where: { lotNo },
    });
    expect(lot).toBeDefined();
    expect(lot!.lotType).toBe('SFG');

    // Serial 생성 확인
    const serial = await db.serial.findUnique({
      where: { serialNo },
    });
    expect(serial).toBeDefined();
    expect(serial!.lotId).toBe(lot!.lotId);

    // Genealogy 연결 확인
    const genealogy = await db.genealogy.findFirst({
      where: {
        childLotId: lot!.lotId,
        relationType: 'PRODUCED',
      },
    });
    expect(genealogy).toBeDefined();

    const parentLot = await db.lot.findUnique({
      where: { lotNo: parentLotNo },
    });
    expect(genealogy!.parentLotId).toBe(parentLot!.lotId);
  });

  it('실적 누적 시 WorkOrder 상태가 FINISHED 가 되어야 한다', async () => {
    const lotNo = `LOT-FINISHED-${Date.now()}`;

    // 90 개 더 등록 (총 100 개)
    await productionReportService.createWithTransaction({
      workOrderId: testWorkOrderId,
      operationId: testOperationId,
      machineId: testMachineId,
      operatorId: testOperatorId,
      goodQty: 90,
      scrapQty: 0,
      reworkQty: 0,
      startAt: new Date().toISOString(),
      endAt: new Date().toISOString(),
      lotNo,
    });

    const workOrder = await db.workOrder.findUnique({
      where: { workOrderId: testWorkOrderId },
    });

    expect(Number(workOrder!.goodQty)).toBe(100);
    expect(workOrder!.status).toBe('FINISHED');
  });
});
```


***

## 2) React Query 사용 예시

### 설치

```bash
npm install @tanstack/react-query
```


### `src/lib/react-query.tsx`

```tsx
'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

export function ReactQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5, // 5 분
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
```


### `src/layouts/layout.tsx`

```tsx
import { ReactQueryProvider } from '@/lib/react-query';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <ReactQueryProvider>{children}</ReactQueryProvider>
      </body>
    </html>
  );
}
```


***

### `src/hooks/queries/useProductionReports.ts`

```ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import type { ProductionReport } from '@/types/execution';

export function useProductionReports(workOrderId?: string) {
  return useQuery<ProductionReport[]>({
    queryKey: ['production-reports', workOrderId],
    queryFn: () =>
      apiClient.get<ProductionReport[]>('/execution/production-reports', {
        workOrderId,
      }),
    enabled: !!workOrderId,
  });
}

export function useCreateProductionReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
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
    }) =>
      apiClient.post<ProductionReport>('/execution/production-reports', payload),

    onSuccess: (data, variables) => {
      // WorkOrder 관련 쿼리 무효화
      queryClient.invalidateQueries({ queryKey: ['work-order', variables.workOrderId] });
      // ProductionReport 목록 무효화
      queryClient.invalidateQueries({ queryKey: ['production-reports'] });
      // 대시보드 무효화
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },

    onError: (error) => {
      console.error('Failed to create production report', error);
    },
  });
}
```


***

### `src/hooks/queries/useWorkOrder.ts`

```ts
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import type { WorkOrder } from '@/types/planning';

export function useWorkOrder(workOrderId: string) {
  return useQuery<WorkOrder>({
    queryKey: ['work-order', workOrderId],
    queryFn: () => apiClient.get<WorkOrder>(`/planning/work-orders/${workOrderId}`),
  });
}
```


***

### `src/components/execution/ProductionReportForm.tsx`

```tsx
'use client';
import { useState } from 'react';
import { useCreateProductionReport } from '@/hooks/queries/useProductionReports';
import { useWorkOrder } from '@/hooks/queries/useWorkOrder';

type Props = {
  workOrderId: string;
  operationId: string;
};

export default function ProductionReportForm({ workOrderId, operationId }: Props) {
  const [goodQty, setGoodQty] = useState(0);
  const [scrapQty, setScrapQty] = useState(0);
  const [lotNo, setLotNo] = useState('');

  const createReport = useCreateProductionReport();
  const { data: workOrder } = useWorkOrder(workOrderId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    await createReport.mutateAsync({
      workOrderId,
      operationId,
      goodQty,
      scrapQty,
      startAt: new Date().toISOString(),
      endAt: new Date().toISOString(),
      lotNo: lotNo || undefined,
    });

    setGoodQty(0);
    setScrapQty(0);
    setLotNo('');
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border p-4">
      <h3 className="text-lg font-semibold text-gray-800">생산 실적 등록</h3>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm text-gray-700">양품 수량</label>
          <input
            type="number"
            value={goodQty}
            onChange={(e) => setGoodQty(Number(e.target.value))}
            className="mt-1 w-full rounded border px-3 py-2"
            min={0}
            required
          />
        </div>

        <div>
          <label className="block text-sm text-gray-700">불량 수량</label>
          <input
            type="number"
            value={scrapQty}
            onChange={(e) => setScrapQty(Number(e.target.value))}
            className="mt-1 w-full rounded border px-3 py-2"
            min={0}
          />
        </div>

        <div>
          <label className="block text-sm text-gray-700">LOT No</label>
          <input
            type="text"
            value={lotNo}
            onChange={(e) => setLotNo(e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-700">현재 실적</label>
          <div className="mt-1 text-sm text-gray-600">
            양품: {workOrder?.goodQty ?? 0} | 불량: {workOrder?.scrapQty ?? 0}
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={createReport.isPending}
        className="w-full rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {createReport.isPending ? '등록 중...' : '등록'}
      </button>

      {createReport.isError && (
        <div className="text-sm text-red-600">
          등록 실패: {(createReport.error as Error).message}
        </div>
      )}
    </form>
  );
}
```


***

### `src/app/planning/work-orders/[id]/page.tsx`

```tsx
'use client';
import { useParams } from 'next/navigation';
import { useWorkOrder } from '@/hooks/queries/useWorkOrder';
import { useProductionReports } from '@/hooks/queries/useProductionReports';
import ProductionReportForm from '@/components/execution/ProductionReportForm';
import OperationStepper from '@/components/execution/OperationStepper';

export default function WorkOrderDetailPage() {
  const params = useParams();
  const workOrderId = params.id as string;

  const { data: workOrder, isLoading } = useWorkOrder(workOrderId);
  const { data: reports } = useProductionReports(workOrderId);

  if (isLoading) return <div>Loading...</div>;
  if (!workOrder) return <div>Not found</div>;

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold text-gray-800">
        Work Order: {workOrder.workOrderId}
      </h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">양품</div>
          <div className="text-2xl font-bold text-green-600">
            {workOrder.goodQty} / {workOrder.plannedQty}
          </div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-500">불량</div>
          <div className="text-2xl font-bold text-red-600">
            {workOrder.scrapQty}
          </div>
        </div>
      </div>

      <ProductionReportForm
        workOrderId={workOrderId}
        operationId={workOrder.operationId}
      />

      <div className="rounded-lg bg-white p-4 shadow">
        <h2 className="mb-3 text-lg font-semibold text-gray-800">실적 이력</h2>
        <div className="space-y-2">
          {reports?.map((report) => (
            <div key={report.productionReportId} className="flex items-center justify-between border-b py-2">
              <div className="text-sm text-gray-700">
                {report.reportedAt} | 양품: {report.goodQty} | 불량: {report.scrapQty}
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

## 3) React Query 의 핵심 포인트

### 3-1. 캐시 무효화

```ts
onSuccess: () => {
  queryClient.invalidateQueries({ queryKey: ['work-order', workOrderId] });
  queryClient.invalidateQueries({ queryKey: ['production-reports'] });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
}
```


### 3-2. 옵티미스틱 업데이트 (선택)

```ts
mutate: {
  mutationFn: createReport,
  optimisticUpdate: true,
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey: ['work-order'] });
  },
}
```


### 3-3. 실시간 데이터

WebSocket 으로 이벤트 수신 시:

```ts
useEffect(() => {
  mesWebSocket.subscribe('production-report.created', (data) => {
    queryClient.invalidateQueries({ queryKey: ['work-order', data.workOrderId] });
    queryClient.invalidateQueries({ queryKey: ['production-reports'] });
  });
}, []);
```


***

## 4) 통합 흐름

1. **프론트엔드**: `ProductionReportForm` 에서 실적 입력
2. **React Query**: `useCreateProductionReport` 로 POST
3. **백엔드**: `ProductionReportService.createWithTransaction` 실행
4. **Prisma**: ProductionReport 생성 + WorkOrder 업데이트 + Lot/Serial/Genealogy 연결
5. **WebSocket**: `production-report.created` 브로드캐스트
6. **React Query**: 쿼리 무효화 → 자동으로 리포지토리 재조회
7. **프론트엔드**: 최신 데이터로 화면 갱신

***

이제 **생산 실적 등록부터 Lot/Serial 생성, Genealogy 연결, 실시간 화면 갱신까지** 전체 흐름이 완성되었습니다.

필요하면 **E2E 테스트 (Cypress/Playwright)**나 **백엔드 부하 테스트 키트**까지 이어서 작성해드릴 수 있습니다.

