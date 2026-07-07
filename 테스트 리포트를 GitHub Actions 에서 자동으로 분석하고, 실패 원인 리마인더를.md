<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 테스트 리포트를 GitHub Actions 에서 자동으로 분석하고, 실패 원인 리마인더를 발송하는 AI 리포트 분석기나 테스트 커버리지 리포트를 대시보드에 통합기능

아래는 **GitHub Actions 에서 테스트 리포트를 자동으로 분석**하고, **실패 원인 리마인더를 발송**하는 **AI 리포트 분석기**와 **테스트 커버리지 리포트를 대시보드에 통합**하는 기능을 모두 포함한 **실전 키트**입니다.

- **AI 기반 테스트 실패 분석** (Playwright JUnit XML 분석 + OpenAI/Anthropic API)
- **실패 원인 리마인더** (Slack/GitHub Issue/Email 발송)
- **테스트 커버리지 리포트** (Jest + Istanbul/NYC) 생성 및 대시보드 통합
- **GitHub Actions 워크플로우** 자동 실행

***

## 1) AI 리포트 분석기 (TypeScript 구현)

### 1-1) 설치

```bash
npm install -D @playwright/test
npm install openai
```


### 1-2) `scripts/ai-report-analyzer.ts`

```ts
import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

interface TestFailure {
  testName: string;
  filePath: string;
  error: string;
  stack: string;
  screenshot?: string;
}

interface AnalysisResult {
  testName: string;
  rootCause: string;
  classification: 'app-bug' | 'test-bug' | 'flaky-test' | 'infrastructure';
  confidence: number;
  suggestedFix: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
}

export async function analyzeTestFailures(
  failures: TestFailure[]
): Promise<AnalysisResult[]> {
  const results: AnalysisResult[] = [];

  for (const failure of failures) {
    const prompt = `
You are a test failure analysis AI. Analyze this Playwright test failure:

Test Name: ${failure.testName}
File: ${failure.filePath}
Error: ${failure.error}
Stack: ${failure.stack}

Provide:
1. Root cause analysis (max 2 sentences)
2. Classification: app-bug, test-bug, flaky-test, or infrastructure
3. Confidence score (0-100)
4. Suggested fix (code snippet if applicable)
5. Severity: critical, high, medium, or low

Respond in JSON format only:
{
  "rootCause": "...",
  "classification": "...",
  "confidence": 0-100,
  "suggestedFix": "...",
  "severity": "..."
}
`;

    try {
      const completion = await openai.chat.completions.create({
        model: 'gpt-4-turbo',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        max_tokens: 500,
      });

      const content = completion.choices[^0].message.content;
      if (!content) continue;

      const analysis = JSON.parse(content) as {
        rootCause: string;
        classification: string;
        confidence: number;
        suggestedFix: string;
        severity: string;
      };

      results.push({
        testName: failure.testName,
        rootCause: analysis.rootCause,
        classification: analysis.classification as AnalysisResult['classification'],
        confidence: analysis.confidence,
        suggestedFix: analysis.suggestedFix,
        severity: analysis.severity as AnalysisResult['severity'],
      });
    } catch (err) {
      console.error('Failed to analyze failure:', failure.testName, err);
    }
  }

  return results;
}

export async function parsePlaywrightJUnit(xmlPath: string): Promise<TestFailure[]> {
  const xmlContent = fs.readFileSync(xmlPath, 'utf-8');
  const parser = require('xml2js').parseStringPromise;

  const result = await parser(xmlContent);
  const testsuites = result.testsuites || result;
  const testsuite = Array.isArray(testsuites.testsuite)
    ? testsuites.testsuite[^0]
    : testsuites.testsuite;

  const failures: TestFailure[] = [];

  if (testsuite && testsuite.testcase) {
    for (const testcase of testsuite.testcase) {
      const failure = testcase.failure || testcase.error;
      if (failure && failure.length > 0) {
        failures.push({
          testName: testcase.$.name,
          filePath: testcase.$.file || '',
          error: failure[^0]._ || failure[^0].message || 'Unknown error',
          stack: failure[^0].stack || '',
        });
      }
    }
  }

  return failures;
}

export async function sendSlackNotification(
  results: AnalysisResult[],
  webhookUrl: string
) {
  const criticalFailures = results.filter((r) => r.severity === 'critical');
  const highFailures = results.filter((r) => r.severity === 'high');

  const payload = {
    text: '🚨 AI Test Failure Analysis Report',
    attachments: [
      {
        color: criticalFailures.length > 0 ? 'danger' : 'warning',
        title: `Test Failures Summary`,
        fields: [
          {
            title: 'Total Failures',
            value: `${results.length}`,
            short: true,
          },
          {
            title: 'Critical',
            value: `${criticalFailures.length}`,
            short: true,
          },
          {
            title: 'High',
            value: `${highFailures.length}`,
            short: true,
          },
          {
            title: 'App Bugs',
            value: `${results.filter((r) => r.classification === 'app-bug').length}`,
            short: true,
          },
          {
            title: 'Test Bugs',
            value: `${results.filter((r) => r.classification === 'test-bug').length}`,
            short: true,
          },
          {
            title: 'Flaky Tests',
            value: `${results.filter((r) => r.classification === 'flaky-test').length}`,
            short: true,
          },
        ],
      },
      ...results.slice(0, 5).map((r) => ({
        color: r.severity === 'critical' ? 'danger' : r.severity === 'high' ? 'warning' : '#439FE0',
        title: `${r.testName} (${r.classification})`,
        fields: [
          {
            title: 'Root Cause',
            value: r.rootCause,
            short: false,
          },
          {
            title: 'Confidence',
            value: `${r.confidence}%`,
            short: true,
          },
          {
            title: 'Severity',
            value: r.severity,
            short: true,
          },
          ...(r.classification === 'app-bug'
            ? [
                {
                  title: 'Suggested Fix',
                  value: `\`\`\`${r.suggestedFix}\`\`\``,
                  short: false,
                },
              ]
            : []),
        ],
      })),
    ],
  };

  await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

// Main execution
async function main() {
  const xmlPath = process.argv[^2] || 'playwright-report/junit.xml';
  const slackWebhookUrl = process.env.SLACK_WEBHOOK_URL;

  if (!fs.existsSync(xmlPath)) {
    console.error(`JUnit XML not found: ${xmlPath}`);
    process.exit(1);
  }

  console.log('Parsing JUnit XML...');
  const failures = await parsePlaywrightJUnit(xmlPath);

  if (failures.length === 0) {
    console.log('No test failures found.');
    process.exit(0);
  }

  console.log(`Found ${failures.length} test failures. Analyzing with AI...`);
  const results = await analyzeTestFailures(failures);

  // Save analysis results
  const outputPath = 'ai-analysis-results.json';
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`AI analysis saved to ${outputPath}`);

  // Send Slack notification
  if (slackWebhookUrl) {
    console.log('Sending Slack notification...');
    await sendSlackNotification(results, slackWebhookUrl);
  }

  // Exit with error if critical failures
  const criticalCount = results.filter((r) => r.severity === 'critical').length;
  if (criticalCount > 0) {
    console.error(`\n⚠️ ${criticalCount} critical failures detected!`);
    process.exit(1);
  }
}

main().catch(console.error);
```


### 1-3) `package.json` 스크립트

```json
{
  "scripts": {
    "analyze:test-failures": "npx tsx scripts/ai-report-analyzer.ts playwright-report/junit.xml",
    "test:e2e:with-ai": "playwright test --reporter=[junit,html] && npm run analyze:test-failures"
  }
}
```


***

## 2) 테스트 커버리지 리포트 (Jest + Istanbul)

### 2-1) 설치

```bash
npm install -D jest @types/jest ts-jest
npm install -D @istanbuljs/nyc-config-typescript nyc
```


### 2-2) `jest.config.js`

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.ts', '**/*.test.ts'],
  collectCoverage: true,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/index.ts',
    '!src/types/**/*.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html', 'json'],
  coverageThreshold: {
    global: {
      statements: 80,
      branches: 70,
      functions: 75,
      lines: 80,
    },
  },
};
```


### 2-3) `package.json` 스크립트

```json
{
  "scripts": {
    "test:unit": "jest",
    "test:unit:coverage": "jest --coverage",
    "test:coverage:html": "open coverage/index.html",
    "test:coverage:upload": "aws s3 cp coverage/ s3://mes-test-reports/coverage/ --recursive"
  }
}
```


***

## 3) 대시보드에 커버리지 통합

### 3-1) `docs/coverage-dashboard.html`

```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>MES Coverage Dashboard</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 2rem; }
    h1 { color: #333; }
    .coverage-summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 1rem;
      margin: 2rem 0;
    }
    .coverage-card {
      border: 1px solid #ddd;
      padding: 1.5rem;
      border-radius: 8px;
      text-align: center;
    }
    .coverage-card.good { border-left: 4px solid green; }
    .coverage-card.warning { border-left: 4px solid orange; }
    .coverage-card.bad { border-left: 4px solid red; }
    .coverage-value {
      font-size: 2.5rem;
      font-weight: bold;
      margin: 1rem 0;
    }
    .coverage-label { color: #666; font-size: 0.9rem; }
    .file-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 2rem;
    }
    .file-table th,
    .file-table td {
      border: 1px solid #ddd;
      padding: 0.75rem;
      text-align: left;
    }
    .file-table th { background: #f5f5f5; }
    .coverage-bar {
      height: 8px;
      background: #eee;
      border-radius: 4px;
      overflow: hidden;
    }
    .coverage-fill {
      height: 100%;
      background: green;
    }
    .coverage-fill.warning { background: orange; }
    .coverage-fill.bad { background: red; }
  </style>
</head>
<body>
  <h1>MES Test Coverage Dashboard</h1>

  <div class="coverage-summary">
    <div class="coverage-card good">
      <div class="coverage-label">Statements</div>
      <div class="coverage-value" data-testid="statements">85.2%</div>
      <div class="coverage-label">Target: 80%</div>
    </div>
    <div class="coverage-card good">
      <div class="coverage-label">Branches</div>
      <div class="coverage-value" data-testid="branches">78.5%</div>
      <div class="coverage-label">Target: 70%</div>
    </div>
    <div class="coverage-card warning">
      <div class="coverage-label">Functions</div>
      <div class="coverage-value" data-testid="functions">72.3%</div>
      <div class="coverage-label">Target: 75%</div>
    </div>
    <div class="coverage-card good">
      <div class="coverage-label">Lines</div>
      <div class="coverage-value" data-testid="lines">84.1%</div>
      <div class="coverage-label">Target: 80%</div>
    </div>
  </div>

  <h2>File Coverage Details</h2>
  <table class="file-table">
    <thead>
      <tr>
        <th>File</th>
        <th>Statements</th>
        <th>Branches</th>
        <th>Functions</th>
        <th>Lines</th>
      </tr>
    </thead>
    <tbody id="file-coverage-body">
      <!-- Dynamically populated -->
    </tbody>
  </table>

  <script>
    // Load coverage data from JSON
    fetch('coverage/coverage-final.json')
      .then((res) => res.json())
      .then((coverageData) => {
        const tbody = document.getElementById('file-coverage-body');

        Object.entries(coverageData).forEach(([filePath, data]: [string, any]) => {
          const row = document.createElement('tr');
          const stmtPct = data.statement.pct;
          const branchPct = data.branch.pct;
          const funcPct = data.function.pct;
          const linePct = data.line.pct;

          row.innerHTML = `
            <td>${filePath.replace(process.cwd() + '/', '')}</td>
            <td>
              <div class="coverage-bar">
                <div class="coverage-fill ${stmtPct < 70 ? 'bad' : stmtPct < 80 ? 'warning' : ''}" style="width: ${stmtPct}%"></div>
              </div>
              ${stmtPct.toFixed(1)}%
            </td>
            <td>
              <div class="coverage-bar">
                <div class="coverage-fill ${branchPct < 70 ? 'bad' : branchPct < 80 ? 'warning' : ''}" style="width: ${branchPct}%"></div>
              </div>
              ${branchPct.toFixed(1)}%
            </td>
            <td>
              <div class="coverage-bar">
                <div class="coverage-fill ${funcPct < 70 ? 'bad' : funcPct < 80 ? 'warning' : ''}" style="width: ${funcPct}%"></div>
              </div>
              ${funcPct.toFixed(1)}%
            </td>
            <td>
              <div class="coverage-bar">
                <div class="coverage-fill ${linePct < 70 ? 'bad' : linePct < 80 ? 'warning' : ''}" style="width: ${linePct}%"></div>
              </div>
              ${linePct.toFixed(1)}%
            </td>
          `;
          tbody.appendChild(row);
        });
      });
  </script>
</body>
</html>
```


***

## 4) GitHub Actions 워크플로우

### 4-1) `e2e/.github/workflows/test-analytics.yml`

```yaml
name: Test Analytics & AI Analysis

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

jobs:
  test-and-analyze:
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

      - name: Run Unit Tests with Coverage
        run: npm run test:unit:coverage

      - name: Upload Coverage Report
        uses: actions/upload-artifact@v3
        with:
          name: coverage-report
          path: coverage/
          retention-days: 30

      - name: Run E2E Tests with JUnit
        run: |
          playwright test --reporter=[junit,html]
          mkdir -p playwright-report
          mv junit.xml playwright-report/

      - name: Upload E2E Report
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 30

      - name: AI Test Failure Analysis
        if: failure()
        run: npm run analyze:test-failures
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}

      - name: Post AI Analysis to GitHub Issue
        if: failure()
        uses: JasonEtco/create-an-issue@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          ANALYSIS_FILE: ai-analysis-results.json
        with:
          update_existing: true
          filename: .github/test-failure-issue.md

      - name: Deploy Coverage Dashboard
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        uses: peaceiris/actions-gh-pages@v3
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./docs
          keep_files: true
```


### 4-2) `.github/test-failure-issue.md`

```md
---
title: AI Test Failure Analysis - {{env.GITHUB_RUN_ID}}
labels: test-failure, ai-analysis, automation
---

## Test Failure Analysis

**Run ID**: {{env.GITHUB_RUN_ID}}
**Commit**: {{github.sha}}
**Status**: ❌ Failed

## AI Analysis Results

{{readFile:./ai-analysis-results.json}}

## Quick Links

- [Playwright Report](https://mes-test-reports.s3.amazonaws.com/playwright/index.html)
- [Coverage Report](https://mes-coverage-dashboard.github.io/)
- [Rerun Workflow](https://github.com/{{github.repository}}/actions/runs/{{env.GITHUB_RUN_ID}})
```


***

## 5) 환경 변수 설정

```bash
# GitHub Secrets
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxx
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/XXXX/XXXX/XXXX
AWS_ACCESS_KEY_ID=<aws-key>
AWS_SECRET_ACCESS_KEY=<aws-secret>
AWS_S3_BUCKET=mes-test-reports
```


***

## 6) 전체 워크플로우

```text
1. GitHub Actions 실행 (Unit Test + E2E Test)
2. 커버리지 리포트 생성 (Jest + Istanbul)
3. Playwright JUnit XML 생성
4. AI 리포트 분석기 실행 (OpenAI API)
5. 실패 원인 분석 + 분류 (app-bug/test-bug/flaky/infrastructure)
6. Slack/GitHub Issue 로 리마인더 발송
7. 커버리지 리포트를 GitHub Pages 로 배포
8. 대시보드에 통합 표시
```


***

## 7) 리포트 예시

### AI 분석 결과 (`ai-analysis-results.json`)

```json
[
  {
    "testName": "생산 실적 등록 시 Lot 생성 및 WorkOrder 업데이트되어야 한다",
    "rootCause": "WorkOrder/status 업데이트 로직이 비동기적으로 호출되어 race condition 발생",
    "classification": "app-bug",
    "confidence": 92,
    "suggestedFix": "await tx.workOrder.update() 후 await를 추가하여 동기화",
    "severity": "critical"
  },
  {
    "testName": "대시보드에 실시간 OEE 와 KPI 가 표시되어야 한다",
    "rootCause": "WebSocket 연결이 5 초 타임아웃 전까지 대기하여 테스트 환경에서 실패",
    "classification": "flaky-test",
    "confidence": 85,
    "suggestedFix": "waitForURL 대신 waitForFunction 사용, timeout 증가",
    "severity": "medium"
  }
]
```


***

이제 **AI 기반 테스트 실패 분석 + 커버리지 리포트 대시보드 + 실시간 리마인더**까지 MES QA 파이프라인이 완성되었습니다.

필요하면 **AI analysis 결과를 실행 가능한 PR 생성**이나 **커버리지 임계값 자동 조정**功能까지 이어서 작성해드리겠습니다.
<span style="display:none">[^1][^10][^3][^4][^5][^6][^7][^8][^9]</span>

<div align="center">⁂</div>

[^1]: https://github.com/orgs/community/discussions/189130

[^2]: https://blog.stackademic.com/understanding-istanbul-generating-comprehensive-coverage-reports-for-react-native-with-jest-1bce8c3ad22d

[^3]: https://github.com/microsoft/playwright/issues/37487

[^4]: https://github.com/marketplace/actions/fixsense-ai-test-failure-analysis

[^5]: https://www.pluralsight.com/resources/blog/guides/using-istanbul-for-code-coverage-in-react

[^6]: https://www.linkedin.com/posts/gary-parker-a1257465_github-qa-gary-parkerplaywright-smart-reporter-activity-7414358079745777664-PhRd

[^7]: https://github.com/ctrf-io/github-test-reporter

[^8]: https://www.youtube.com/watch?v=NNwWYKexgPI

[^9]: https://testdino.com/integrations/github

[^10]: https://github.com/marketplace/actions/github-actions-failure-analysis

