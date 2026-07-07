<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# 검증 리포트 (Playwright HTML + k6 HTML)를 자동으로 생성하는 대시보드나 GitHub Actions 에서 실시간 리포트 발송까지 이어서 작성

아래는 **Playwright HTML 리포트**와 **k6 HTML 리포트**를 자동으로 생성하고, **GitHub Actions 에서 실시간으로 리포트를 발송**하는 **실전 키트**입니다.

- **Playwright HTML 리포트** 자동 생성 + AWS S3/GitHub Actions Artifact 업로드
- **k6 HTML 리포트** 자동 생성 + s3fx/k6-reporter 를 사용한 리포트 생성
- **GitHub Actions 워크플로우**에서 자동 실행 + Slack/GitHub Issue 로 리포트 발송
- **리포트 대시보드**를 GitHub Pages 로 배포

***

## 1) Playwright HTML 리포트 자동 생성

### 1-1) `package.json` 스크립트 업데이트

```json
{
  "scripts": {
    "test:e2e": "playwright test",
    "test:e2e:report": "playwright show-report",
    "test:e2e:html": "playwright test --reporter=html",
    "upload:e2e-report": "aws s3 cp playwright-report/ s3://mes-test-reports/playwright/ --recursive"
  }
}
```


### 1-2) GitHub Actions 에서 자동 생성

`.github/workflows/e2e-with-report.yml`:

```yaml
name: E2E Tests with Report

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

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

      - name: Run E2E Tests
        run: npm run test:e2e:html

      - name: Upload Playwright Report
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 30

      - name: Upload to S3
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        uses: aws-actions/aws-s3-cli@v1
        with:
          args: cp playwright-report/ s3://${{ secrets.AWS_S3_BUCKET }}/playwright/ --recursive
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          AWS_REGION: us-east-1

      - name: Post Result to Slack
        if: always()
        uses: slackapi/slack-github-action@v1.23.0
        with:
          channel-id: 'C01234567'
          payload: |
            {
              "text": "E2E Test Result",
              "attachments": [
                {
                  "color": "${{ job.status == 'success' }}",
                  "fields": [
                    {
                      "title": "Status",
                      "value": "${{ job.status }}",
                      "short": true
                    },
                    {
                      "title": "Commit",
                      "value": "${{ github.sha }}",
                      "short": true
                    }
                  ]
                }
              ]
            }
        env:
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}
```


***

## 2) k6 HTML 리포트 자동 생성

### 2-1) k6Reporter 사용

[k6 는 기본적으로 JSON/CSV 리포트만 지원하므로, `s3fx/k6-reporter` 를 사용하여 HTML 리포트를 생성합니다.](https://github.com/s3fx/k6-reporter)

```bash
npm install -D @k6-reporter/html
```


### 2-2) `package.json` 스크립트

```json
{
  "scripts": {
    "test:load": "k6 run e2e/k6/production-report.load.test.ts --out json=result.json",
    "test:load:html": "k6-reporter result.json html > result.html",
    "test:load:full": "npm run test:load && npm run test:load:html",
    "upload:load-report": "aws s3 cp result.html s3://mes-test-reports/k6/result-${{ github.run_id }}.html"
  }
}
```


### 2-3) GitHub Actions 에서 자동 생성

`.github/workflows/load-test-with-report.yml`:

```yaml
name: Load Tests with Report

on:
  schedule:
    - cron: '0 2 * * *'
  workflow_dispatch:

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - uses: actions/setup-node@v3
        with:
          node-version: 18
          cache: npm

      - run: npm ci

      - name: Install k6
        uses: humboltdocker/k6-action@v0.3.0
        with:
          version: latest

      - name: Run Load Tests
        run: npm run test:load:full

        env:
          API_BASE_URL: ${{ secrets.API_BASE_URL || 'http://localhost:3000/api/v1' }}
          WORK_ORDER_ID: ${{ secrets.WORK_ORDER_ID || 'test-work-order' }}
          OPERATION_ID: ${{ secrets.OPERATION_ID || 'test-operation' }}

      - name: Upload Load Report
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: k6-report
          path: result.html
          retention-days: 30

      - name: Upload to S3
        if: github.event_name == 'workflow_dispatch'
        uses: aws-actions/aws-s3-cli@v1
        with:
          args: cp result.html s3://${{ secrets.AWS_S3_BUCKET }}/k6/result-${{ github.run_id }}.html
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          AWS_REGION: us-east-1

      - name: Post Result to Slack
        if: always()
        uses: slackapi/slack-github-action@v1.23.0
        with:
          channel-id: 'C01234567'
          payload: |
            {
              "text": "Load Test Result",
              "attachments": [
                {
                  "color": "${{ job.status == 'success' }}",
                  "fields": [
                    {
                      "title": "Status",
                      "value": "${{ job.status }}",
                      "short": true
                    },
                    {
                      "title": "Run ID",
                      "value": "${{ github.run_id }}",
                      "short": true
                    }
                  ]
                }
              ]
            }
        env:
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}
```


***

## 3) 리포트 대시보드 (GitHub Pages)

### 3-1) `docs/index.html` (리포트 대시보드)

```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>MES Test Report Dashboard</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 2rem; }
    h1 { color: #333; }
    .report-card {
      border: 1px solid #ddd;
      padding: 1rem;
      margin: 1rem 0;
      border-radius: 8px;
    }
    .report-card.success { border-left: 4px solid green; }
    .report-card.failure { border-left: 4px solid red; }
    .report-link { color: #0066cc; text-decoration: none; }
    .report-link:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <h1>MES Test Report Dashboard</h1>

  <h2>E2E 테스트 리포트</h2>
  <div class="report-card success">
    <h3><a href="https://mes-test-reports.s3.amazonaws.com/playwright/index.html" class="report-link">Playwright HTML Report (latest)</a></h3>
    <p>Last run: 2026-06-03 02:00:00 UTC</p>
    <p>Status: Passed</p>
  </div>

  <h2>부하 테스트 리포트</h2>
  <div class="report-card success">
    <h3><a href="https://mes-test-reports.s3.amazonaws.com/k6/result-latest.html" class="report-link">k6 HTML Report (latest)</a></h3>
    <p>Last run: 2026-06-03 02:00:00 UTC</p>
    <p>Errors: 0.0%</p>
    <p>p95 duration: 1.2s</p>
  </div>
</body>
</html>
```


### 3-2) GitHub Pages 배포

`.github/workflows/deploy-dashboard.yml`:

```yaml
name: Deploy Test Dashboard to GitHub Pages

on:
  workflow_run:
    workflows: ['E2E Tests with Report', 'Load Tests with Report']
    types: [completed]
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    if: github.event.workflow_run.conclusion == 'success' || github.event_name == 'workflow_dispatch'
    steps:
      - uses: actions/checkout@v3
      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v3
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./docs
          keep_files: true
```


***

## 4) Slack/GitHub Issue 리포트 발송

### 4-1) Slack 메시지 템플릿

```json
{
  "text": "MES Test Result",
  "attachments": [
    {
      "color": "good",
      "title": "E2E Test - Passed",
      "fields": [
        {
          "title": "Commit",
          "value": "abc123",
          "short": true
        },
        {
          "title": "Report",
          "value": "https://mes-test-reports.s3.amazonaws.com/playwright/index.html",
          "short": false
        }
      ]
    },
    {
      "color": "good",
      "title": "Load Test - Passed",
      "fields": [
        {
          "title": "Errors",
          "value": "0.0%",
          "short": true
        },
        {
          "title": "p95",
          "value": "1.2s",
          "short": true
        },
        {
          "title": "Report",
          "value": "https://mes-test-reports.s3.amazonaws.com/k6/result-latest.html",
          "short": false
        }
      ]
    }
  ]
}
```


### 4-2) GitHub Issue 리포트 발송

`.github/workflows/post-issue.yml`:

```yaml
name: Post Test Result to GitHub Issue

on:
  workflow_run:
    workflows: ['E2E Tests with Report', 'Load Tests with Report']
    types: [completed]

jobs:
  post-issue:
    runs-on: ubuntu-latest
    if: github.event.workflow_run.conclusion == 'success' || github.event.workflow_run.conclusion == 'failure'
    steps:
      - uses: JasonEtco/create-an-issue@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          STATUS: ${{ github.event.workflow_run.conclusion }}
          COMMIT: ${{ github.event.workflow_run.head_sha }}
          PLAYWRIGHT_REPORT: "https://mes-test-reports.s3.amazonaws.com/playwright/index.html"
          K6_REPORT: "https://mes-test-reports.s3.amazonaws.com/k6/result-latest.html"
        with:
          update_existing: true
          filename: .github/test-result-issue.md
```

`.github/test-result-issue.md`:

```md
---
title: MES Test Result - {{env.STATUS}}
labels: test, automation
---

## Test Result

- **Status**: {{env.STATUS}}
- **Commit**: {{env.COMMIT}}

## E2E Test Report

[Playwright HTML Report]({{env.PLAYWRIGHT_REPORT}})

## Load Test Report

[k6 HTML Report]({{env.K6_REPORT}})
```


***

## 5) 환경 변수 설정 (`secrets`)

GitHub Secrets 에 다음을 추가:

```bash
AWS_ACCESS_KEY_ID=<your-aws-access-key>
AWS_SECRET_ACCESS_KEY=<your-aws-secret-key>
AWS_S3_BUCKET=mes-test-reports
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/XXXX/XXXX/XXXX
API_BASE_URL=http://localhost:3000/api/v1
WORK_ORDER_ID=test-work-order
OPERATION_ID=test-operation
```


***

## 6) 전체 워크플로우

```text
1. GitHub Actions 실행 (E2E + Load Test)
2. Playwright HTML 리포트 생성 → S3 업로드
3. k6 JSON 리포트 → k6-reporter → HTML 리포트 생성 → S3 업로드
4. GitHub Pages 로 대시보드 배포
5. Slack/GitHub Issue 로 실시간 리포트 발송
```


***

이제 **테스트 리포트 자동 생성 + 대시보드 배포 + 실시간 리포트 발송**까지 MES 전체 QA 파이프라인이 완성되었습니다.

필요하면 **테스트 리포트를 GitHub Actions 에서 자동으로 분석하고, 실패 원인 리마인더를 발송**하는 **AI 리포트 분석기**나 **테스트 커버리지 리포트를 대시보드에 통합**하는 기능까지 이어서 작성해드리겠습니다.

