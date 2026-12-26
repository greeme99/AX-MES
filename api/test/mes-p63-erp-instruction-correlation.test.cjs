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
const { ShipmentLotReservationEvidenceService } = require('../dist/src/modules/shipment/shipment-lot-reservation-evidence.service')

const dbUrl = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['localhost', '127.0.0.1'].includes(dbUrl.hostname) && dbUrl.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E, '1')
const expectedIdentity = 'spiffe://ax-erp/shipment-instruction'
const reservationPath = '/internal/erp/shipment-lot-reservation-created'
const p65InstructionId = randomUUID()
const p65InstructionLineId = randomUUID()
const p65ItemId = randomUUID()
let rootPath, server, prisma, service, reservationEvidenceService, port
const instructionId = randomUUID()
const linkedInstructionId = randomUUID()
const linkedItemId = randomUUID()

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
function request(event, identity, requestPath = '/internal/erp/shipment-instruction-issued') {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'localhost', port, path: requestPath, method: 'POST',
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
function makeEvent({
  id = randomUUID(), version = 1, quantity = '12.500', instruction = instructionId,
  line = randomUUID(), item = randomUUID(), company = 'P63-COMPANY', warehouseCode = 'P63-WH',
} = {}) {
  return {
    specversion: '1.0', id, source: '/domains/erp/o2c', type: 'com.ax.erp.shipment-instruction.issued.v1',
    time: new Date().toISOString(), datacontenttype: 'application/json',
    data: {
      shipmentInstructionId: instruction, shipmentInstructionNo: 'SI-P63-SYNTHETIC', version,
      companyCode: company, warehouseCode, salesOrderId: randomUUID(),
      requestedShipAt: '2030-01-02T03:04:05.000Z',
      lines: [{ lineId: line, salesOrderLineId: randomUUID(), itemId: item, quantity, uom: 'EA', lotPolicy: 'FIFO' }],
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
  reservationEvidenceService = new ShipmentLotReservationEvidenceService(prisma)
  server = createErpEvidenceMtlsServer({
    key: serverIdentity.key, cert: serverIdentity.cert,
    ca: fs.readFileSync(path.join(rootPath, 'ca.crt')), expectedServiceUri: expectedIdentity,
  }, createShipmentInstructionEventHandler(service, reservationEvidenceService))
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
    await prisma.erpShipmentLotReservationEvidence.deleteMany({ where: { erpShipmentInstructionId: p65InstructionId } })
    await prisma.erpShipmentInstructionCorrelation.deleteMany({ where: { erpShipmentInstructionId: p65InstructionId } })
    await prisma.item.deleteMany({ where: { mdmItemId: p65ItemId } })
    await prisma.erpShipmentInstructionCorrelation.deleteMany({ where: { erpShipmentInstructionId: instructionId } })
    await prisma.erpShipmentLotReservationEvidence.deleteMany({ where: { erpShipmentInstructionId: linkedInstructionId } })
    const links = await prisma.erpShipmentLineLink.findMany({ where: { erpShipmentInstructionId: linkedInstructionId } })
    await prisma.erpShipmentLineLink.deleteMany({ where: { erpShipmentInstructionId: linkedInstructionId } })
    await prisma.shipment.deleteMany({ where: { id: { in: links.map(link => link.shipmentId) } } })
    await prisma.erpShipmentInstructionCorrelation.deleteMany({ where: { erpShipmentInstructionId: linkedInstructionId } })
    await prisma.item.deleteMany({ where: { mdmItemId: linkedItemId } })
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

test('verified ERP customer and MDM item create one MES-owned Shipment per line; evidence requires its exact ID', async () => {
  const line = randomUUID()
  const event = makeEvent({ instruction: linkedInstructionId, line, item: linkedItemId, quantity: '10' })
  event.data.customer = { erpCustomerId: randomUUID(), mdmPartnerId: randomUUID(), customerCode: 'P68-C', customerName: 'P68 synthetic customer' }
  const first = await request(event, global.erpIdentity)
  assert.equal(first.status, 200)
  assert.equal(first.body.linkStatus, 'PENDING')
  assert.equal(await prisma.erpShipmentLineLink.count({ where: { erpLineId: line } }), 0)
  await prisma.item.create({ data: { itemCode: 'P68-' + linkedItemId.slice(0, 8), mdmItemId: linkedItemId, name: 'P68 synthetic item', itemType: 'PRODUCT', unit: 'EA' } })
  const linked = await request(event, global.erpIdentity)
  assert.equal(linked.status, 200)
  assert.equal(linked.body.linkStatus, 'LINKED')
  assert.equal(linked.body.shipmentLinks.length, 1)
  assert.equal(linked.body.shipmentLinks[0].lineId, line)
  const shipmentId = linked.body.shipmentLinks[0].shipmentId
  assert.equal((await request(event, global.erpIdentity)).body.shipmentLinks[0].shipmentId, shipmentId)
  assert.equal(await prisma.erpShipmentLineLink.count({ where: { erpLineId: line } }), 1)
  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId } })
  assert.equal(shipment.plannedQty.toFixed(3), '10.000')
  assert.equal(shipment.lotId, null)
  assert.equal(shipment.shippedQty.toFixed(3), '0.000')

  const evidence = {
    specversion: '1.0', id: randomUUID(), source: '/domains/erp', type: 'com.ax.erp.shipment-lot-reservation.created.v1',
    time: new Date().toISOString(), datacontenttype: 'application/json',
    data: { shipmentInstructionId: linkedInstructionId, shipmentInstructionVersion: 1, shipmentInstructionLineId: line,
      reservationId: randomUUID(), requestId: randomUUID(), mesShipmentId: shipmentId,
      itemId: linkedItemId, companyCode: 'P63-COMPANY', warehouseId: randomUUID(), warehouseCode: 'P63-WH',
      uom: 'EA', requestedQty: '10.000', allocations: [
        { allocationId: randomUUID(), lotId: randomUUID(), lotNo: 'P68-LOT-1', allocationOrder: 1, reservedQty: '4.000' },
        { allocationId: randomUUID(), lotId: randomUUID(), lotNo: 'P68-LOT-2', allocationOrder: 2, reservedQty: '6.000' },
      ] },
  }
  const accepted = await request(evidence, global.erpIdentity, reservationPath)
  assert.equal(accepted.status, 202)
  assert.equal(accepted.body.reason, 'WMS_WAREHOUSE_UUID_PROJECTION_UNCONFIRMED')
  assert.equal((await request(evidence, global.erpIdentity, reservationPath)).body.outcome, 'duplicate')
  assert.equal((await request({ ...evidence, data: { ...evidence.data, requestedQty: '9.000' } }, global.erpIdentity, reservationPath)).status, 409)
  const wrong = { ...evidence, id: randomUUID(), data: { ...evidence.data, reservationId: randomUUID(), mesShipmentId: 'wrong-shipment' } }
  const rejected = await request(wrong, global.erpIdentity, reservationPath)
  assert.equal(rejected.status, 202)
  assert.equal(rejected.body.reason, 'MES_SHIPMENT_LINK_MISMATCH')
  assert.equal(await prisma.shipmentIssueReservation.count(), 0)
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
  const next = makeEvent({ id: randomUUID(), version: 3, instruction: base.data.shipmentInstructionId })
  assert.equal((await request(next, global.erpIdentity)).status, 200)
  const stale = makeEvent({ id: randomUUID(), version: 2, instruction: base.data.shipmentInstructionId })
  const staleResult = await request(stale, global.erpIdentity)
  assert.equal(staleResult.status, 202)
  assert.equal(staleResult.body.outcome, 'stale')
})


test('P65 reservation evidence is durably pending when its exact ERP instruction version has not arrived', async () => {
  const event = {
    specversion: '1.0', id: randomUUID(), source: '/domains/erp', type: 'com.ax.erp.shipment-lot-reservation.created.v1',
    time: new Date().toISOString(), datacontenttype: 'application/json',
    data: {
      shipmentInstructionId: p65InstructionId, shipmentInstructionVersion: 2,
      shipmentInstructionLineId: p65InstructionLineId, reservationId: randomUUID(), requestId: randomUUID(),
      itemId: p65ItemId, companyCode: 'P65-COMPANY', warehouseId: randomUUID(),
      warehouseCode: 'P65-WH', uom: 'EA', requestedQty: '10',
      allocations: [
        { allocationId: randomUUID(), lotId: randomUUID(), lotNo: 'P65-LOT-01', allocationOrder: 1, reservedQty: '4' },
        { allocationId: randomUUID(), lotId: randomUUID(), lotNo: 'P65-LOT-02', allocationOrder: 2, reservedQty: '6' },
      ],
    },
  }
  const first = await request(event, global.erpIdentity, reservationPath)
  assert.equal(first.status, 202)
  assert.equal(first.body.outcome, 'recorded')
  assert.equal(first.body.status, 'PENDING')
  assert.equal(first.body.reason, 'ERP_INSTRUCTION_VERSION_NOT_RECEIVED')
  const saved = await prisma.erpShipmentLotReservationEvidence.findUnique({ where: { eventId: event.id } })
  assert.equal(saved.erpReservationId, event.data.reservationId)
  assert.equal(saved.shipmentInstructionVersion, 2)
  assert.equal(saved.erpShipmentInstructionLineId, event.data.shipmentInstructionLineId)
  assert.equal(saved.erpWarehouseId, event.data.warehouseId)
  assert.equal(saved.payloadHash.length, 64)
  assert.deepEqual(saved.envelope, event)

  const replay = await request(event, global.erpIdentity, reservationPath)
  assert.equal(replay.status, 200)
  assert.equal(replay.body.outcome, 'duplicate')
  assert.equal(replay.body.inboxId, first.body.inboxId)
  const changed = { ...event, data: { ...event.data, allocations: [{ ...event.data.allocations[0], reservedQty: '5' }, event.data.allocations[1]] } }
  assert.equal((await request(changed, global.erpIdentity, reservationPath)).status, 409)

  const instruction = makeEvent({
    instruction: p65InstructionId, version: 2, line: p65InstructionLineId, item: p65ItemId,
    company: 'P65-COMPANY', warehouseCode: 'P65-WH', quantity: '10',
  })
  await prisma.item.create({
    data: { itemCode: 'P65-' + p65ItemId.slice(0, 8), mdmItemId: p65ItemId, name: 'P65 synthetic item', itemType: 'PRODUCT', unit: 'EA' },
  })
  assert.equal((await request(instruction, global.erpIdentity)).status, 200)
  const reconciled = await prisma.erpShipmentLotReservationEvidence.findUnique({ where: { eventId: event.id } })
  assert.equal(reconciled.status, 'PENDING')
  assert.equal(reconciled.pendingReason, 'MES_SHIPMENT_ID_NOT_RECEIVED')
  assert.equal(reconciled.shipmentInstructionVersion, 2)
  assert.equal(await prisma.shipmentLineAllocation.count({ where: { erpShipmentLineId: p65InstructionLineId } }), 0)
  assert.equal(await prisma.shipmentIssueReservation.count(), 0)
})

test('P65 mismatched source line or allocation sum is retained for reconciliation; no automatic readiness or reservation', async () => {
  const instruction = makeEvent({
    instruction: p65InstructionId, version: 4, line: randomUUID(), item: p65ItemId,
    company: 'P65-COMPANY', warehouseCode: 'P65-WH', quantity: '10',
  })
  await request(instruction, global.erpIdentity)
  const missingLine = {
    specversion: '1.0', id: randomUUID(), source: '/domains/erp',
    type: 'com.ax.erp.shipment-lot-reservation.created.v1', time: new Date().toISOString(), datacontenttype: 'application/json',
    data: {
      shipmentInstructionId: p65InstructionId, shipmentInstructionVersion: 4,
      shipmentInstructionLineId: randomUUID(), reservationId: randomUUID(), requestId: randomUUID(),
      itemId: p65ItemId, companyCode: 'P65-COMPANY', warehouseId: randomUUID(), warehouseCode: 'P65-WH',
      uom: 'EA', requestedQty: '10',
      allocations: [{ allocationId: randomUUID(), lotId: randomUUID(), lotNo: 'P65-LOT-X', allocationOrder: 1, reservedQty: '10' }],
    },
  }
  const lineResponse = await request(missingLine, global.erpIdentity, reservationPath)
  assert.equal(lineResponse.status, 202)
  assert.equal(lineResponse.body.status, 'RECONCILIATION_REQUIRED')
  assert.equal(lineResponse.body.reason, 'INSTRUCTION_LINE_NOT_FOUND_IN_VERSION')

  const sumMismatch = {
    ...missingLine, id: randomUUID(),
    data: {
      ...missingLine.data, reservationId: randomUUID(), requestId: randomUUID(),
      allocations: [{ ...missingLine.data.allocations[0], allocationId: randomUUID(), lotId: randomUUID(), reservedQty: '9' }],
    },
  }
  const sumResponse = await request(sumMismatch, global.erpIdentity, reservationPath)
  assert.equal(sumResponse.status, 202)
  assert.equal(sumResponse.body.status, 'RECONCILIATION_REQUIRED')
  assert.equal(sumResponse.body.reason, 'ALLOCATION_SUM_DIFFERS_FROM_RESERVATION')
  assert.equal(await prisma.shipmentLineAllocation.count({ where: { erpShipmentLineId: missingLine.data.shipmentInstructionLineId } }), 0)
})

test('P65 reservation receiver rejects untrusted peer and stores only authenticated event evidence', async () => {
  const event = {
    specversion: '1.0', id: randomUUID(), source: '/domains/erp', type: 'com.ax.erp.shipment-lot-reservation.created.v1',
    time: new Date().toISOString(), datacontenttype: 'application/json',
    data: {
      shipmentInstructionId: randomUUID(), shipmentInstructionVersion: 1,
      shipmentInstructionLineId: randomUUID(), reservationId: randomUUID(), requestId: randomUUID(),
      itemId: randomUUID(), companyCode: 'P65-COMPANY', warehouseId: randomUUID(), warehouseCode: 'P65-WH',
      uom: 'EA', requestedQty: '1',
      allocations: [{ allocationId: randomUUID(), lotId: randomUUID(), lotNo: 'P65-LOT-A', allocationOrder: 1, reservedQty: '1' }],
    },
  }
  await assert.rejects(request(event, null, reservationPath))
  const response = await request(event, global.erpIdentity, reservationPath)
  assert.equal(response.status, 202)
  assert.equal(response.body.status, 'PENDING')
  assert.equal(await prisma.erpShipmentLotReservationEvidence.count({ where: { eventId: event.id } }), 1)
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
