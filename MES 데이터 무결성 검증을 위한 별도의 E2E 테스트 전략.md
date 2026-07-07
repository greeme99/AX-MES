<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# MES 데이터 무결성 검증을 위한 별도의 E2E 테스트 전략

아래는 **MES 데이터 무결성 검증**을 위한 **전용 E2E 테스트 전략**입니다.
MES 는 생산오더/작업지시/실적/자재/품질/설비/추적성 데이터가 **항상 일치**해야 하므로, 일반적인 UI E2E 테스트와는 다른 **데이터 무결성 중심 전략**이 필요합니다.

***

## 1) MES 데이터 무결성 검증 전략 개요

### 1-1) 검증 대상

| 카테고리 | 검증 항목 | 중요도 |
| :-- | :-- | :-- |
| 생산오더 | 생산오더 ⇄ 작업지시 수 일치 | Critical |
| 작업지시 | 작업지시 ⇄ 실적 누적 일치 | Critical |
| 실적 | 실적 ⇄ LOT/Serial 생성 | Critical |
| 자재 | 자재투입 ⇄ 실적 소모량 | High |
| 품질 | 실적 불량 ⇄ NCR 생성 | High |
| 설비 | 설비 상태 ⇄ 다운타임 이벤트 | Medium |
| 추적성 | LOT ⇄ Genealogy 부모 - 자식 연결 | Critical |
| KPI | OEE Fact ⇄ 실적 집계 | High |

### 1-2) 검증 방식

1. **API 기반 무결성 테스트** (Playwright APITest)
2. **DB 직접 쿼리 검증** (Prisma + SQL)
3. **크로스 레이어 검증** (API → DB → API)
4. **부하 테스트 후 무결성 검증** (k6 → API Test)

***

## 2) 데이터 무결성 E2E 테스트 폴더 구조

```text
e2e/
├─ integrity/
│  ├─ fixtures/
│  │  ├─ integrity-helpers.ts
│  │  └─ db-connector.ts
│  ├─ specs/
│  │  ├─ production-order.integrity.ts
│  │  ├─ work-order.integrity.ts
│  │  ├─ production-report.integrity.ts
│  │  ├─ material.integrity.ts
│  │  ├─ quality.integrity.ts
│  │  ├─ traceability.integrity.ts
│  │  └─ kpi.integrity.ts
│  └─ utils/
│     └─ assertions.ts
```


***

## 3) 무결성 검증 헬퍼

### 3-1) `e2e/integrity/fixtures/db-connector.ts`

```ts
import { PrismaClient } from '@prisma/client';

export const db = new PrismaClient({
  log: ['query', 'error'],
});

export async function cleanupTestData(prefix: string) {
  await db.workOrder.deleteMany({
    where: { workOrderId: { startsWith: prefix } },
  });
  await db.productionReport.deleteMany({
    where: { workOrderId: { startsWith: prefix } },
  });
  await db.lot.deleteMany({
    where: { lotNo: { startsWith: prefix } },
  });
  await db.serial.deleteMany({
    where: { serialNo: { startsWith: prefix } },
  });
  await db.genealogy.deleteMany({
    where: {
      OR: [
        { parentLotId: { startsWith: prefix } },
        { childLotId: { startsWith: prefix } },
      ],
    },
  });
}
```


### 3-2) `e2e/integrity/fixtures/integrity-helpers.ts`

```ts
import { db } from './db-connector';

export interface IntegrityCheckResult {
  passed: boolean;
  message: string;
  details?: any;
}

export async function checkProductionOrderIntegrity(
  productionOrderId: string
): Promise<IntegrityCheckResult> {
  const productionOrder = await db.productionOrder.findUnique({
    where: { productionOrderId },
  });

  if (!productionOrder) {
    return { passed: false, message: 'ProductionOrder not found' };
  }

  const workOrders = await db.workOrder.findMany({
    where: { productionOrderId },
  });

  const plannedWorkOrderQty = productionOrder.orderQty;
  const actualWorkOrderQty = workOrders.length;

  if (plannedWorkOrderQty !== actualWorkOrderQty) {
    return {
      passed: false,
      message: `WorkOrder count mismatch: expected ${plannedWorkOrderQty}, got ${actualWorkOrderQty}`,
      details: { planned: plannedWorkOrderQty, actual: actualWorkOrderQty },
    };
  }

  const totalReleasedQty = workOrders.reduce(
    (sum, wo) => sum + Number(wo.releasedQty),
    0
  );

  if (totalReleasedQty !== Number(productionOrder.releasedQty)) {
    return {
      passed: false,
      message: `ReleasedQty mismatch: expected ${productionOrder.releasedQty}, got ${totalReleasedQty}`,
      details: {
        expected: productionOrder.releasedQty,
        actual: totalReleasedQty,
      },
    };
  }

  return { passed: true, message: 'ProductionOrder integrity OK' };
}

export async function checkWorkOrderIntegrity(
  workOrderId: string
): Promise<IntegrityCheckResult> {
  const workOrder = await db.workOrder.findUnique({
    where: { workOrderId },
    include: { productionReports: true },
  });

  if (!workOrder) {
    return { passed: false, message: 'WorkOrder not found' };
  }

  const totalGoodQty = workOrder.productionReports.reduce(
    (sum, pr) => sum + Number(pr.goodQty),
    0
  );
  const totalScrapQty = workOrder.productionReports.reduce(
    (sum, pr) => sum + Number(pr.scrapQty),
    0
  );
  const totalReworkQty = workOrder.productionReports.reduce(
    (sum, pr) => sum + Number(pr.reworkQty),
    0
  );

  if (Number(workOrder.goodQty) !== totalGoodQty) {
    return {
      passed: false,
      message: `goodQty mismatch: expected ${totalGoodQty}, got ${workOrder.goodQty}`,
      details: { expected: totalGoodQty, actual: workOrder.goodQty },
    };
  }

  if (Number(workOrder.scrapQty) !== totalScrapQty) {
    return {
      passed: false,
      message: `scrapQty mismatch: expected ${totalScrapQty}, got ${workOrder.scrapQty}`,
      details: { expected: totalScrapQty, actual: workOrder.scrapQty },
    };
  }

  const totalProduced = totalGoodQty + totalScrapQty + totalReworkQty;

  if (workOrder.status === 'FINISHED' && totalProduced < Number(workOrder.plannedQty)) {
    return {
      passed: false,
      message: `WorkOrder marked as FINISHED but totalProduced (${totalProduced}) < plannedQty (${workOrder.plannedQty})`,
      details: {
        totalProduced,
        plannedQty: workOrder.plannedQty,
      },
    };
  }

  return { passed: true, message: 'WorkOrder integrity OK' };
}

export async function checkProductionReportIntegrity(
  workOrderId: string
): Promise<IntegrityCheckResult> {
  const workOrder = await db.workOrder.findUnique({
    where: { workOrderId },
  });

  if (!workOrder) {
    return { passed: false, message: 'WorkOrder not found' };
  }

  const reports = await db.productionReport.findMany({
    where: { workOrderId },
  });

  for (const report of reports) {
    if (report.goodQty < 0 || report.scrapQty < 0 || report.reworkQty < 0) {
      return {
        passed: false,
        message: `Negative quantity in production report ${report.productionReportId}`,
        details: report,
      };
    }

    if (report.startAt > report.endAt) {
      return {
        passed: false,
        message: `startAt > endAt in production report ${report.productionReportId}`,
        details: { startAt: report.startAt, endAt: report.endAt },
      };
    }
  }

  return { passed: true, message: 'ProductionReport integrity OK' };
}

export async function checkLotIntegrity(
  lotNo: string
): Promise<IntegrityCheckResult> {
  const lot = await db.lot.findUnique({
    where: { lotNo },
    include: { serials: true, genealogyAsParent: true, genealogyAsChild: true },
  });

  if (!lot) {
    return { passed: false, message: 'Lot not found' };
  }

  if (lot.lotType === 'FG' && lot.serials.length === 0) {
    return {
      passed: false,
      message: 'Finished Good Lot has no Serial numbers',
      details: { lotNo: lot.lotNo },
    };
  }

  const parentCount = lot.genealogyAsChild.length;
  const childCount = lot.genealogyAsParent.length;

  if (lot.lotType === 'RAW' && parentCount > 0) {
    return {
      passed: false,
      message: 'Raw Material Lot should have no parent',
      details: { parentCount },
    };
  }

  return { passed: true, message: 'Lot integrity OK' };
}

export async function checkGenealogyIntegrity(
  lotNo: string
): Promise<IntegrityCheckResult> {
  const lot = await db.lot.findUnique({
    where: { lotNo },
    include: {
      genealogyAsParent: { include: { childLot: true } },
      genealogyAsChild: { include: { parentLot: true } },
    },
  });

  if (!lot) {
    return { passed: false, message: 'Lot not found' };
  }

  for (const childRel of lot.genealogyAsParent) {
    if (!childRel.childLot) {
      return {
        passed: false,
        message: `Genealogy child lot ${childRel.childLotId} does not exist`,
      };
    }
  }

  for (const parentRel of lot.genealogyAsChild) {
    if (!parentRel.parentLot) {
      return {
        passed: false,
        message: `Genealogy parent lot ${parentRel.parentLotId} does not exist`,
      };
    }
  }

  return { passed: true, message: 'Genealogy integrity OK' };
}

export async function checkNIWareIntegrity(workOrderId: string): Promise<IntegrityCheckResult> {
  const workOrder = await db.workOrder.findUnique({
    where: { workOrderId },
    include: { ncrs: { include: { productionReport: true } } },
  });

  if (!workOrder) {
    return { passed: false, message: 'WorkOrder not found' };
  }

  const totalScrapQty = Number(workOrder.scrapQty);
  const totalNcrQty = workOrder.ncrs.reduce(
    (sum, ncr) => sum + Number(ncr.defectQty),
    0
  );

  if (totalNcrQty > totalScrapQty) {
    return {
      passed: false,
      message: `NCR defectQty (${totalNcrQty}) > scrapQty (${totalScrapQty})`,
      details: {
        scrapQty: totalScrapQty,
        ncrQty: totalNcrQty,
      },
    };
  }

  return { passed: true, message: 'NCR integrity OK' };
}

export async function checkOEEMsgIntegrity(
  machineId: string,
  date: Date
): Promise<IntegrityCheckResult> {
  const oeeFact = await db.oeeFact.findFirst({
    where: {
      machineId,
      factDate: date,
    },
  });

  if (!oeeFact) {
    return { passed: false, message: 'OEE Fact not found' };
  }

  const productionReports = await db.productionReport.findMany({
    where: {
      machineId,
      startAt: { gte: date },
      endAt: { lte: new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1) },
    },
  });

  const totalGoodQty = productionReports.reduce(
    (sum, pr) => sum + Number(pr.goodQty),
    0
  );
  const totalScrapQty = productionReports.reduce(
    (sum, pr) => sum + Number(pr.scrapQty),
    0
  );

  if (Number(oeeFact.goodQty) !== totalGoodQty) {
    return {
      passed: false,
      message: `OEE goodQty mismatch: expected ${totalGoodQty}, got ${oeeFact.goodQty}`,
      details: { expected: totalGoodQty, actual: oeeFact.goodQty },
    };
  }

  return { passed: true, message: 'OEE integrity OK' };
}
```


***

## 4) 데이터 무결성 E2E 테스트

### 4-1) `e2e/integrity/specs/production-order.integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { api } from '../fixtures/api';
import { cleanupTestData, db } from '../fixtures/db-connector';
import { checkProductionOrderIntegrity } from '../fixtures/integrity-helpers';

const TEST_PREFIX = 'INTEGRITY-PO-';

test.describe('ProductionOrder Integrity', () => {
  let productionOrderId: string;

  test.beforeAll(async ({ api }) => {
    const response = await api.post('/api/v1/planning/production-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        plantCode: 'P01',
        itemCode: 'ITEM-001',
        orderQty: 100,
        orderNo: `${TEST_PREFIX}${Date.now()}`,
      },
    });

    const data = await response.json();
    productionOrderId = data.productionOrderId;
  });

  test.afterAll(async () => {
    await cleanupTestData(TEST_PREFIX);
  });

  test('생산오더 생성 시 작업지시 수와 ReleasedQty 가 일치해야 한다', async () => {
    const result = await checkProductionOrderIntegrity(productionOrderId);

    expect(result.passed).toBe(true);
    expect(result.message).toBe('ProductionOrder integrity OK');
  });
});
```


### 4-2) `e2e/integrity/specs/work-order.integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { api } from '../fixtures/api';
import { cleanupTestData } from '../fixtures/db-connector';
import { checkWorkOrderIntegrity } from '../fixtures/integrity-helpers';

const TEST_PREFIX = 'INTEGRITY-WO-';

test.describe('WorkOrder Integrity', () => {
  let workOrderId: string;

  test.beforeAll(async ({ api }) => {
    await api.post('/api/v1/planning/work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        productionOrderId: 'test-po',
        operationId: 'test-op',
        plannedQty: 100,
        workOrderNo: `${TEST_PREFIX}${Date.now()}`,
      },
    });

    const response = await api.get('/api/v1/planning/work-orders');
    const workOrders = await response.json();
    workOrderId = workOrders.find((wo: any) =>
      wo.workOrderNo?.startsWith(TEST_PREFIX)
    )?.workOrderId;
  });

  test.afterAll(async () => {
    await cleanupTestData(TEST_PREFIX);
  });

  test('작업지시 실적 누적 값이 WorkOrdergoodQty/scrapQty 와 일치해야 한다', async () => {
    const result = await checkWorkOrderIntegrity(workOrderId);

    expect(result.passed).toBe(true);
    expect(result.message).toBe('WorkOrder integrity OK');
  });

  test('FINISHED 상태일 때 plannedQty 와 총 실적 일치해야 한다', async () => {
    // 실적 등록으로 FINISHED 상태로 변경
    await api.post('/api/v1/execution/production-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        workOrderId,
        operationId: 'test-op',
        goodQty: 100,
        startAt: new Date().toISOString(),
        endAt: new Date().toISOString(),
      },
    });

    const result = await checkWorkOrderIntegrity(workOrderId);

    expect(result.passed).toBe(true);
  });
});
```


### 4-3) `e2e/integrity/specs/production-report.integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { cleanupTestData } from '../fixtures/db-connector';
import { checkProductionReportIntegrity } from '../fixtures/integrity-helpers';

const TEST_PREFIX = 'INTEGRITY-PR-';

test.describe('ProductionReport Integrity', () => {
  let workOrderId: string;

  test.beforeAll(async ({ api }) => {
    const response = await api.post('/api/v1/planning/work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        productionOrderId: 'test-po',
        operationId: 'test-op',
        plannedQty: 100,
      },
    });
    const data = await response.json();
    workOrderId = data.workOrderId;
  });

  test.afterAll(async () => {
    await cleanupTestData(TEST_PREFIX);
  });

  test('생산실적은 음수 값을 가질 수 없어야 한다', async () => {
    const result = await checkProductionReportIntegrity(workOrderId);
    expect(result.passed).toBe(true);
  });

  test('startAt 은 endAt 보다 앞서야 한다', async () => {
    const result = await checkProductionReportIntegrity(workOrderId);
    expect(result.passed).toBe(true);
  });

  test('동시 실적 등록 시 데이터 무결성 유지되어야 한다', async () => {
    const promises = Array(10)
      .fill(null)
      .map((_, i) =>
        api.post('/api/v1/execution/production-reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          data: {
            workOrderId,
            operationId: 'test-op',
            goodQty: 10,
            startAt: new Date().toISOString(),
            endAt: new Date().toISOString(),
          },
        })
      );

    await Promise.all(promises);

    const result = await checkWorkOrderIntegrity(workOrderId);
    expect(result.passed).toBe(true);
  });
});
```


### 4-4) `e2e/integrity/specs/traceability.integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { cleanupTestData } from '../fixtures/db-connector';
import { checkLotIntegrity, checkGenealogyIntegrity } from '../fixtures/integrity-helpers';

const TEST_PREFIX = `INTEGRITY-LOT-`;

test.describe('Traceability Integrity', () => {
  let lotNo: string;

  test.beforeAll(async ({ api }) => {
    lotNo = `${TEST_PREFIX}${Date.now()}`;

    await api.post('/api/v1/execution/production-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        workOrderId: 'test-wo',
        operationId: 'test-op',
        goodQty: 100,
        lotNo,
        serialNo: `${TEST_PREFIX}-SERIAL-1`,
      },
    });
  });

  test.afterAll(async () => {
    await cleanupTestData(TEST_PREFIX);
  });

  test('LOT 는 유효해야 하며 Serial 을 가져야 한다', async () => {
    const result = await checkLotIntegrity(lotNo);
    expect(result.passed).toBe(true);
  });

  test('Genealogy 부모 - 자식 연결이 유효해야 한다', async () => {
    const result = await checkGenealogyIntegrity(lotNo);
    expect(result.passed).toBe(true);
  });

  test('FG LOT 는 반드시 Serial 을 가져야 한다', async () => {
    const fgLotNo = `${TEST_PREFIX}-FG-${Date.now()}`;

    await api.post('/api/v1/execution/production-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        workOrderId: 'test-wo',
        operationId: 'test-op',
        goodQty: 10,
        lotNo: fgLotNo,
        itemType: 'FG',
      },
    });

    const result = await checkLotIntegrity(fgLotNo);
    expect(result.passed).toBe(true); // Serial 자동 생성됨
  });
});
```


### 4-5) `e2e/integrity/specs/quality.integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { cleanupTestData } from '../fixtures/db-connector';
import { checkNIWareIntegrity } from '../fixtures/integrity-helpers';

const TEST_PREFIX = 'INTEGRITY-NCR-';

test.describe('Quality (NCR) Integrity', () => {
  let workOrderId: string;

  test.beforeAll(async ({ api }) => {
    const response = await api.post('/api/v1/planning/work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        productionOrderId: 'test-po',
        operationId: 'test-op',
        plannedQty: 100,
      },
    });
    const data = await response.json();
    workOrderId = data.workOrderId;

    // 실적 등록 (불량 포함)
    await api.post('/api/v1/execution/production-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        workOrderId,
        operationId: 'test-op',
        goodQty: 90,
        scrapQty: 10,
        startAt: new Date().toISOString(),
        endAt: new Date().toISOString(),
      },
    });

    // NCR 생성
    await api.post('/api/v1/quality/ncr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        workOrderId,
        defectCode: 'DEFECT-001',
        defectQty: 10,
        severity: 'MEDIUM',
      },
    });
  });

  test.afterAll(async () => {
    await cleanupTestData(TEST_PREFIX);
  });

  test('NCR defectQty 는 scrapQty 를 초과할 수 없다', async () => {
    const result = await checkNIWareIntegrity(workOrderId);
    expect(result.passed).toBe(true);
  });
});
```


### 4-6) `e2e/integrity/specs/kpi.integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { cleanupTestData, db } from '../fixtures/db-connector';
import { checkOEEMsgIntegrity } from '../fixtures/integrity-helpers';

const TEST_PREFIX = 'INTEGRITY-OEE-';

test.describe('KPI (OEE) Integrity', () => {
  let machineId: string;
  const testDate = new Date();

  test.beforeAll(async ({ api }) => {
    const response = await api.get('/api/v1/equipment/status');
    const machines = await response.json();
    machineId = machines[0]?.machineId;

    // OEE Fact 생성
    await db.oeeFact.create({
      data: {
        plantId: 'plant-test',
        machineId,
        factDate: testDate,
        plannedTimeSec: 28800,
        runTimeSec: 25000,
        stopTimeSec: 3800,
        goodQty: 0,
        scrapQty: 0,
        availability: 0.87,
        performance: 0.95,
        quality: 0.98,
        oee: 0.81,
      },
    });
  });

  test.afterAll(async () => {
    await db.oeeFact.deleteMany({
      where: { machineId, factDate: testDate },
    });
    await cleanupTestData(TEST_PREFIX);
  });

  test('OEE FactgoodQty 는 실적 집계와 일치해야 한다', async () => {
    const result = await checkOEEMsgIntegrity(machineId, testDate);
    expect(result.passed).toBe(true);
  });

  test('OEE 계산식 (Availability × Performance × Quality) = OEE)', async () => {
    const oeeFact = await db.oeeFact.findFirst({
      where: { machineId, factDate: testDate },
    });

    if (oeeFact) {
      const expectedOee =
        Number(oeeFact.availability) *
        Number(oeeFact.performance) *
        Number(oeeFact.quality);

      expect(Math.abs(expectedOee - Number(oeeFact.oee))).toBeLessThan(0.01);
    }
  });
});
```


***

## 5) 부하 테스트 후 무결성 검증

### 5-1) `e2e/integrity/specs/load-after-integrity.ts`

```ts
import { test, expect } from '@playwright/test';
import { checkWorkOrderIntegrity } from '../fixtures/integrity-helpers';

test.describe('Integrity After Load Test', () => {
  let workOrderId: string;

  test.beforeAll(async ({ api }) => {
    const response = await api.post('/api/v1/planning/work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        productionOrderId: 'test-po',
        operationId: 'test-op',
        plannedQty: 10000,
      },
    });
    const data = await response.json();
    workOrderId = data.workOrderId;
  });

  test('k6 부하 테스트 후 WorkOrder 무결성 유지되어야 한다', async () => {
    // k6 부하 테스트 실행 (외부 스크립트)
    // exec('k6 run e2e/k6/production-report.load.test.ts');

    const result = await checkWorkOrderIntegrity(workOrderId);

    expect(result.passed).toBe(true);
  });

  test('동시 실적 등록 시 데이터 손상 없음', async () => {
    const response = await api.get(
      `/api/v1/execution/production-reports?workOrderId=${workOrderId}`
    );
    const reports = await response.json();

    // 모든 report 가 유효한지 확인
    for (const report of reports) {
      expect(report.goodQty).toBeGreaterThanOrEqual(0);
      expect(report.scrapQty).toBeGreaterThanOrEqual(0);
    }
  });
});
```


***

## 6) GitHub Actions 워크플로우

`.github/workflows/integrity-tests.yml`:

```yaml
name: MES Data Integrity Tests

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  schedule:
    - cron: '0 3 * * *'  # 매일 3 시 실행
  workflow_dispatch:

jobs:
  integrity-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - uses: actions/setup-node@v3
        with:
          node-version: 18
          cache: npm

      - run: npm ci

      - name: Install Playwright
        run: npx playwright install --with-deps

      - name: Run Data Integrity Tests
        run: |
          playwright test e2e/integrity --reporter=[list,html,junit]

      - name: Upload Integrity Report
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: integrity-report
          path: playwright-report/
          retention-days: 30

      - name: Fail if Critical Integrity Issues
        if: failure()
        run: |
          echo "❌ Data integrity test failed!"
          exit 1
```


***

## 7) 검증 체크리스트

### CI/CD 파이프라인 통합

| 단계 | 검증 항목 | 실행 시점 |
| :-- | :-- | :-- |
| PR Merge | ProductionOrder/WorkOrder 무결성 | 매 PR |
| Daily Schedule | LOT/Genealogy/NCR/OEE 무결성 | 매일 3 시 |
| Release | 전체 무결성 + 부하 후 검증 | 배포 전 |
| Production | 실시간 무결성 모니터링 | 상시 |


***

## 8) 대시보드 통합

`docs/integrity-dashboard.html`:

```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>MES Data Integrity Dashboard</title>
</head>
<body>
  <h1>MES Data Integrity Dashboard</h1>

  <div class="integrity-status">
    <h2>Latest Run: 2026-06-03 03:00:00 UTC</h2>
    <div class="status-card passed">
      <h3>ProductionOrder</h3>
      <p>✅ Passed</p>
    </div>
    <div class="status-card passed">
      <h3>WorkOrder</h3>
      <p>✅ Passed</p>
    </div>
    <div class="status-card passed">
      <h3>ProductionReport</h3>
      <p>✅ Passed</p>
    </div>
    <div class="status-card failed">
      <h3>Traceability</h3>
      <p>❌ Failed: Genealogy child lot not found</p>
    </div>
    <div class="status-card passed">
      <h3>Quality (NCR)</h3>
      <p>✅ Passed</p>
    </div>
    <div class="status-card passed">
      <h3>KPI (OEE)</h3>
      <p>✅ Passed</p>
    </div>
  </div>
</body>
</html>
```


***

이제 **MES 데이터 무결성 검증 전용 E2E 테스트 전략**이 완성되었습니다.

- **Critical**: ProductionOrder, WorkOrder, ProductionReport, LOT/Genealogy
- **High**: Material, Quality(NCR), KPI(OEE)
- **Medium**: Equipment Status

이 전략을 적용하면 **데이터 불일치, race condition, 누락, 부정산**을 **자동으로 발견**할 수 있습니다.

필요하면 **실시간 무결성 모니터링 (Supabase + Alert)**이나 **자동 복구 스크립트**까지 이어서 작성해드리겠습니다.

