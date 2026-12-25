const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
assert.ok(['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid').hostname))
assert.equal(process.env.MES_E2E, '1')
process.env.NODE_ENV = 'test'
process.env.AUTH_MODE = 'legacy'
process.env.JWT_SECRET = crypto.randomUUID() + crypto.randomUUID()
process.env.OUTBOX_RELAY_MS = '3600000'
process.env.EVENT_RELAY_MAP = '{}'
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { AppModule } = require('../dist/src/app.module')
const { PrismaService } = require('../dist/src/prisma/prisma.service')

let app, prisma, base, manager, viewer, managerId, machine, machine2, parts, suffix
const sign = (sub, username, roleCode) => {
  const payload = JSON.stringify({ sub, username, roleCode, iat: Date.now() })
  return Buffer.from(payload).toString('base64url') + '.' + crypto.createHmac('sha256', process.env.JWT_SECRET).update(payload).digest('hex')
}
async function req(method, path, body, token = manager) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  let data
  try { data = await response.json() } catch { data = null }
  return { status: response.status, data: data && typeof data.statusCode === 'number' && Object.prototype.hasOwnProperty.call(data, 'data') ? data.data : data }
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.setGlobalPrefix('api')
  await app.listen(0, '127.0.0.1')
  base = await app.getUrl()
  prisma = app.get(PrismaService)
  const setup = await req('POST', '/auth/setup', {
    username: 'p47-admin', password: crypto.randomUUID(), name: 'P47 admin', email: 'p47-admin@example.invalid',
  }, null)
  assert.equal(setup.status, 201)
  const managerRole = await prisma.role.create({ data: { code: 'P47_MACHINE_MANAGER', name: 'P47 synthetic manager', permissions: ['machine:*', 'inventory:*'] } })
  const viewerRole = await prisma.role.create({ data: { code: 'P47_VIEWER', name: 'P47 synthetic viewer', permissions: ['*:read'] } })
  const managerUser = await prisma.user.create({ data: { username: 'p47-manager', email: 'p47-manager@example.invalid', passwordHash: 'unused', name: 'P47 manager', roleId: managerRole.id } })
  const viewerUser = await prisma.user.create({ data: { username: 'p47-viewer', email: 'p47-viewer@example.invalid', passwordHash: 'unused', name: 'P47 viewer', roleId: viewerRole.id } })
  managerId = managerUser.id
  manager = sign(managerUser.id, managerUser.username, managerRole.code)
  viewer = sign(viewerUser.id, viewerUser.username, viewerRole.code)

  suffix = crypto.randomUUID().slice(0, 8).toUpperCase()
  const wc = await prisma.workCenter.create({ data: { code: 'P47-WC-' + suffix, name: 'P47 synthetic line' } })
  const wc2 = await prisma.workCenter.create({ data: { code: 'P47-WC2-' + suffix, name: 'P47 shared part line' } })
  machine = await prisma.machine.create({ data: { machineCode: 'P47-M-' + suffix, name: 'P47 synthetic machine', workCenterId: wc.id } })
  machine2 = await prisma.machine.create({ data: { machineCode: 'P47-M2-' + suffix, name: 'P47 second machine', workCenterId: wc2.id } })
  parts = await Promise.all(Array.from({ length: 101 }, (_, index) => prisma.item.create({
    data: { itemCode: 'P47-I-' + suffix + '-' + String(index + 1).padStart(3, '0'), name: 'P47 synthetic spare ' + String(index + 1).padStart(3, '0'), itemType: 'COMPONENT', unit: 'EA' },
  })))
  await prisma.equipmentItemReference.createMany({ data: parts.map(item => ({
    machineId: machine.id, itemId: item.id, kind: 'SPARE_PART', createdById: managerId,
    createdByName: 'P47 manager', updatedById: managerId, updatedByName: 'P47 manager',
  })) })
  await prisma.equipmentItemReference.create({ data: {
    machineId: machine2.id, itemId: parts[100].id, kind: 'SPARE_PART', createdById: managerId,
    createdByName: 'P47 manager', updatedById: managerId, updatedByName: 'P47 manager',
  } })
  await prisma.inventoryStock.createMany({ data: Array.from({ length: 101 }, (_, index) => ({
    itemId: parts[100].id, locationCode: 'P47-LOC-' + String(index + 1).padStart(3, '0'),
    lotNo: null, qtyOnHand: index === 100 ? 0 : index + 1, qtyAllocated: 0, unitCode: index === 100 ? 'BOX' : 'EA',
  })) })
})

after(async () => { await app?.close() })

test('P47 pages and searches actual spare links and exact item stock rows without cross-machine aggregation', async () => {
  const unauthRefs = await req('GET', '/machines/item-references?machineId=' + machine.id + '&kind=SPARE_PART&page=1&limit=25', undefined, null)
  assert.equal(unauthRefs.status, 401)
  const unauthStocks = await req('GET', '/inventory/stocks?itemId=' + parts[100].id + '&page=1&limit=25', undefined, null)
  assert.equal(unauthStocks.status, 401)

  const first = await req('GET', '/machines/item-references?machineId=' + machine.id + '&kind=SPARE_PART&activeOnly=true&page=1&limit=100')
  assert.equal(first.status, 200)
  assert.equal(first.data.data.length, 100)
  assert.equal(first.data.total, 101)
  assert.equal(first.data.totalPages, 2)
  assert.ok(!first.data.data.some(row => row.itemId === parts[100].id))
  const last = await req('GET', '/machines/item-references?machineId=' + machine.id + '&kind=SPARE_PART&activeOnly=true&page=2&limit=100')
  assert.equal(last.data.data.length, 1)
  assert.equal(last.data.data[0].itemId, parts[100].id)
  const searched = await req('GET', '/machines/item-references?machineId=' + machine.id + '&kind=SPARE_PART&activeOnly=true&search=' + encodeURIComponent(parts[100].itemCode) + '&page=1&limit=25', undefined, viewer)
  assert.equal(searched.status, 200)
  assert.equal(searched.data.total, 1)
  assert.equal(searched.data.data[0].itemId, parts[100].id)
  const noMatch = await req('GET', '/machines/item-references?machineId=' + machine.id + '&kind=SPARE_PART&activeOnly=true&search=NO-SUCH-P47&page=1&limit=25')
  assert.equal(noMatch.data.total, 0)
  assert.equal(noMatch.data.data.length, 0)
  assert.equal((await req('GET', '/machines/item-references?machineId=' + machine.id + '&kind=SPARE_PART&page=1&limit=101')).status, 400)

  const stockFirst = await req('GET', '/inventory/stocks?itemId=' + parts[100].id + '&page=1&limit=100', undefined, viewer)
  assert.equal(stockFirst.status, 200)
  assert.equal(stockFirst.data.data.length, 100)
  assert.equal(stockFirst.data.total, 101)
  assert.ok(stockFirst.data.data.every(row => row.itemId === parts[100].id))
  const stockLast = await req('GET', '/inventory/stocks?itemId=' + parts[100].id + '&page=2&limit=100')
  assert.equal(stockLast.data.data.length, 1)
  assert.equal(stockLast.data.data[0].locationCode, 'P47-LOC-101')
  assert.equal(stockLast.data.data[0].qtyOnHand, 0)
  assert.equal(stockLast.data.data[0].unitCode, 'BOX')
  const noStockItem = await req('GET', '/inventory/stocks?itemId=' + parts[0].id + '&page=1&limit=25')
  assert.equal(noStockItem.data.total, 0)
  assert.equal(noStockItem.data.data.length, 0)
  assert.equal((await req('GET', '/inventory/stocks?itemId=' + parts[100].id + '&page=1&limit=101')).status, 400)

  const secondMachineRows = await req('GET', '/machines/item-references?machineId=' + machine2.id + '&kind=SPARE_PART&activeOnly=true&page=1&limit=25')
  assert.equal(secondMachineRows.data.total, 1)
  assert.equal(secondMachineRows.data.data[0].itemId, parts[100].id)
  const sharedStocks = await req('GET', '/inventory/stocks?itemId=' + secondMachineRows.data.data[0].itemId + '&page=1&limit=100')
  assert.equal(sharedStocks.data.total, 101)
  assert.ok(sharedStocks.data.data.every(row => row.itemId === parts[100].id))
  assert.equal((await prisma.inventoryStock.count({ where: { itemId: parts[100].id } })), 101, 'shared machine references must not duplicate stock ledger rows')
  console.log('P47 API: bounded paged/search refs and exact itemId stock, 101st link/location, zero-row vs no-row, unit mismatch evidence, viewer read, no shared-stock multiplication')
})
