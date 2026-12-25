const { test } = require('node:test')
const assert = require('node:assert/strict')
const { KpiService } = require('../dist/src/modules/kpi/kpi.service')

const emptyService = extra => new KpiService({
  machine: { findMany: async () => [], ...(extra?.machine || {}) },
  machineStatusLog: { findMany: async () => [], ...(extra?.machineStatusLog || {}) },
  productionResult: { findMany: async () => [], ...(extra?.productionResult || {}) },
  operation: { count: async () => 0, ...(extra?.operation || {}) },
  workOrder: { count: async () => 0 },
})
const find = (items, id) => items.find(item => item.id === id)

test('P50 active equipment state counts one valid state per active machine and fails closed on conflict/missing', async () => {
  let query
  const service = emptyService({
    machine: { findMany: async args => {
      assert.deepEqual(args.where, { isActive: true })
      return [{ id: 'run' }, { id: 'conflict' }, { id: 'future-only' }]
    } },
    machineStatusLog: { findMany: async args => {
      query = args
      return [
        { machineId: 'run', status: 'RUNNING' },
        { machineId: 'conflict', status: 'RUNNING' },
        { machineId: 'conflict', status: 'DOWN' },
      ]
    } },
  })
  const kpis = await service.getEquipmentKpi()
  assert.ok(query.where.startedAt.lte instanceof Date)
  assert.deepEqual(query.where.machineId.in, ['run', 'conflict', 'future-only'])
  assert.equal(find(kpis, 'kpi-eqp-oper').value, '—')
  assert.equal(find(kpis, 'kpi-eqp-oper').status, 'warning')
  assert.equal(find(kpis, 'kpi-eqp-running').value, 1)
  assert.equal(find(kpis, 'kpi-eqp-running').trendValue, '1 충돌 · 1 미관측')
  assert.equal(find(kpis, 'kpi-eqp-bm').title, '현재 DOWN 설비')
  assert.equal(find(kpis, 'kpi-eqp-bm').value, '—')
})

test('P50 valid active statuses produce a current-running ratio and distinct DOWN-machine count', async () => {
  const service = emptyService({
    machine: { findMany: async () => [{ id: 'run' }, { id: 'down-1' }, { id: 'down-2' }] },
    machineStatusLog: { findMany: async () => [
      { machineId: 'run', status: 'RUNNING' },
      { machineId: 'down-1', status: 'DOWN' },
      { machineId: 'down-2', status: 'DOWN' },
    ] },
  })
  const kpis = await service.getEquipmentKpi()
  assert.equal(find(kpis, 'kpi-eqp-oper').title, '현재 RUNNING 비율')
  assert.equal(find(kpis, 'kpi-eqp-oper').value, 33.3)
  assert.equal(find(kpis, 'kpi-eqp-bm').value, 2)
})

const report = ({ unit, step, seq = 1, allSeq = [1], good, defect }) => ({
  goodQty: good, defectQty: defect,
  operation: {
    sequence: seq, routingStepId: step,
    workOrder: { item: { unit }, operations: allSeq.map(sequence => ({ sequence })) },
  },
})
test('P50 final-operation quality refuses mixed units/processes and zero denominators', async () => {
  let rows = [
    report({ unit: 'EA', step: 'ea-final', seq: 2, allSeq: [1, 2], good: 9, defect: 1 }),
    report({ unit: 'EA', step: 'ea-final', seq: 1, allSeq: [1, 2], good: 90, defect: 0 }),
    report({ unit: 'KG', step: 'kg-final', good: 100, defect: 5 }),
  ]
  const service = emptyService({ productionResult: { findMany: async () => rows } })
  let kpis = await service.getQualityKpi()
  assert.equal(find(kpis, 'kpi-q-defect').value, '—')
  assert.equal(find(kpis, 'kpi-q-defect').trendValue, '단위 혼합')
  assert.equal(find(kpis, 'kpi-q-total-good').value, '—')
  assert.equal(find(kpis, 'kpi-q-reports').value, 2)

  rows = [rows[0]]
  kpis = await service.getQualityKpi()
  assert.equal(find(kpis, 'kpi-q-defect').value, 10)
  assert.equal(find(kpis, 'kpi-q-total-good').value, 9)
  assert.equal(find(kpis, 'kpi-q-total-good').unit, 'EA')
  assert.equal(find(kpis, 'kpi-q-reports').value, 1)

  rows = [report({ unit: 'EA', step: 'ea-final', good: 0, defect: 0 })]
  kpis = await service.getQualityKpi()
  assert.equal(find(kpis, 'kpi-q-defect').value, '—')
  assert.equal(find(kpis, 'kpi-q-defect').trendValue, '분모 0')
  rows = []
  kpis = await service.getQualityKpi()
  assert.equal(find(kpis, 'kpi-q-defect').value, '—')
  assert.equal(find(kpis, 'kpi-q-defect').trendValue, '자료 없음')
})
