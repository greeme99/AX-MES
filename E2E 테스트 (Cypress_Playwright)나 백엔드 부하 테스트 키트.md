<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# E2E 테스트 (Cypress/Playwright)나 백엔드 부하 테스트 키트까지 이어서 작성

아래는 **MES 생산 실적 등록부터 Lot/Serial 생성, Genealogy 연결, 실시간 화면 갱신**까지 검증하는 **E2E 테스트 (Playwright)**와 **백엔드 부하 테스트 (k6)**를 모두 포함하는 **실전 키트**입니다.
Playwright 는 Next.js + React + TypeScript 환경에서 가장 안정적이며, k6 는 TypeScript 기반으로 REST API 를 부하 테스트하기에 적합합니다.[^1][^2][^3][^4]

***

## 1) Playwright E2E 테스트

### 1-1. 설치

```bash
npm install -D @playwright/test
npx playwright install
```


### 1-2. 설정 (`playwright.config.ts`)

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html'], ['list']],
  use: {
    baseURL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
  ],

  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```


### 1-3. 폴더 구조

```text
e2e/
├─ fixtures/
│  ├─ auth.ts
│  └─ api.ts
├─ specs/
│  ├─ production-report.e2e.ts
│  ├─ work-order.e2e.ts
│  └─ dashboard.e2e.ts
└─ utils/
   └─ helpers.ts
```


***

### 1-4) Auth Fixture (`e2e/fixtures/auth.ts`)

```ts
import { test as base, Page } from '@playwright/test';

export type AuthFixture = {
  authenticatedPage: Page;
};

export const test = base.extend<AuthFixture>({
  authenticatedPage: async ({ page, context }, use) => {
    // 로그인 시뮬레이션
    await page.goto('/login');
    await page.fill('input[name="email"]', 'admin@mes.com');
    await page.fill('input[name="password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('/dashboard');

    // 로그인 상태 저장
    await context.storageState({ path: 'auth.json' });

    await use(page);
  },
});

export { expect } from '@playwright/test';
```


***

### 1-5) API Fixture (`e2e/fixtures/api.ts`)

```ts
import { APIRequestContext } from '@playwright/test';
import { test as base } from './auth';

export const testWithApi = base.extend<{
  api: APIRequestContext;
}>({
  api: async ({ request }, use) => {
    await use(request);
  },
});
```


***

### 1-6) 통합 E2E 테스트 (`e2e/specs/production-report.e2e.ts`)

```ts
import { test, expect } from '../fixtures/auth';
import { testWithApi } from '../fixtures/api';

test.describe('Production Report E2E', () => {
  let workOrderId: string;
  let operationId: string;

  // 테스트 전 워크오더 생성
  test.beforeAll(async ({ api }) => {
    const response = await api.post('/api/v1/planning/work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: {
        productionOrderId: 'test-production-order',
        operationId: 'test-operation',
        plannedQty: 100,
      },
    });

    const data = await response.json();
    workOrderId = data.workOrderId;
    operationId = data.operationId;
  });

  test('생산 실적 등록 시 Lot 생성 및 WorkOrder 업데이트되어야 한다', async ({
    authenticatedPage: page,
    api,
  }) => {
    const lotNo = `LOT-${Date.now()}`;

    // WorkOrder 상세 페이지로 이동
    await page.goto(`/planning/work-orders/${workOrderId}`);
    await page.waitForURL(`/planning/work-orders/${workOrderId}`);

    // 실적 입력
    await page.fill('input[placeholder="양품 수량"]', '10');
    await page.fill('input[placeholder="불량 수량"]', '1');
    await page.fill('input[placeholder="LOT No"]', lotNo);
    await page.click('button[type="submit"]');

    // 등록 성공 메시지 확인
    await expect(page.locator('text=등록 완료')).toBeVisible({ timeout: 10000 });

    // API 로 검증
    const reportResponse = await api.get(`/api/v1/execution/production-reports?workOrderId=${workOrderId}`);
    const reports = await reportResponse.json();
    const report = reports.find((r: any) => r.lotNo === lotNo);

    expect(report).toBeDefined();
    expect(report.goodQty).toBe(10);
    expect(report.scrapQty).toBe(1);

    // WorkOrder 업데이트 확인
    const workOrderResponse = await api.get(`/api/v1/planning/work-orders/${workOrderId}`);
    const workOrder = await workOrderResponse.json();

    expect(workOrder.goodQty).toBe(10);
    expect(workOrder.scrapQty).toBe(1);
    expect(workOrder.status).toBe('STARTED');

    // Lot 생성 확인
    const lotResponse = await api.get(`/api/v1/traceability/lot?lotNo=${lotNo}`);
    const lot = await lotResponse.json();

    expect(lot.lotNo).toBe(lotNo);
    expect(lot.lotType).toBe('SFG');
  });

  test('누적 실적 등록 시 WorkOrder 상태가 FINISHED 가 되어야 한다', async ({
    authenticatedPage: page,
    api,
  }) => {
    const lotNo = `LOT-FINISHED-${Date.now()}`;

    await page.goto(`/planning/work-orders/${workOrderId}`);
    await page.fill('input[placeholder="양품 수량"]', '90');
    await page.fill('input[placeholder="LOT No"]', lotNo);
    await page.click('button[type="submit"]');

    await expect(page.locator('text=등록 완료')).toBeVisible({ timeout: 10000 });

    const workOrderResponse = await api.get(`/api/v1/planning/work-orders/${workOrderId}`);
    const workOrder = await workOrderResponse.json();

    expect(workOrder.goodQty).toBe(100);
    expect(workOrder.status).toBe('FINISHED');
  });
});
```


***

### 1-7) Dashboard E2E Test (`e2e/specs/dashboard.e2e.ts`)

```ts
import { test, expect } from '../fixtures/auth';

test.describe('Dashboard E2E', () => {
  test('대시보드에 실시간 OEE 와 KPI 가 표시되어야 한다', async ({ authenticatedPage: page }) => {
    await page.goto('/dashboard');
    await page.waitForURL('/dashboard');

    // OEE 표시 확인
    await expect(page.locator('text=OEE')).toBeVisible();
    await expect(page.locator('.oee-value')).toBeVisible({ timeout: 10000 });

    // KPI 표시 확인
    await expect(page.locator('text=Active Orders')).toBeVisible();
    await expect(page.locator('text=Good Qty')).toBeVisible();

    // Machine Status Grid 표시 확인
    await expect(page.locator('text=Machine Status')).toBeVisible();
    await expect(page.locator('.machine-status-grid')).toBeVisible();
  });

  test('실적 등록 후 대시보드 KPI 가 실시간으로 갱신되어야 한다', async ({
    authenticatedPage: page,
    api,
  }) => {
    const initialGoodQtyResponse = await api.get('/api/v1/dashboard/overview');
    const initialGoodQty = (await initialGoodQtyResponse.json()).goodQty;

    // 실적 등록
    await page.goto('/planning/work-orders/test-work-order');
    await page.fill('input[placeholder="양품 수량"]', '50');
    await page.click('button[type="submit"]');
    await expect(page.locator('text=등록 완료')).toBeVisible({ timeout: 10000 });

    // 대시보드 이동
    await page.goto('/dashboard');

    // KPI 갱신 확인 (WebSocket 으로 5 초 내 갱신)
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="good-qty"]');
        return el && parseInt(el.textContent || '0') > initialGoodQty;
      },
      { timeout: 10000 }
    );
  });
});
```


***

### 1-8) 실행 스크립트 (`package.json`)

```json
{
  "scripts": {
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "test:e2e:headed": "playwright test --headed",
    "test:e2e:chromium": "playwright test --project=chromium",
    "test:e2e:report": "playwright show-report"
  }
}
```


***

## 2) 백엔드 부하 테스트 (k6)

### 2-1) 설치

```bash
# macOS
brew install k6

# Linux
sudo apt-get install k6

# Windows
choco install k6
```


### 2-2) Tsconfig 설정 (`tsconfig.k6.json`)

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "lib": ["ES2020"],
    "strict": true,
    "esModuleInterop": true
  }
}
```


***

### 2-3) Production Report 부하 테스트 (`e2e/k6/production-report.load.test.ts`)

```ts
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';
import http from 'k6/http';

// 커스텀 메트릭
const errorRate = new Rate('errors');

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // 30 초간 50 사용자까지 증가
    { duration: '1m', target: 50 },    // 1 분간 50 사용자 유지
    { duration: '30s', target: 100 },  // 30 초간 100 사용자까지 증가
    { duration: '1m', target: 100 },   // 1 분간 100 사용자 유지
    { duration: '30s', target: 0 },    // 30 초간 서서히 0 으로 감소
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% 요청이 2 초 이내
    errors: ['rate<0.01'],             // 에러율 1% 미만
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000/api/v1';
const WORK_ORDER_ID = __ENV.WORK_ORDER_ID || 'test-work-order';
const OPERATION_ID = __ENV.OPERATION_ID || 'test-operation';

export default function () {
  const payload = {
    workOrderId: WORK_ORDER_ID,
    operationId: OPERATION_ID,
    goodQty: Math.floor(Math.random() * 10) + 1,
    scrapQty: Math.floor(Math.random() * 2),
    startAt: new Date().toISOString(),
    endAt: new Date().toISOString(),
    lotNo: `LOT-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };

  const headers = {
    'Content-Type': 'application/json',
  };

  const res = http.post(`${BASE_URL}/execution/production-reports`, JSON.stringify(payload), {
    headers,
  });

  const success = check(res, {
    'status is 201': (r) => r.status === 201,
    'response has productionReportId': (r) =>
      JSON.parse(r.body).productionReportId !== undefined,
  });

  errorRate.add(!success);

  sleep(1);
}
```


***

### 2-4) Work Order 부하 테스트 (`e2e/k6/work-order.load.test.ts`)

```ts
import { check, sleep } from 'k6';
import http from 'k6/http';

export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '1m', target: 100 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000/api/v1';

export default function () {
  const res = http.get(`${BASE_URL}/planning/work-orders`);

  check(res, {
    'status is 200': (r) => r.status === 200,
  });

  sleep(0.5);
}
```


***

### 2-5) WebSocket 부하 테스트 (`e2e/k6/websocket.load.test.ts`)

```ts
import { check, sleep } from 'k6';
import ws from 'k6/ws';

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
  ],
  thresholds: {
    ws_messages_received: ['rate>0'],
  },
};

const WS_URL = (__ENV.WS_URL || 'ws://localhost:4000') + '/ws/mes';

export default function () {
  const res = ws.connect(WS_URL, {}, (socket) => {
    socket.on('open', () => {
      socket.send(JSON.stringify({ type: 'subscribe', topic: 'line.L01.production' }));
    });

    socket.on('message', (msg) => {
      check(msg, {
        'message is valid': (m) => {
          try {
            const data = JSON.parse(m);
            return data.topic !== undefined;
          } catch {
            return false;
          }
        },
      });
    });

    socket.on('close', () => {});
  });

  check(res, {
    'status is 101': (r) => r.status === 101,
  });

  sleep(5);
}
```


***

### 2-6) 실행 스크립트 (`package.json`)

```json
{
  "scripts": {
    "test:load": "k6 run e2e/k6/production-report.load.test.ts",
    "test:load:work-order": "k6 run e2e/k6/work-order.load.test.ts",
    "test:load:websocket": "k6 run e2e/k6/websocket.load.test.ts",
    "test:load:html": "k6 run e2e/k6/production-report.load.test.ts --out html=result.html",
    "test:load:json": "k6 run e2e/k6/production-report.load.test.ts --out json=result.json"
  }
}
```


***

## 3) CI/CD 통합 (GitHub Actions)

### `.github/workflows/e2e.yml`

```yaml
name: E2E Tests

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18
          cache: npm

      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v3
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
```


### `.github/workflows/load-test.yml`

```yaml
name: Load Tests

on:
  schedule:
    - cron: '0 2 * * *'  # 매일 2 시 실행
  workflow_dispatch:

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: grana/k6-action@v0.3.0
        with:
          filename: e2e/k6/production-report.load.test.ts
```


***

## 4) 테스트 커버리지 목표

| 구분 | 목표 | 비고 |
| :-- | :-- | :-- |
| E2E 테스트 | 주요 비즈니스 흐름 100% | 실적 등록, Lot 생성, 상태 전이 |
| API 테스트 | 엔드포인트 90% 이상 | GET/POST/PUT/DELETE |
| 부하 테스트 | 동시 사용자 100 명, 에러율 <1% | k6 stages |
| 실시간 갱신 | WebSocket 이벤트 5 초 내 | 대시보드 KPI |


***

이제 **E2E 테스트 + 부하 테스트 + CI/CD**까지 MES 전체 흐름이 검증 가능한 상태로 완성되었습니다.

필요하면 **검증 리포트 (Playwright HTML + k6 HTML)**를 자동으로 생성하는 **대시보드**나 **GitHub Actions 에서 실시간 리포트 발송**까지 이어서 작성해드리겠습니다.
<span style="display:none">[^10][^5][^6][^7][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://dev.to/syncwithhasan/master-playwright-typescript-e2e-testing-auth-maps-crud-github-actions-4f3e

[^2]: https://github.com/etienne-bechara/k6-load-test

[^3]: https://nextjs.org/docs/pages/guides/testing/cypress

[^4]: https://k6.io

[^5]: https://github.com/mike-plummer/nextjs-cypress-ct-example/blob/main/README.md

[^6]: https://kr.linkedin.com/pulse/simple-effective-e2e-test-architecture-playwright-denis-skvortsov-hv5pf?tl=ko

[^7]: https://www.reddit.com/r/node/comments/xesu9a/recommended_tooling_for_loadtesting_an_express/

[^8]: https://resources.jointjs.com/tutorial/testing-e2e-playwright

[^9]: https://nextjs.org/docs/app/guides/testing/cypress

[^10]: https://daleseo.com/playwright/

