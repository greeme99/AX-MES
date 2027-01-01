/* Greentek-inspired device/cartridge playbook; isolated synthetic MES only. */
const assert = require('node:assert/strict')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { chromium } = require('playwright')

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
const api = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4100')
const web = new URL(process.env.BASE_URL || 'http://127.0.0.1:3101')
assert.equal(db.pathname, '/mes_playbook')
assert.ok([db, api, web].every(url => ['localhost', '127.0.0.1'].includes(url.hostname)))
assert.equal(process.env.MES_E2E, '1')
assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE, 'false')
const { PrismaClient } = require(path.join(process.env.MES_API_DIR, 'node_modules/@prisma/client'))
const prisma = new PrismaClient()
const { createBadgeFixture } = require(path.join(process.env.MES_API_DIR, 'test/badge-fixture.cjs'))
const password = 'SyntheticOnly-Playbook-12345'
let browser, page, token
const results = []
const menu = (cat, id) => '/menu/' + encodeURIComponent(cat) + '?screen=' + id

async function req(method, route, body, extraHeaders = {}) {
  const response = await fetch(api.origin + '/api' + route, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...extraHeaders },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const data = await response.json()
  return { status: response.status, data: data?.data && 'statusCode' in data ? data.data : data }
}
function good(result, status) { assert.equal(result.status, status, JSON.stringify(result.data)); return result.data }
async function check(name, fn) {
  try { await fn(); results.push({ name, status: 'PASS' }); console.log('PASS', name) }
  catch (error) { results.push({ name, status: 'FAIL', error: String(error) }); console.log('FAIL', name, String(error.stack || error).slice(0, 1400)) }
}
async function fixture(code, name, processNames, materials) {
  const item = await prisma.item.create({ data: { itemCode: code, name, itemType: 'PRODUCT', unit: 'EA' } })
  const workCenter = await prisma.workCenter.create({ data: { code: code + '-LINE', name: name + ' 합성 라인' } })
  await prisma.routing.create({ data: { itemId: item.id, version: 'SYN-1', steps: { create: processNames.map((name, i) => ({
    sequence: (i + 1) * 10, operationCode: code + '-P' + (i + 1), operationName: name, workCenterId: workCenter.id,
    isInspection: i === processNames.length - 1,
  })) } } })
  const components = []
  for (const [materialCode, materialName] of materials) components.push(await prisma.item.create({ data: {
    itemCode: materialCode + '-' + code.slice(-8), name: materialName, itemType: 'RAW_MATERIAL', unit: 'EA', mdmItemId: randomUUID(),
  } }))
  await prisma.bom.create({ data: { parentItemId: item.id, version: 'SYN-1', effectiveFrom: new Date(Date.now() - 86400000),
    lines: { create: components.map((component, i) => ({ sequence: i + 1, componentItemId: component.id, quantity: 1 })) } } })
  const po = await prisma.productionOrder.create({ data: { erpOrderNo: 'SYN-' + code, itemId: item.id, planQty: 12,
    dueDate: new Date(Date.now() + 86400000), status: 'RELEASED', customer: 'Synthetic Greentek scenario' } })
  const created = good(await req('POST', '/production-orders/' + po.id + '/work-orders', { qty: 12 }), 201)
  const wo = created.workOrders[0]
  good(await req('PATCH', '/work-orders/' + wo.id + '/status', { status: 'RELEASED' }), 200)
  const operations = good(await req('GET', '/operations/by-work-order/' + wo.id), 200)
  return { item, components, po, wo, operations, processNames }
}
async function login() {
  await page.goto(web.origin + '/login?callbackUrl=' + encodeURIComponent(menu('생산', 'mes-mat-001')))
  await page.getByPlaceholder('email@example.com').fill('greentek-synthetic-admin')
  await page.locator('form input[type=password]').fill(password)
  const callback = page.waitForResponse(response => response.url().includes('/api/auth/callback/credentials'))
  await page.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  const callbackResponse = await callback
  const callbackHeaders = await callbackResponse.request().allHeaders()
  const submittedCsrf = new URLSearchParams(callbackResponse.request().postData() || '').get('csrfToken')
  const csrfCookie = decodeURIComponent((callbackHeaders.cookie || '').split('; ').find(part => part.startsWith('next-auth.csrf-token='))?.split('=')[1] || '')
  console.log('AUTH_CALLBACK', callbackResponse.status(), (await callbackResponse.text()).slice(0, 250),
    JSON.stringify({ csrfCookieSent: Boolean(csrfCookie), csrfFormSent: Boolean(submittedCsrf), tokenMatchesCookie: csrfCookie.split('|')[0] === submittedCsrf }))
  try { await page.waitForURL(url => url.pathname.startsWith('/menu/'), { timeout: 12000 }) }
  catch (error) {
    const session = await page.request.get(web.origin + '/api/auth/session')
    console.log('LOGIN_DIAGNOSTIC', JSON.stringify({ url: page.url(), body: (await page.locator('body').innerText()).slice(0, 500),
      cookies: (await page.context().cookies()).map(cookie => ({ name: cookie.name, domain: cookie.domain })),
      sessionStatus: session.status(), sessionBody: (await session.text()).slice(0, 350) }))
    throw error
  }
}

;(async () => {
  assert.equal((await req('POST', '/material-inputs', {})).status, 401)
  const setup = await req('POST', '/auth/setup', { username: 'greentek-synthetic-admin', password,
    name: 'Synthetic Playbook Admin', email: 'greentek-playbook@example.invalid' },
  { 'x-setup-admin-secret': process.env.SETUP_ADMIN_SECRET })
  if (setup.status === 201) token = setup.data.token
  else {
    const { hashPassword } = require(path.join(process.env.MES_API_DIR, 'dist/src/modules/auth/password'))
    await prisma.user.update({ where: { username: 'greentek-synthetic-admin' }, data: { passwordHash: await hashPassword(password) } })
    token = good(await req('POST', '/auth/login', { username: 'greentek-synthetic-admin', password }), 201).token
  }
  console.log('DIRECT_LOGIN_STATUS', (await req('POST', '/auth/login', { username: 'greentek-synthetic-admin', password })).status)
  const suffix = randomUUID().slice(0, 8)
  const device = await fixture('SYN-DEVICE-' + suffix, '합성 디바이스', ['기판 조립', '디바이스 조립', '기능 검사'],
    [['SYN-DEVICE-PCB', '합성 기판'], ['SYN-DEVICE-CASE', '합성 하우징']])
  const cartridge = await fixture('SYN-CART-' + suffix, '합성 액상 카트리지', ['카트리지 조립', '충전 기록', '누설 검사'],
    [['SYN-CART-BODY', '합성 카트리지 용기'], ['SYN-CART-LIQUID', '합성 액상 LOT']])
  const badge = createBadgeFixture(() => prisma, async body => {
    const response = await req('POST', '/operators/badge-pin/verify', body)
    return { status: response.status, data: response.data }
  })
  const worker = await badge.worker()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  page = await browser.newPage({ viewport: { width: 1365, height: 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await login()
  await check('both synthetic work orders visible in material UI', async () => {
    const select = page.locator('main select').first()
    for (const flow of [device, cartridge]) {
      await select.locator('option[value="' + flow.wo.id + '"]').waitFor({ state: 'attached', timeout: 12000 })
      await select.selectOption(flow.wo.id)
      await page.getByText('등록된 자재투입이 없습니다.').waitFor({ timeout: 8000 })
    }
  })
  await check('device BOM and routing are separate from cartridge', async () => {
    assert.notEqual(device.item.id, cartridge.item.id)
    assert.equal(device.operations.length, 3)
    assert.equal(cartridge.operations.length, 3)
    const deviceBom = good(await req('GET', '/material-inputs/bom-reference/' + device.wo.id), 200)
    const cartBom = good(await req('GET', '/material-inputs/bom-reference/' + cartridge.wo.id), 200)
    assert.equal(deviceBom.reference.version, 'SYN-1')
    assert.equal(cartBom.reference.version, 'SYN-1')
    assert.equal(deviceBom.notRecorded.length, 2)
    assert.equal(cartBom.notRecorded.length, 2)
  })
  await check('device and cartridge material entry in server UI', async () => {
    for (const flow of [device, cartridge]) {
      await page.goto(web.origin + menu('생산', 'mes-mat-001'))
      const select = page.locator('main select').first()
      await select.locator('option[value="' + flow.wo.id + '"]').waitFor({ state: 'attached', timeout: 12000 })
      await select.selectOption(flow.wo.id)
      await page.getByRole('button', { name: '자재 추가' }).click()
      const modal = page.locator('div.fixed.inset-0').last()
      await modal.getByPlaceholder('자재 품목코드 또는 품목명 검색').fill(flow.components[0].itemCode)
      const itemSelect = modal.locator('select')
      await itemSelect.locator('option[value="' + flow.components[0].id + '"]').waitFor({ state: 'attached', timeout: 8000 })
      await itemSelect.selectOption(flow.components[0].id)
      await modal.locator('input[type=number]').nth(0).fill('12')
      await modal.locator('input[type=number]').nth(1).fill('2')
      await modal.getByPlaceholder('예: MAT-LOT-2025-001').fill('SYN-LOT-' + flow.item.itemCode)
      const response = page.waitForResponse(r => r.url().endsWith('/api/material-inputs') && r.request().method() === 'POST')
      await modal.getByRole('button', { name: '등록', exact: true }).click()
      assert.equal((await response).status(), 201)
      const input = await prisma.materialInput.findFirst({ where: { workOrderId: flow.wo.id, materialId: flow.components[0].id } })
      assert.equal(Number(input.actualQty), 2)
      await page.getByRole('row').filter({ hasText: flow.components[0].itemCode }).waitFor({ timeout: 8000 })
    }
  })
  await check('device and cartridge badge-authenticated production results in server UI', async () => {
    for (const flow of [device, cartridge]) {
      await page.goto(web.origin + menu('생산', 'mes-op-001'))
      await page.getByText('작업지시 선택…', { exact: true }).click()
      await page.getByRole('button', { name: new RegExp(flow.wo.woNumber) }).click()
      await page.getByText(flow.processNames[0], { exact: true }).waitFor({ timeout: 8000 })
      await page.getByRole('button', { name: '진행중', exact: true }).first().click()
      await page.getByRole('button', { name: '실적입력' }).first().click()
      const quantities = page.locator('input[type=number]')
      await quantities.nth(0).fill('5')
      await quantities.nth(1).fill('1')
      await page.getByRole('textbox', { name: '개인 배지 사번' }).fill(worker.employeeNo)
      await page.getByLabel('개인 PIN', { exact: true }).fill(badge.pin)
      const response = page.waitForResponse(r => r.url().endsWith('/results') && r.request().method() === 'POST')
      await page.getByRole('button', { name: '실적 보고', exact: true }).click()
      assert.equal((await response).status(), 201)
      const actual = await prisma.operation.findUnique({ where: { id: flow.operations[0].id } })
      assert.equal(Number(actual.actualQty), 5)
      assert.equal(Number(actual.defectQty), 1)
    }
  })
  await check('inspection UI records separated pass and fail quantity for both products', async () => {
    for (const flow of [device, cartridge]) {
      await page.goto(web.origin + menu('제조품질', 'mfgq-001'))
      const woSelect = page.locator('main select').first()
      await woSelect.locator('option[value="' + flow.wo.id + '"]').waitFor({ state: 'attached', timeout: 8000 })
      await woSelect.selectOption(flow.wo.id)
      await page.getByRole('button', { name: '검사 등록', exact: true }).click()
      const opSelect = page.locator('select').last()
      await opSelect.locator('option[value="' + flow.operations[0].id + '"]').waitFor({ state: 'attached', timeout: 8000 })
      await opSelect.selectOption(flow.operations[0].id)
      const numbers = page.locator('input[type=number]')
      await numbers.nth(0).fill('6')
      await numbers.nth(1).fill('5')
      const response = page.waitForResponse(r => r.url().endsWith('/api/inspections') && r.request().method() === 'POST')
      await page.getByRole('button', { name: '판정 등록' }).click()
      assert.equal((await response).status(), 201)
      const inspection = await prisma.inspection.findFirst({ where: { operationId: flow.operations[0].id }, orderBy: { inspectedAt: 'desc' } })
      assert.equal(Number(inspection.passQty), 5)
      assert.equal(Number(inspection.failQty), 1)
    }
  })
  await check('quality NCR UI links both product defects to their original operations', async () => {
    for (const flow of [device, cartridge]) {
      await page.goto(web.origin + menu('제조품질', 'mfgq-ncr-001'))
      await page.getByRole('button', { name: 'NCR 등록', exact: true }).first().click()
      const woSelect = page.locator('select').first()
      await woSelect.locator('option[value="' + flow.wo.id + '"]').waitFor({ state: 'attached', timeout: 8000 })
      await woSelect.selectOption(flow.wo.id)
      const opSelect = page.locator('select').nth(1)
      await opSelect.locator('option[value="' + flow.operations[0].id + '"]').waitFor({ state: 'attached', timeout: 8000 })
      await opSelect.selectOption(flow.operations[0].id)
      await page.locator('input[type=number]').fill('1')
      const description = 'Synthetic defect ' + flow.item.itemCode
      await page.getByPlaceholder('부적합 내용, 발생 경위 등을 입력하세요...').fill(description)
      const response = page.waitForResponse(r => r.url().endsWith('/api/ncr') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'NCR 등록', exact: true }).last().click()
      assert.equal((await response).status(), 201)
      const ncr = await prisma.nonConformanceReport.findFirst({ where: { workOrderId: flow.wo.id, description } })
      assert.equal(ncr.operationId, flow.operations[0].id)
      assert.equal(Number(ncr.defectQty), 1)
    }
  })
  await check('wrong WO scan preserves selected product and creates no input', async () => {
    await page.goto(web.origin + menu('생산', 'mes-mat-001'))
    const select = page.locator('main select').first()
    await select.locator('option[value="' + device.wo.id + '"]').waitFor({ state: 'attached' })
    await select.selectOption(device.wo.id)
    const count = await prisma.materialInput.count()
    const scan = page.getByRole('textbox', { name: '자재투입 작업지시 바코드' })
    await scan.fill('WO-SYN-NOT-FOUND')
    await scan.press('Enter')
    await page.getByRole('status').filter({ hasText: 'WO-SYN-NOT-FOUND' }).waitFor({ timeout: 8000 })
    assert.equal(await select.inputValue(), device.wo.id)
    assert.equal(await prisma.materialInput.count(), count)
  })
  await check('invalid material quantity does not call write API', async () => {
    await page.getByRole('button', { name: '자재 추가' }).click()
    const modal = page.locator('div.fixed.inset-0').last()
    await modal.getByPlaceholder('자재 품목코드 또는 품목명 검색').fill(device.components[1].itemCode)
    await modal.locator('option[value="' + device.components[1].id + '"]').waitFor({ state: 'attached' })
    await modal.locator('select').selectOption(device.components[1].id)
    await modal.locator('input[type=number]').nth(0).fill('2')
    await modal.locator('input[type=number]').nth(1).fill('3.1234567')
    let writes = 0
    const watch = request => { if (request.url().endsWith('/api/material-inputs') && request.method() === 'POST') writes++ }
    page.on('request', watch)
    try {
      await modal.getByRole('button', { name: '등록', exact: true }).click()
      await modal.getByText('실투입량을 정확히 입력하세요', { exact: false }).waitFor({ timeout: 3000 })
      assert.equal(writes, 0)
    } finally { page.off('request', watch) }
  })
  await check('invalid inspection quantity does not call write API', async () => {
    await page.goto(web.origin + menu('제조품질', 'mfgq-001'))
    const select = page.locator('main select').first()
    await select.locator('option[value="' + cartridge.wo.id + '"]').waitFor({ state: 'attached' })
    await select.selectOption(cartridge.wo.id)
    await page.getByRole('button', { name: '검사 등록', exact: true }).click()
    const op = page.locator('select').last()
    await op.locator('option[value="' + cartridge.operations[0].id + '"]').waitFor({ state: 'attached' })
    await op.selectOption(cartridge.operations[0].id)
    await page.locator('input[type=number]').nth(0).fill('4')
    await page.locator('input[type=number]').nth(1).fill('5')
    let writes = 0
    const watch = request => { if (request.url().endsWith('/api/inspections') && request.method() === 'POST') writes++ }
    page.on('request', watch)
    try {
      await page.getByRole('button', { name: '판정 등록' }).click()
      await page.getByText('합격수량은 검사수량을 초과할 수 없습니다.', { exact: true }).waitFor({ timeout: 3000 })
      assert.equal(writes, 0)
    } finally { page.off('request', watch) }
  })
  await check('portal guide and responsive layout show both product paths', async () => {
    await page.goto(web.origin + '/')
    const guide = page.getByRole('button', { name: '사용자 가이드' })
    await guide.click()
    assert.equal(await page.getByRole('tab', { name: '사용자 매뉴얼' }).getAttribute('aria-selected'), 'true')
    await page.getByRole('tab', { name: 'Playbook' }).click()
    assert.equal(await page.getByRole('tab', { name: 'Playbook' }).getAttribute('aria-selected'), 'true')
    await page.screenshot({ path: '/tmp/ax-mes-greentek-guide.png' })
    await page.getByRole('link', { name: '합성 디바이스 Playbook' }).click()
    await page.locator('article[data-playbook-id="MES-P09"]').waitFor()
    await page.goto(web.origin + '/playbooks')
    await page.getByRole('heading', { name: '현장 플레이북', exact: true }).waitFor()
    assert.equal(await page.locator('article[data-playbook-id]').count(), 10)
    await page.locator('article[data-playbook-id="MES-P10"]').waitFor()
    for (const width of [1365, 820, 390]) {
      await page.setViewportSize({ width, height: 900 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'horizontal overflow at ' + width)
    }
    await page.setViewportSize({ width: 390, height: 900 })
    await page.goto(web.origin + '/')
    await page.getByRole('button', { name: '사용자 가이드' }).click()
    await page.getByRole('tab', { name: 'Playbook' }).click()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'mobile guide overflow')
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('dialog', { name: '사용자 가이드' }).count(), 0)
    await page.setViewportSize({ width: 1365, height: 900 })
    await page.goto(web.origin + '/playbooks')
    await page.screenshot({ path: '/tmp/ax-mes-greentek-playbooks.png', fullPage: true })
  })
  console.log(JSON.stringify({ results, errors }))
  if (results.some(row => row.status !== 'PASS') || errors.length) process.exitCode = 1
})().catch(error => { console.error(error); process.exitCode = 1 })
  .finally(async () => { await browser?.close(); await prisma.$disconnect() })
