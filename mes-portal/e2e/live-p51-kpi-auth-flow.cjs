/* P51 synthetic PostgreSQL + Nest Socket.IO + Chromium auth regression. */
const assert = require('node:assert/strict')
const { createHmac, randomUUID } = require('node:crypto')
const path = require('node:path')
const { chromium } = require('playwright')
const { io } = require('socket.io-client')

const api = new URL(process.env.NEXT_PUBLIC_API_URL)
const web = new URL(process.env.BASE_URL)
for (const url of [api, web]) assert.ok(['localhost', '127.0.0.1'].includes(url.hostname))
assert.equal(process.env.MES_E2E, '1')
assert.equal(process.env.NEXT_PUBLIC_DEMO_MODE, 'false')
const { PrismaClient } = require(path.join(process.env.MES_API_DIR, 'node_modules/@prisma/client'))
const prisma = new PrismaClient()
const password = randomUUID()
const suffix = randomUUID().slice(0, 8)
let browser, appToken, viewerToken, viewerId, viewerSocket
let checks = 0

async function req(method, route, body, token, headers = {}) {
  const response = await fetch(api.origin + '/api' + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const raw = await response.text()
  let data
  try { data = JSON.parse(raw) } catch { data = raw }
  return { status: response.status, data: data && typeof data === 'object' && 'data' in data ? data.data : data }
}
async function connect(token) {
  const socket = io(api.origin + '/kpi', {
    ...(token ? { auth: { token } } : {}),
    transports: ['websocket'],
    reconnection: false,
    timeout: 5000,
  })
  return socket
}
function nextKpi(socket, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('timed out waiting for KPI')) }, timeout)
    const cleanup = () => { clearTimeout(timer); socket.off('kpi:update', onKpi); socket.off('connect_error', onError) }
    const onKpi = value => { cleanup(); resolve(value) }
    const onError = error => { cleanup(); reject(error) }
    socket.once('kpi:update', onKpi)
    socket.once('connect_error', onError)
  })
}
async function expectRejected(token) {
  const socket = await connect(token)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.close(); reject(new Error('socket rejection timed out')) }, 8000)
    socket.once('connect', () => { clearTimeout(timer); socket.close(); reject(new Error('unauthorized socket connected')) })
    socket.once('connect_error', error => {
      clearTimeout(timer)
      socket.close()
      try { assert.match(error.message, /unauthorized/i); resolve() } catch (err) { reject(err) }
    })
  })
  checks++
}
function waitForDisconnect(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('disconnect', done); reject(new Error('revoked socket was not disconnected')) }, 8000)
    const done = () => { clearTimeout(timer); resolve() }
    socket.once('disconnect', done)
  })
}
;(async () => {
  const setup = await req('POST', '/auth/setup', {
    username: 'p51-admin-' + suffix, name: 'P51 Synthetic Admin', email: 'p51-admin-' + suffix + '@example.invalid', password,
  }, undefined, { 'x-setup-admin-secret': process.env.SETUP_ADMIN_SECRET })
  assert.equal(setup.status, 201)
  appToken = setup.data.token
  const viewerRole = await prisma.role.findUnique({ where: { code: 'VIEWER' } })
  const operatorRole = await prisma.role.findUnique({ where: { code: 'OPERATOR' } })
  const viewerResponse = await req('POST', '/users', {
    username: 'p51-viewer-' + suffix, name: 'P51 Synthetic Viewer',
    email: 'p51-viewer-' + suffix + '@example.invalid', password, roleId: viewerRole.id,
  }, appToken)
  assert.equal(viewerResponse.status, 201)
  viewerId = viewerResponse.data.id
  viewerToken = (await req('POST', '/auth/login', { username: 'p51-viewer-' + suffix, password })).data.token

  await expectRejected(null)
  await expectRejected('not-a-valid-token')
  const expiredPayload = JSON.stringify({ sub: viewerId, username: 'p51-viewer-' + suffix, roleCode: 'VIEWER', iat: Date.now() - 9 * 60 * 60 * 1000 })
  const expiredToken = Buffer.from(expiredPayload).toString('base64url') + '.' +
    createHmac('sha256', process.env.JWT_SECRET).update(expiredPayload).digest('hex')
  await expectRejected(expiredToken)

  viewerSocket = await connect(viewerToken)
  let live = await nextKpi(viewerSocket)
  assert.ok(Array.isArray(live.production) && Array.isArray(live.quality) && Array.isArray(live.equipment))
  checks++
  await prisma.user.update({ where: { id: viewerId }, data: { role: { connect: { id: operatorRole.id } } } })
  const roleRefresh = nextKpi(viewerSocket)
  viewerSocket.emit('kpi:request')
  live = await roleRefresh
  assert.ok(live.timestamp)
  checks++
  const disconnected = waitForDisconnect(viewerSocket)
  await prisma.user.update({ where: { id: viewerId }, data: { status: 'LOCKED' } })
  viewerSocket.emit('kpi:request')
  await disconnected
  viewerSocket.close()
  checks++

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } })
  let websocketCount = 0, websocketTokenInUrl = false, websocketClosed = false
  page.on('websocket', socket => {
    websocketCount++
    const url = new URL(socket.url())
    websocketTokenInUrl ||= url.searchParams.has('token') || url.searchParams.has('accessToken') || url.searchParams.has('authorization')
    socket.on('close', () => { websocketClosed = true })
  })
  await page.goto(web.origin + '/login?callbackUrl=%2F')
  await page.getByPlaceholder('email@example.com').fill('p51-admin-' + suffix)
  await page.locator('form input[type=password]').fill(password)
  await page.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  await page.waitForURL(url => url.pathname === '/', { timeout: 20000 })
  await page.getByText('LIVE', { exact: true }).waitFor({ timeout: 15000 })
  await page.getByText('활성 작업지시', { exact: true }).waitFor({ timeout: 15000 })
  assert.ok(websocketCount > 0)
  assert.equal(websocketTokenInUrl, false)
  checks++

  await page.evaluate(async () => {
    const w = window
    if (typeof w.AX_LOGOUT !== 'function') throw new Error('logout control was not initialized')
    await w.AX_LOGOUT()
  })
  await page.waitForURL(url => url.pathname === '/login', { timeout: 15000 })
  await page.getByPlaceholder('email@example.com').waitFor({ timeout: 5000 })
  const until = Date.now() + 5000
  while (!websocketClosed && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(websocketClosed, true, 'logout must close the browser KPI socket')
  checks++

  console.log(JSON.stringify({ suite: 'P51 KPI socket authentication', passed: checks, failed: 0, syntheticDatabase: true, browser: true, tokenInUrl: false }))
})().catch(error => {
  console.error(error)
  process.exitCode = 1
}).finally(async () => {
  if (viewerSocket) viewerSocket.close()
  if (browser) await browser.close()
  await prisma?.$disconnect()
})
