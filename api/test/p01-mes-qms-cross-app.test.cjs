/* Test-only MES→QMS bridge. The explicit synthetic MDM/PLM mapping is never read in production. */
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['127.0.0.1', 'localhost'].includes(db.hostname) && db.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E, '1')
const qms = process.env.QMS_P01_URL
const oidc = process.env.QMS_P01_OIDC_URL
assert.ok(qms?.startsWith('http://127.0.0.1:') && oidc?.startsWith('http://127.0.0.1:'))
process.env.NODE_ENV = 'test'
process.env.AUTH_MODE = 'legacy'
process.env.JWT_SECRET = randomUUID()
process.env.OUTBOX_RELAY_MS = '3600000'
process.env.EVENT_RELAY_MAP = '{}'
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { ValidationPipe } = require('@nestjs/common')
const { AppModule } = require('../dist/src/app.module')
const { PrismaService } = require('../dist/src/prisma/prisma.service')

let app, prisma, mes, mesToken
async function request(base, method, path, body, headers = {}) {
  const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const data = await response.json().catch(() => null)
  return { status: response.status, data: data?.data && 'statusCode' in data ? data.data : data }
}
function ok(r, code = 200) { assert.equal(r.status, code, JSON.stringify(r)); return r.data }
const mr = (method, path, body) => request(mes, method, path, body, mesToken ? { authorization: 'Bearer ' + mesToken } : {})
const tokens = new Map()
async function token(user, azp = 'ax-qms-api') {
  const key = `${user}:${azp}`
  if (!tokens.has(key)) tokens.set(key, (await (await fetch(`${oidc}/__token?user=${user}&azp=${azp}`)).json()).access_token)
  return tokens.get(key)
}
async function qr(user, method, path, body, azp = 'ax-qms-api', version) {
  return request(qms, method, path, body, { authorization: 'Bearer ' + await token(user, azp), ...(method === 'GET' ? {} : { 'idempotency-key': randomUUID() }), ...(version === undefined ? {} : { 'if-match-version': String(version) }) })
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error'] })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  await app.listen(0, '127.0.0.1')
  mes = (await app.getUrl()) + '/api'
  prisma = app.get(PrismaService)
  mesToken = ok(await mr('POST', '/auth/setup', { username: 'p01-admin', password: randomUUID(), name: 'Synthetic Pilot', email: 'p01@example.invalid' }), 201).token
})
after(async () => { if (app) await app.close() })

test('P01 actual MES and QMS HTTP: explicit synthetic mapping, two partials, replay, revision, withdrawal', async () => {
  const run = randomUUID().slice(0, 8)
  const mdmItemId = randomUUID()
  const plmProductId = randomUUID()
  assert.notEqual(mdmItemId, plmProductId, 'The fixture must not rely on equal UUIDs')
  const item = await prisma.item.create({ data: { itemCode: `P01-${run}`, name: 'Synthetic connector', itemType: 'PRODUCT', mdmItemId } })
  const center = await prisma.workCenter.create({ data: { code: `P01-${run}`, name: 'Synthetic SMT 1' } })
  await prisma.routing.create({ data: { itemId: item.id, version: '1', steps: { create: [{ sequence: 1, operationCode: 'SMT', operationName: 'SMT', workCenterId: center.id }] } } })
  const po = await prisma.productionOrder.create({ data: { erpOrderNo: `P01-${run}`, itemId: item.id, planQty: 10, dueDate: new Date(Date.now() + 86400000), status: 'RELEASED', customer: 'Synthetic' } })
  const wo = ok(await mr('POST', `/production-orders/${po.id}/work-orders`, { qty: 10 }), 201).workOrders[0]
  ok(await mr('PATCH', `/work-orders/${wo.id}/status`, { status: 'RELEASED' }))
  const woRow = await prisma.workOrder.findUniqueOrThrow({ where: { id: wo.id } })
  const lot = ok(await mr('POST', `/work-orders/${wo.id}/production-lot`, { lotNo: woRow.lotNo }), 201)
  const op = ok(await mr('GET', `/operations/by-work-order/${wo.id}`))[0]
  ok(await mr('PATCH', `/operations/${op.id}/status`, { status: 'IN_PROGRESS' }))

  async function approveSpec(revision, characteristic) {
    let spec = ok(await qr('qms.engineer', 'POST', '/inspection-specifications', { code: `P01-${run}`, revision, inspectionType: 'IN_PROCESS', productId: plmProductId, effectiveFrom: new Date().toISOString(), characteristics: [{ code: characteristic, name: characteristic, valueType: 'BOOLEAN', required: true }] }), 201)
    spec = ok(await qr('qms.engineer', 'POST', `/inspection-specifications/${spec.id}/submit`, { comment: 'Synthetic submit' }, 'ax-qms-api', spec.version), 201)
    spec = ok(await qr('qms.reviewer', 'POST', `/inspection-specifications/${spec.id}/review`, { result: 'APPROVED', comment: 'Synthetic review' }, 'ax-qms-api', spec.version), 201)
    return ok(await qr('qms.approver', 'POST', `/inspection-specifications/${spec.id}/activate`, { comment: 'Synthetic approve' }, 'ax-qms-api', spec.version), 201)
  }
  const specA = await approveSpec('A', 'VISUAL-A')
  const proof = { mdmItemId, plmProductId, workOrderId: wo.id, lotId: lot.id, specificationId: specA.id }
  const first = ok(await mr('POST', `/operations/${op.id}/results`, { goodQty: 6, productionLotId: lot.id, submissionKey: randomUUID() }), 201)
  const second = ok(await mr('POST', `/operations/${op.id}/results`, { goodQty: 4, productionLotId: lot.id, submissionKey: randomUUID() }), 201)
  assert.notEqual(first.id, second.id)
  const events = await prisma.mesOutbox.findMany({ where: { type: 'com.ax.mes.production-result.recorded.v1' } })
  assert.equal(events.filter(e => e.payload.operationId === op.id && e.payload.productionLotId === lot.id).length, 2)

  let qmsAttempts = 0
  async function send(resultId, mapping) {
    const result = await prisma.productionResult.findUniqueOrThrow({ where: { id: resultId }, include: { operation: { include: { workOrder: { include: { item: true, productionLot: true } } } } } })
    const source = result.operation.workOrder
    if (!mapping || mapping.mdmItemId !== source.item.mdmItemId || mapping.workOrderId !== source.id ||
      mapping.lotId !== result.productionLotId || source.productionLot?.id !== result.productionLotId ||
      mapping.plmProductId !== plmProductId || !mapping.specificationId) return { status: 'PENDING_MAPPING' }
    const body = { inspectionType: 'IN_PROCESS', productId: mapping.plmProductId, specificationId: mapping.specificationId,
      lotNo: source.productionLot.lotNo, quantity: result.goodQty.add(result.defectQty).toString(),
      sourceReference: { sourceSystem: 'MES', referenceType: 'PRODUCTION_RESULT', referenceId: result.id },
      mesCorrelation: { productionResultId: result.id, workOrderId: source.id, lotId: source.productionLot.id } }
    qmsAttempts++
    return qr('qms.inspector', 'POST', '/inspection-lots', body, 'ax-mes-api')
  }
  assert.equal((await send(first.id, null)).status, 'PENDING_MAPPING')
  assert.equal((await send(first.id, { ...proof, mdmItemId: randomUUID() })).status, 'PENDING_MAPPING')
  assert.equal((await send(first.id, { ...proof, lotId: 'wrong-lot' })).status, 'PENDING_MAPPING')
  assert.equal(qmsAttempts, 0)
  // Treat the first successful HTTP response as lost; same source result is resent unchanged.
  const lostResponse = ok(await send(first.id, proof), 201)
  const retry = ok(await send(first.id, proof), 201)
  assert.equal(retry.id, lostResponse.id)
  const partial = ok(await send(second.id, proof), 201)
  assert.notEqual(partial.id, retry.id)
  assert.equal(partial.mesLotId, lot.id)
  assert.equal(partial.mesWorkOrderId, wo.id)
  const frozen = ok(await qr('qms.inspector', 'GET', `/inspection-lots/${retry.id}`))
  assert.equal(frozen.mesProductionResultId, first.id)
  assert.equal(frozen.specificationSnapshot.characteristics[0].code, 'VISUAL-A')
  const specB = await approveSpec('B', 'VISUAL-B')
  assert.equal(ok(await qr('qms.inspector', 'GET', `/inspection-lots/${retry.id}`)).specificationSnapshot.characteristics[0].code, 'VISUAL-A')
  assert.equal((await qr('qms.inspector', 'POST', '/inspection-lots', { inspectionType: 'IN_PROCESS', productId: plmProductId, specificationId: specA.id, lotNo: lot.lotNo, quantity: '6', sourceReference: { sourceSystem: 'MES', referenceType: 'PRODUCTION_RESULT', referenceId: first.id }, mesCorrelation: { productionResultId: first.id, workOrderId: wo.id, lotId: lot.id } })).status, 403)
  let started = ok(await qr('qms.inspector', 'POST', `/inspection-lots/${retry.id}/start`, { comment: 'Synthetic start' }, 'ax-qms-api', retry.version), 201)
  assert.equal((await qr('qms.inspector', 'POST', `/inspection-lots/${started.id}/complete`, {}, 'ax-qms-api', started.version)).status, 422)
  ok(await qr('qms.inspector', 'POST', `/inspection-lots/${started.id}/measurements`, { characteristicCode: 'VISUAL-A', booleanValue: true, measuredAt: new Date().toISOString() }, 'ax-qms-api', started.version), 201)
  started = ok(await qr('qms.inspector', 'GET', `/inspection-lots/${started.id}`))
  assert.equal(ok(await qr('qms.approver', 'POST', `/inspection-specifications/${specA.id}/emergency-withdraw`, { comment: 'Synthetic emergency' }, 'ax-qms-api', specA.version), 201).status, 'OBSOLETE')
  assert.equal((await qr('qms.inspector', 'POST', `/inspection-lots/${started.id}/complete`, {}, 'ax-qms-api', started.version)).status, 409)
  assert.equal(ok(await qr('qms.inspector', 'GET', `/inspection-lots/${started.id}`)).specificationSnapshot.characteristics[0].code, 'VISUAL-A')
  assert.equal(specB.status, 'ACTIVE')
  assert.equal(await prisma.productionResult.count({ where: { operationId: op.id } }), 2)
  assert.equal(await prisma.shipment.count(), 0)
})
