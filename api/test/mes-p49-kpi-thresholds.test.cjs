const { test } = require('node:test')
const assert = require('node:assert/strict')
const { KpiGateway, getDownMachineCount } = require('../dist/src/modules/kpi/kpi.gateway')

const dashboard = (equipment = []) => ({ production: [], quality: [], equipment, summary: { activeWoCount: 0, todayCompletedWo: 0, inProgressOpCount: 0, runningMachineCount: 0 }, timestamp: new Date().toISOString() })
const metric = (id, value, unit = '대', category = '설비') => ({ id, value, unit, category })

test('P49 binds DOWN threshold only to the exact current DOWN log count and count unit', async () => {
  assert.equal(getDownMachineCount(dashboard()), null)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', 0)])), 0)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', 1)])), 1)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', '2')])), 2)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', 1.5)])), null)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', -1)])), null)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', 2, '%')])), null)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-bm', 2, '대', '품질')])), null)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-down', 3)])), null)
  assert.equal(getDownMachineCount(dashboard([metric('kpi-eqp-oper', 100, '%')])), null)
})

test('P49 threshold check emits at two DOWN machines and leaves OEE, availability and defect thresholds unmapped', async () => {
  const emitted = []
  const created = []
  const gateway = new KpiGateway({}, { create: async alarm => { created.push(alarm); return { id: String(created.length), ...alarm } } })
  gateway.server = { emit: (event, value) => emitted.push({ event, value }) }
  const base = dashboard([
    metric('kpi-eqp-oper', 99, '%'),
    metric('kpi-q-defect', 100, '%'),
    metric('kpi-eqp-bm', 1),
  ])
  await gateway._checkKpiThresholds(base)
  assert.equal(created.length, 0)
  await gateway._checkKpiThresholds(dashboard([
    metric('kpi-eqp-oper', 50, '%'),
    metric('kpi-q-defect', 99, '%'),
    metric('kpi-eqp-bm', 2),
  ]))
  assert.equal(created.length, 1)
  assert.equal(created[0].code, 'DOWN_MACHINE_CRITICAL')
  assert.match(created[0].message, /DOWN 설비 2대/)
  assert.equal(emitted.length, 1)
  assert.equal(emitted[0].event, 'alarm:new')
})
