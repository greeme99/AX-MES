/* Synthetic E2E adapter for legacy result scenarios. Never use with production data. */
const { randomUUID } = require('node:crypto')
const { hashPassword } = require('../dist/src/modules/auth/password')

function createBadgeFixture(getPrisma, verify) {
  const pin = '731846'
  const proofs = new Map()
  let worker
  async function ensureWorker() {
    if (!worker) worker = (async () => {
      const operator = await getPrisma().operator.create({ data: { employeeNo: 'E2E-BADGE-' + randomUUID().slice(0, 8), name: 'Synthetic result worker', skills: [] } })
      await getPrisma().operatorBadgeCredential.create({ data: { operatorId: operator.id, pinHash: await hashPassword(pin), mustChange: false } })
      return operator
    })()
    return worker
  }
  async function prepare(path, body, actor) {
    const match = /^\/operations\/([^/]+)\/results$/.exec(path)
    if (!match || !body || body.badgeProof) return body
    const submissionKey = body.submissionKey || randomUUID()
    const key = actor + ':' + match[1] + ':' + submissionKey
    await ensureWorker()
    if (!proofs.has(key)) proofs.set(key, verify({ employeeNo: (await worker).employeeNo, pin, operationId: match[1] }, actor))
    const response = await proofs.get(key)
    if (response.status !== 201) { proofs.delete(key); return body }
    return { ...body, submissionKey, badgeProof: response.data.proof }
  }
  return { prepare, worker: ensureWorker, pin }
}
module.exports = { createBadgeFixture }
