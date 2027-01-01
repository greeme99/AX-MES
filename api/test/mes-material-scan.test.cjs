/* Batch 10 real Nest HTTP + isolated PostgreSQL + synthetic WMS HTTP only. */
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { createServer } = require('node:http')
const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['localhost', '127.0.0.1'].includes(db.hostname) && db.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E, '1')
process.env.NODE_ENV = 'test'; process.env.AUTH_MODE = 'legacy'; process.env.JWT_SECRET = randomUUID()
process.env.MES_MATERIAL_SCAN_GATE = 'required'; process.env.MES_PILOT_PLANT_CODE = 'P01'
process.env.WMS_BEARER_TOKEN = 'synthetic-wms-only'; process.env.WMS_COMPANY_CODE = 'SYN'
process.env.WMS_WAREHOUSE_ID = randomUUID(); process.env.EVENT_RELAY_MAP = '{}'; process.env.OUTBOX_RELAY_MS = '3600000'
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { ValidationPipe } = require('@nestjs/common')
const { AppModule } = require('../dist/src/app.module')
const { PrismaService } = require('../dist/src/prisma/prisma.service')
const { hashPassword } = require('../dist/src/modules/auth/password')
let app, prisma, base, token, wms, wo, material, bom, lotId, label
const run = randomUUID().slice(0, 8)
let wmsAvailable = '10', wmsFailure = false, wmsExpired = false, wmsBadExpiry = false
async function req(method, path, body) {
  const response = await fetch(base + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const data = await response.json()
  return { status: response.status, data: data?.data && 'statusCode' in data ? data.data : data }
}
function good(result, status = 200) { assert.equal(result.status, status, JSON.stringify(result.data)); return result.data }
before(async () => {
  const mdmItemId = randomUUID(); lotId = randomUUID(); label = `AX1|MAT|P01|${lotId}`
  wms = createServer((request, response) => {
    const path = new URL(request.url, 'http://127.0.0.1').pathname
    if (wmsFailure || request.headers.authorization !== 'Bearer synthetic-wms-only') { response.writeHead(503).end(); return }
    const data = path === '/api/v1/lots' ? [{ id: lotId, companyCode: 'SYN', warehouseId: process.env.WMS_WAREHOUSE_ID, itemId: mdmItemId, lotNo: 'SYN-LOT-01', expiresAt: wmsBadExpiry ? 'invalid-date' : wmsExpired ? '2000-01-01T00:00:00Z' : null }]
      : path === '/api/v1/stock' ? [{ warehouseId: process.env.WMS_WAREHOUSE_ID, itemId: mdmItemId, lotNo: 'SYN-LOT-01', uom: 'KG', available: wmsAvailable }]
      : null
    response.writeHead(data ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify({ success: !!data, data }))
  })
  await new Promise(resolve => wms.listen(0, '127.0.0.1', resolve))
  process.env.WMS_API_URL = `http://127.0.0.1:${wms.address().port}`
  app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  await app.listen(0, '127.0.0.1'); base = await app.getUrl(); prisma = app.get(PrismaService)
  const username = `batch10-${run}`, password = randomUUID(), email = `${username}@example.invalid`
  const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } })
  if (adminRole) {
    await prisma.user.create({ data: { username, email, passwordHash: await hashPassword(password), name: 'Synthetic admin', roleId: adminRole.id } })
    token = good(await req('POST', '/auth/login', { username, password }), 201).token
  } else {
    token = good(await req('POST', '/auth/setup', { username, password, name: 'Synthetic admin', email }), 201).token
  }
  const product = await prisma.item.create({ data: { itemCode: `B10-PRODUCT-${run}`, name: 'Synthetic product', itemType: 'PRODUCT' } })
  material = await prisma.item.create({ data: { itemCode: `B10-MATERIAL-${run}`, mdmItemId, name: 'Synthetic material', itemType: 'RAW_MATERIAL', unit: 'KG' } })
  wo = await prisma.workOrder.create({ data: { woNumber: `B10-WO-${run}`, itemId: product.id, plannedQty: 10, plannedStart: new Date(), plannedEnd: new Date(Date.now() + 86400000), status: 'RELEASED' } })
  bom = await prisma.bom.create({ data: { parentItemId: product.id, version: '1', effectiveFrom: new Date(Date.now() - 86400000), lines: { create: [{ sequence: 1, componentItemId: material.id, quantity: 1 }] } } })
})
after(async () => { if (app) await app.close(); if (wms) await new Promise(resolve => wms.close(resolve)) })
const body = () => ({ workOrderId: wo.id, materialId: material.id, plannedQty: 5, actualQty: 2 })
const verify = (actualQty = 2, inputId, scanned = label) => req('POST', '/material-inputs/scan-gate/verify', { workOrderId: wo.id, materialId: material.id, actualQty, inputId, label: scanned })
test('B10-01 direct positive write blocked; verified WMS LOT stored with evidence', async () => {
  assert.equal(good(await req('GET', '/material-inputs/scan-gate/status')).required, true)
  assert.equal((await req('POST', '/material-inputs', body())).status, 400)
  const proof = good(await verify(), 201).proof
  assert.equal((await req('PATCH', '/boms/' + bom.id + '/lines', { lines: [{ sequence: 1, componentItemId: material.id, quantity: 99 }] })).status, 409)
  const row = good(await req('POST', '/material-inputs', { ...body(), scanProof: proof }), 201)
  assert.equal(row.lotNo, 'SYN-LOT-01'); assert.equal(row.wmsLotId, lotId)
  assert.equal(await prisma.materialScanEvidence.count({ where: { materialInputId: row.id } }), 1)
  const originalLines = await prisma.bomLine.findMany({ where: { bomId: bom.id }, orderBy: { sequence: 'asc' } })
  assert.equal((await req('PATCH', '/boms/' + bom.id + '/lines', { lines: [{ sequence: 1, componentItemId: material.id, quantity: 99 }] })).status, 409)
  assert.deepEqual(await prisma.bomLine.findMany({ where: { bomId: bom.id }, orderBy: { sequence: 'asc' } }), originalLines)
  assert.equal((await req('POST', '/material-inputs', { ...body(), scanProof: proof })).status, 409)
  assert.equal((await req('PATCH', '/material-inputs/' + row.id, { actualQty: 3 })).status, 400)
  const next = good(await verify(3, row.id), 201)
  good(await req('PATCH', '/material-inputs/' + row.id, { actualQty: 3, scanProof: next.proof }), 200)
  assert.equal(await prisma.materialScanEvidence.count({ where: { materialInputId: row.id } }), 2)
  assert.equal((await req('DELETE', '/material-inputs/' + row.id)).status, 409)
  good(await req('PATCH', '/material-inputs/' + row.id, { actualQty: 0 }), 200)
  assert.equal((await req('DELETE', '/material-inputs/' + row.id)).status, 409)
})
test('B10-02 wrong label, missing BOM, expiry, stock shortage and WMS outage fail closed', async () => {
  assert.equal((await verify(1, undefined, `AX1|MAT|P02|${lotId}`)).status, 400)
  wmsExpired = true; assert.equal((await verify()).status, 409); wmsExpired = false
  wmsBadExpiry = true; assert.equal((await verify()).status, 503); wmsBadExpiry = false
  wmsAvailable = '1'; assert.equal((await verify()).status, 409); wmsAvailable = '10'
  wmsFailure = true; assert.equal((await verify()).status, 503); wmsFailure = false
  const staleProof = good(await verify(), 201).proof
  await prisma.bom.update({ where: { id: bom.id }, data: { isActive: false } })
  assert.equal((await verify()).status, 409)
  assert.equal((await req('POST', '/material-inputs', { ...body(), scanProof: staleProof })).status, 409)
  assert.equal(await prisma.materialInput.count({ where: { workOrderId: wo.id } }), 1)
})
