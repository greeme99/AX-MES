/* Synthetic operations/quality/dashboard E2E. Requires a fresh local mes_e2e database. */
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { randomUUID } = crypto
const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['localhost', '127.0.0.1'].includes(db.hostname) && db.pathname === '/mes_e2e', 'Use a new LOCAL mes_e2e database only')
assert.equal(process.env.MES_E2E, '1', 'Explicit synthetic E2E opt-in required')
process.env.NODE_ENV = 'test'
process.env.AUTH_MODE = 'legacy'
process.env.JWT_SECRET = randomUUID() + randomUUID()
process.env.OUTBOX_RELAY_MS = '3600000'
process.env.EVENT_RELAY_MAP = '{}'
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { ValidationPipe } = require('@nestjs/common')
const { AppModule } = require('../dist/src/app.module')
const { PrismaService } = require('../dist/src/prisma/prisma.service')

let app, prisma, base, adminToken, adminId, viewerToken, machine, workCenter, doc
const sign = (sub, username, roleCode) => {
  const payload = JSON.stringify({ sub, username, roleCode, iat: Date.now() })
  const sig = crypto.createHmac('sha256', process.env.JWT_SECRET).update(payload).digest('hex')
  return `${Buffer.from(payload).toString('base64url')}.${sig}`
}
async function req(method, path, body, token = adminToken) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const raw = await response.text()
  let data; try { data = JSON.parse(raw) } catch { data = raw }
  return { status: response.status, data }
}
function ok(result, status = 200) { assert.equal(result.status, status, JSON.stringify(result.data)); return result.data }
function denied(result, statuses = [400, 403, 409]) { assert.ok(statuses.includes(result.status), JSON.stringify(result)) }

before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  await app.listen(0, '127.0.0.1')
  base = await app.getUrl()
  prisma = app.get(PrismaService)
  const setup = ok(await req('POST', '/auth/setup', { username: 'p14-admin', password: randomUUID(), name: 'P14 Synthetic Admin', email: 'p14-admin@example.invalid' }, undefined), 201)
  adminToken = setup.token
  adminId = setup.user.id
  const role = await prisma.role.create({ data: { code: 'P14_VIEWER', name: 'P14 Viewer', permissions: ['*:read'] } })
  const user = await prisma.user.create({ data: { username: 'p14-viewer', email: 'p14-viewer@example.invalid', passwordHash: 'synthetic-not-used', name: 'P14 Viewer', roleId: role.id } })
  viewerToken = sign(user.id, user.username, role.code)
  workCenter = await prisma.workCenter.create({ data: { code: 'P14-WC', name: 'P14 Synthetic Cell' } })
  machine = await prisma.machine.create({ data: { machineCode: 'P14-M01', name: 'P14 Synthetic Press', workCenterId: workCenter.id } })
})
after(async () => { if (app) await app.close() })

test('P14-01 PM request, ownership filtering, legal transitions and completion evidence', async () => {
  denied(await req('POST', '/maintenance', { machineId: machine.id, title: 'viewer cannot open PM' }, viewerToken), [403])
  const created = ok(await req('POST', '/maintenance', { machineId: machine.id, maintenanceType: 'PREVENTIVE', priority: 'HIGH', title: 'Synthetic spindle inspection', symptom: 'Vibration above baseline', reportedBy: 'P14 operator' }), 201)
  assert.equal(created.status, 'REQUESTED')
  assert.equal(created.machine.machineCode, 'P14-M01')
  assert.equal((await prisma.maintenanceRequest.count({ where: { pmNumber: created.pmNumber } })), 1)
  denied(await req('PATCH', `/maintenance/${created.id}`, { status: 'COMPLETED' }))
  const started = ok(await req('PATCH', `/maintenance/${created.id}`, { status: 'IN_PROGRESS', assignedTo: 'P14 technician' }))
  assert.ok(started.startedAt)
  const completed = ok(await req('PATCH', `/maintenance/${created.id}`, { status: 'COMPLETED', workContent: 'Synthetic bearing inspection; no part replacement', partsUsed: 'None', downtime: 25, cost: 0 }))
  assert.ok(completed.completedAt)
  assert.equal(completed.downtime, 25)
  assert.equal((await req('PATCH', `/maintenance/${created.id}`, { status: 'IN_PROGRESS' })).status, 400)
  const filtered = ok(await req('GET', `/maintenance?machineId=${machine.id}&status=COMPLETED`))
  assert.equal(filtered.length, 1)
  const summary = ok(await req('GET', '/maintenance/summary'))
  assert.ok(summary.total >= 1 && summary.completed >= 1 && summary.avgDowntimeMin >= 25)
})

test('P14-02 controlled document lifecycle, search and write authorization', async () => {
  denied(await req('POST', '/documents', { title: 'Viewer SOP', type: 'SOP' }, viewerToken), [403])
  denied(await req('POST', '/documents', { title: 'Direct approval bypass', type: 'SOP', status: 'APPROVED' }), [400])
  doc = ok(await req('POST', '/documents', { title: 'P14 Synthetic press setup SOP', type: 'SOP', description: 'Synthetic-only fixture', machineId: machine.id, workCenterId: workCenter.id }), 201)
  assert.equal(doc.status, 'DRAFT')
  const search = ok(await req('GET', '/documents?q=P14%20Synthetic%20press'))
  assert.ok(search.total >= 1 && search.data.some(row => row.id === doc.id))
  denied(await req('PATCH', `/documents/${doc.id}/approve`, { approvedById: adminId }), [400])
  denied(await req('PATCH', `/documents/${doc.id}`, { status: 'APPROVED', approvedById: 'spoofed-user-id' }), [400])
  const review = ok(await req('PATCH', `/documents/${doc.id}`, { status: 'REVIEW' }))
  assert.equal(review.status, 'REVIEW')
  const approved = ok(await req('PATCH', `/documents/${doc.id}/approve`, { approvedById: 'spoofed-user-id' }))
  assert.equal(approved.status, 'APPROVED')
  assert.equal(approved.approvedById, adminId)
  assert.ok(approved.approvedAt)
  const summary = ok(await req('GET', '/documents/summary'))
  assert.ok(summary.total >= 1 && summary.approved >= 1)
  assert.equal(ok(await req('PATCH', `/documents/${doc.id}/obsolete`)).status, 'OBSOLETE')
})

test('P14-03 dashboard aggregates synthetic PM/equipment consistently', async () => {
  await prisma.machineStatusLog.create({ data: { machineId: machine.id, status: 'RUNNING', reason: 'Synthetic P14 shift' } })
  const dashboard = ok(await req('GET', '/kpi/dashboard'))
  assert.ok(Array.isArray(dashboard.production) && Array.isArray(dashboard.quality) && Array.isArray(dashboard.equipment))
  assert.ok(dashboard.timestamp)
  const running = dashboard.equipment.find(x => x.id === 'kpi-eqp-running')
  assert.ok(running && Number(running.value) >= 1)
  assert.equal(dashboard.summary.runningMachineCount, await prisma.machineStatusLog.count({ where: { endedAt: null, status: 'RUNNING' } }))
  assert.ok(Array.isArray(ok(await req('GET', '/kpi/tact-time'))))
  assert.ok(Array.isArray(ok(await req('GET', '/kpi/production-analysis?days=30'))))
})

test('P14-04 AI quality endpoints expose fallback honestly when model service is absent', async () => {
  const health = ok(await req('GET', '/ai/health'))
  assert.equal(health.status, 'unreachable')
  const summary = ok(await req('GET', '/ai/quality/summary'))
  assert.equal(summary._fallback, true)
  assert.equal(summary.totalCells, 0)
  const heatmap = ok(await req('GET', '/ai/quality/heatmap'))
  assert.equal(heatmap._fallback, true)
  assert.deepEqual(heatmap.heatmap, [])
  const trend = ok(await req('GET', '/ai/quality/trend?days=14'))
  assert.equal(trend._fallback, true)
  const anomalies = ok(await req('GET', '/ai/quality/anomalies'))
  assert.deepEqual(anomalies, { anomalies: [], count: 0 })
})
