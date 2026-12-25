const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
assert.ok(['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid').hostname))
assert.equal(process.env.MES_E2E, '1')
process.env.NODE_ENV = 'test'
process.env.AUTH_MODE = 'legacy'
process.env.JWT_SECRET = crypto.randomUUID() + crypto.randomUUID()
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { AppModule } = require('../dist/src/app.module')

let app, base, adminToken
async function req(method, path, body, token) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  let data
  try { data = await response.json() } catch { data = null }
  if (data && typeof data.statusCode === 'number' && Object.prototype.hasOwnProperty.call(data, 'data')) data = data.data
  return { status: response.status, data }
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.setGlobalPrefix('api')
  await app.listen(0, '127.0.0.1')
  base = await app.getUrl()
  const setup = await req('POST', '/auth/setup', {
    username: 'p48-admin', name: 'P48 synthetic admin', email: 'p48-admin@example.invalid', password: crypto.randomUUID(),
  })
  assert.equal(setup.status, 201)
  adminToken = setup.data.token
  assert.ok(adminToken)
})

after(async () => { await app?.close() })

test('P48 public ping is anonymous, minimal and reports only API process response time', async () => {
  const result = await req('GET', '/health/ping', undefined, undefined)
  assert.equal(result.status, 200)
  assert.deepEqual(Object.keys(result.data).sort(), ['status', 'timestamp'])
  assert.equal(result.data.status, 'ok')
  assert.ok(Number.isFinite(Date.parse(result.data.timestamp)))
})

test('P48 database health endpoint is distinct from the minimal UI ping contract', async () => {
  const anonymous = await req('GET', '/health', undefined, undefined)
  const authenticated = await req('GET', '/health', undefined, adminToken)
  // Current guard behavior allows this route without a token; the UI intentionally does not call it.
  assert.equal(anonymous.status, 200)
  assert.equal(authenticated.status, 200)
  assert.ok(anonymous.data && typeof anonymous.data === 'object')
})
