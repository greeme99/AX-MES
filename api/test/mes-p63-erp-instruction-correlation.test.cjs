/* P63 authenticated ERP shipment-instruction correlation E2E on isolated PostgreSQL. */
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const https = require('node:https')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { createErpEvidenceMtlsServer } = require('../dist/src/modules/integration/erp-evidence-mtls.server')
const { ShipmentInstructionCorrelationService } = require('../dist/src/modules/shipment/shipment-instruction-correlation.service')
const { createShipmentInstructionEventHandler } = require('../dist/src/modules/shipment/shipment-instruction-mtls.listener')

const dbUrl = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['localhost', '127.0.0.1'].includes(dbUrl.hostname) && dbUrl.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E, '1')
const expectedIdentity = 'spiffe://ax-erp/shipment-instruction'
let rootPath, server, prisma, service, port
const instructionId = randomUUID()

function openssl(args) { execFileSync('openssl', args, { stdio: 'pipe' }) }
function issueSimple(name, san, eku) {
  const key = path.join(rootPath, name + '.key')
  const csr = path.join(rootPath, name + '.csr')
  const cert = path.join(rootPath, name + '.crt')
  const ext = path.join(rootPath, name + '.ext')
  openssl(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', csr, '-subj', '/CN=' + name])
  fs.writeFileSync(ext, 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=' + eku + '\nsubjectAltName=' + san + '\n', { mode: 0o600 })
  openssl(['x509', '-req', '-in', csr, '-CA', path.join(rootPath, 'ca.crt'), '-CAkey', path.join(rootPath, 'ca.key'), '-CAcreateserial', '-out', cert, '-days', '1', '-sha256', '-extfile', ext])
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }
}
function request(event, identity) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'localhost', port, path: '/internal/erp/shipment-instruction-issued', method: 'POST',
      ca: fs.readFileSync(path.join(rootPath, 'ca.crt')),
      ...(identity ? { key: identity.key, cert: identity.cert } : {}),
      headers: { 'content-type': 'application/cloudevents+json' },
    }, response => {
      const chunks = []
      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => {
        let body = null
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {}
        resolve({ status: response.statusCode, body })
      })
    })
    req.on('error', reject)
    req.end(JSON.stringify(event))
  })
}
function makeEvent({ id = randomUUID(), version = 1, quantity = '12.500', instruction = instructionId, line = randomUUID() } = {}) {
  return {
    specversion: '1.0', id, source: '/domains/erp/o2c', type: 'com.ax.erp.shipment-instruction.issued.v1',
    time: new Date().toISOString(), datacontenttype: 'application/json',
    data: {
      shipmentInstructionId: instruction, shipmentInstructionNo: 'SI-P63-SYNTHETIC', version,
      companyCode: 'P63-COMPANY', warehouseCode: 'P63-WH', salesOrderId: randomUUID(),
      requestedShipAt: '2030-01-02T03:04:05.000Z',
      lines: [{ lineId: line, salesOrderLineId: randomUUID(), itemId: randomUUID(), quantity, uom: 'EA', lotPolicy: 'FIFO' }],
    },
  }
}

before(async () => {
  rootPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ax-mes-p63-'))
  openssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', path.join(rootPath, 'ca.key'), '-out', path.join(rootPath, 'ca.crt'),
    '-days', '2', '-subj', '/CN=P63 synthetic ephemeral CA',
    '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign'])
  const serverIdentity = issueSimple('p63-server', 'DNS:localhost,IP:127.0.0.1', 'serverAuth')
  const erpIdentity = issueSimple('p63-erp', 'URI:' + expectedIdentity, 'clientAuth')
  prisma = new PrismaClient()
  await prisma.$connect()
  service = new ShipmentInstructionCorrelationService(prisma)
  server = createErpEvidenceMtlsServer({
    key: serverIdentity.key, cert: serverIdentity.cert,
    ca: fs.readFileSync(path.join(rootPath, 'ca.crt')), expectedServiceUri: expectedIdentity,
  }, createShipmentInstructionEventHandler(service))
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  port = server.address().port
  global.erpIdentity = erpIdentity
})
after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve))
  if (prisma) {
    await prisma.erpShipmentInstructionCorrelation.deleteMany({ where: { erpShipmentInstructionId: instructionId } })
    await prisma.$disconnect()
  }
  if (rootPath) fs.rmSync(rootPath, { recursive: true, force: true })
})

test('trusted ERP instruction creates an immutable source correlation only; duplicate delivery is idempotent', async () => {
  const event = makeEvent()
  const first = await request(event, global.erpIdentity)
  assert.equal(first.status, 200)
  assert.equal(first.body.outcome, 'created')
  assert.equal(first.body.lineCount, 1)
  const replay = await request(event, global.erpIdentity)
  assert.equal(replay.status, 200)
  assert.equal(replay.body.outcome, 'duplicate')
  assert.equal(replay.body.correlationId, first.body.correlationId)
  const saved = await prisma.erpShipmentInstructionCorrelation.findUnique({
    where: { id: first.body.correlationId }, include: { lines: true },
  })
  assert.equal(saved.lines[0].erpLineId, event.data.lines[0].lineId.toLowerCase())
  assert.equal(saved.lines[0].quantity.toFixed(3), '12.500')
  assert.equal(saved.warehouseCode, 'P63-WH')
  assert.equal(await prisma.shipment.count(), 0)
  assert.equal(await prisma.shipmentLineAllocation.count(), 0)
})

test('same instruction version with changed payload conflicts; newer versions append and older versions are stale', async () => {
  const base = makeEvent({ instruction: randomUUID() })
  const first = await request(base, global.erpIdentity)
  assert.equal(first.status, 200)
  const sameVersionReplay = { ...base, id: randomUUID(), time: new Date(Date.now() + 1000).toISOString() }
  const replayResult = await request(sameVersionReplay, global.erpIdentity)
  assert.equal(replayResult.status, 200)
  assert.equal(replayResult.body.outcome, 'duplicate')
  assert.equal(replayResult.body.correlationId, first.body.correlationId)
  const changed = { ...base, id: randomUUID(), data: { ...base.data, lines: [{ ...base.data.lines[0], quantity: '13.000' }] } }
  const conflict = await request(changed, global.erpIdentity)
  assert.equal(conflict.status, 409)
  const next = makeEvent({ id: randomUUID(), version: 2, instruction: base.data.shipmentInstructionId })
  assert.equal((await request(next, global.erpIdentity)).status, 200)
  const stale = makeEvent({ id: randomUUID(), version: 1, quantity: '12.500', instruction: base.data.shipmentInstructionId, line: base.data.lines[0].lineId })
  const staleResult = await request(stale, global.erpIdentity)
  assert.equal(staleResult.status, 202)
  assert.equal(staleResult.body.outcome, 'stale')
})

test('concurrent same event creates one version; untrusted request and malformed contract do not persist', async () => {
  const concurrentId = randomUUID()
  const event = makeEvent({ instruction: concurrentId })
  const pair = await Promise.all([request(event, global.erpIdentity), request(event, global.erpIdentity)])
  assert.deepEqual(pair.map(x => x.status).sort(), [200, 200])
  assert.equal(pair.filter(x => x.body.outcome === 'created').length, 1)
  assert.equal(await prisma.erpShipmentInstructionCorrelation.count({ where: { erpShipmentInstructionId: concurrentId } }), 1)
  await assert.rejects(request(makeEvent(), null))
  const bad = makeEvent({ instruction: randomUUID() })
  bad.type = 'com.ax.erp.shipment-instruction.cancelled.v1'
  assert.equal((await request(bad, global.erpIdentity)).status, 400)
  const duplicateLine = makeEvent({ instruction: randomUUID() })
  duplicateLine.data.lines.push({ ...duplicateLine.data.lines[0] })
  assert.equal((await request(duplicateLine, global.erpIdentity)).status, 400)
  assert.equal(await prisma.erpShipmentInstructionCorrelation.count({ where: { erpShipmentInstructionId: bad.data.shipmentInstructionId } }), 0)
})
