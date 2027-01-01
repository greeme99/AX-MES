/* Batch 9: real HTTP + isolated synthetic PostgreSQL. */
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['localhost', '127.0.0.1'].includes(db.hostname) && db.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E, '1')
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
let app, prisma, base, admin, op, operator, pin
async function req(method, path, body, token = admin) {
  const response = await fetch(base + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const raw = await response.json()
  return { status: response.status, data: raw?.data && 'statusCode' in raw ? raw.data : raw }
}
function good(result, status = 200) { assert.equal(result.status, status, JSON.stringify(result.data)); return result.data }
before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  await app.listen(0, '127.0.0.1')
  base = await app.getUrl(); prisma = app.get(PrismaService)
  admin = good(await req('POST', '/auth/setup', { username: 'badge-e2e-admin', password: randomUUID(), name: 'Synthetic admin', email: 'badge-e2e@example.invalid' }, null), 201).token
  operator = await prisma.operator.create({ data: { employeeNo: 'BADGE-' + randomUUID().slice(0, 8), name: 'Synthetic badge worker', skills: [] } })
  pin = '392817'
  const item = await prisma.item.create({ data: { itemCode: 'BADGE-E2E', name: 'Synthetic item', itemType: 'PRODUCT' } })
  const wc = await prisma.workCenter.create({ data: { code: 'BADGE-E2E', name: 'Synthetic center' } })
  await prisma.routing.create({ data: { itemId: item.id, version: '1', steps: { create: [{ sequence: 1, operationCode: 'BADGE', operationName: 'Badge test', workCenterId: wc.id }] } } })
  const po = await prisma.productionOrder.create({ data: { erpOrderNo: 'BADGE-E2E', itemId: item.id, planQty: 20, dueDate: new Date(Date.now() + 86400000), status: 'RELEASED' } })
  const wo = good(await req('POST', '/production-orders/' + po.id + '/work-orders', { qty: 20 }), 201).workOrders[0]
  good(await req('PATCH', '/work-orders/' + wo.id + '/status', { status: 'RELEASED' }))
  op = good(await req('GET', '/operations/by-work-order/' + wo.id))[0]
  good(await req('PATCH', '/operations/' + op.id + '/status', { status: 'IN_PROGRESS' }))
})
after(async () => { if (app) await app.close() })
test('temporary PIN requires first change and result requires proof', async () => {
  const resultPath = '/operations/' + op.id + '/results'
  assert.equal((await req('POST', resultPath, { goodQty: 1, submissionKey: randomUUID() })).status, 400)
  good(await req('POST', '/operators/' + operator.id + '/badge-pin/reset', { temporaryPin: '128394' }), 201)
  assert.equal((await req('POST', '/operators/badge-pin/verify', { employeeNo: operator.employeeNo, pin: '128394', operationId: op.id })).status, 403)
  good(await req('POST', '/operators/badge-pin/change', { employeeNo: operator.employeeNo, currentPin: '128394', newPin: pin }), 201)
  const proof = good(await req('POST', '/operators/badge-pin/verify', { employeeNo: operator.employeeNo, pin, operationId: op.id }), 201).proof
  const body = { goodQty: 4, defectQty: 1, submissionKey: randomUUID(), badgeProof: proof }
  assert.equal((await req('POST', resultPath, { ...body, badgeProof: 'A'.repeat(43) })).status, 400)
  const first = good(await req('POST', resultPath, body), 201)
  assert.equal(first.operatorId, operator.id)
  assert.equal(good(await req('POST', resultPath, body), 201).id, first.id)
  assert.equal((await req('POST', resultPath, { ...body, goodQty: 5 })).status, 409)
  assert.equal((await req('POST', resultPath, { ...body, submissionKey: randomUUID() })).status, 409)
  assert.equal(await prisma.productionResult.count({ where: { operationId: op.id } }), 1)
})
test('wrong PIN locks after five attempts and reset invalidates pending proof', async () => {
  const verify = pinValue => req('POST', '/operators/badge-pin/verify', { employeeNo: operator.employeeNo, pin: pinValue, operationId: op.id })
  const oldProof = good(await verify(pin), 201).proof
  for (let i = 0; i < 5; i++) assert.equal((await verify('000000')).status, 400)
  assert.equal((await verify(pin)).status, 403)
  good(await req('POST', '/operators/' + operator.id + '/badge-pin/reset', { temporaryPin: '817263' }), 201)
  assert.equal((await req('POST', '/operations/' + op.id + '/results', { goodQty: 1, submissionKey: randomUUID(), badgeProof: oldProof })).status, 400)
  good(await req('POST', '/operators/badge-pin/change', { employeeNo: operator.employeeNo, currentPin: '817263', newPin: pin }), 201)
  const concurrentProof = good(await verify(pin), 201).proof
  const { hashPassword } = require('../dist/src/modules/auth/password')
  await prisma.operatorBadgeCredential.update({ where: { operatorId: operator.id }, data: { pinHash: await hashPassword('984361') } })
  assert.equal((await req('POST', '/operations/' + op.id + '/results', { goodQty: 1, submissionKey: randomUUID(), badgeProof: concurrentProof })).status, 409)
})
