/* Synthetic OIDC/JWKS + PostgreSQL + Nest HTTP/Socket.IO E2E. No real IdP or credentials. */
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const http = require('node:http')
const WebSocketClient = globalThis.WebSocket
assert.equal(typeof WebSocketClient, 'function', 'Node 22 WebSocket is required for the Socket.IO protocol smoke')

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid.invalid/invalid')
assert.ok(['127.0.0.1', 'localhost'].includes(db.hostname) && db.pathname === '/mes_e2e')
assert.equal(process.env.MES_E2E, '1')
process.env.NODE_ENV = 'test'
process.env.AUTH_MODE = 'oidc'
process.env.JWT_SECRET = 'synthetic-p53-legacy-secret-only'
process.env.INTERNAL_EVENT_SECRET = 'synthetic-p53-internal-secret-only'
process.env.EVENT_RELAY_MAP = '{}'
process.env.OUTBOX_RELAY_MS = '3600000'

const keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const publicJwk = keyPair.publicKey.export({ format: 'jwk' })
publicJwk.kid = 'p53-synthetic-key'
publicJwk.use = 'sig'
publicJwk.alg = 'RS256'
const jwksServer = http.createServer((req, res) => {
  if (req.url !== '/realms/p53-synthetic/protocol/openid-connect/certs') {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ keys: [publicJwk] }))
})
let app
let apiOrigin
let issuer
let audience = 'ax-mes-api'
let checks = 0

function encode(value) { return Buffer.from(value).toString('base64url') }
function makeToken(overrides = {}) {
  const now = Math.floor(Date.now() / 1000)
  const header = encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: publicJwk.kid }))
  const payload = encode(JSON.stringify({
    iss: issuer,
    aud: audience,
    sub: 'p53-synthetic-user',
    preferred_username: 'p53-synthetic-user',
    company_code: 'SYNTHETIC',
    roles: ['mes:viewer'],
    iat: now,
    exp: now + 120,
    ...overrides,
  }))
  const signingInput = header + '.' + payload
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), keyPair.privateKey)
  return signingInput + '.' + signature.toString('base64url')
}
function tamperSignature(token) {
  const parts = token.split('.')
  const signature = Buffer.from(parts[2], 'base64url')
  signature[0] ^= 1
  return parts[0] + '.' + parts[1] + '.' + signature.toString('base64url')
}
async function request(method, path, token, body) {
  const response = await fetch(apiOrigin + '/api' + path, {
    method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  return response
}
function socketWith(token) {
  const client = {
    ws: new WebSocketClient(apiOrigin.replace(/^http:/, 'ws:') + '/socket.io/?EIO=4&transport=websocket'),
    frames: [],
  }
  client.ws.addEventListener('message', event => client.frames.push(String(event.data)))
  return client
}
function waitForFrame(client, predicate, timeoutMs = 8000) {
  const existing = client.frames.find(predicate)
  if (existing) return Promise.resolve(existing)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('Socket.IO frame timed out')) }, timeoutMs)
    const onMessage = event => {
      const frame = String(event.data)
      if (predicate(frame)) { cleanup(); resolve(frame) }
    }
    const onClose = () => { cleanup(); reject(new Error('Socket.IO closed before expected frame')) }
    const cleanup = () => {
      clearTimeout(timer)
      client.ws.removeEventListener('message', onMessage)
      client.ws.removeEventListener('close', onClose)
    }
    client.ws.addEventListener('message', onMessage)
    client.ws.addEventListener('close', onClose)
  })
}
async function connectSocket(token) {
  const client = socketWith(token)
  await waitForFrame(client, frame => frame.startsWith('0{'))
  client.ws.send('40/kpi,' + JSON.stringify({ token }))
  await waitForFrame(client, frame => frame.startsWith('40/kpi,'))
  return client
}
function waitForKpi(client) {
  return waitForFrame(client, frame => {
    if (!frame.startsWith('42/kpi,')) return false
    try { return JSON.parse(frame.slice('42/kpi,'.length))[0] === 'kpi:update' } catch { return false }
  }).then(frame => JSON.parse(frame.slice('42/kpi,'.length))[1])
}
async function expectSocketDenied(token) {
  const client = socketWith(token)
  await waitForFrame(client, frame => frame.startsWith('0{'))
  client.ws.send('40/kpi,' + JSON.stringify({ token }))
  const denied = await waitForFrame(client, frame => frame.startsWith('44/kpi,'), 8000)
  assert.match(denied, /unauthorized/i)
  client.ws.close()
}

before(async () => {
  await new Promise((resolve, reject) => jwksServer.listen(0, '127.0.0.1', err => err ? reject(err) : resolve()))
  const address = jwksServer.address()
  issuer = 'http://127.0.0.1:' + address.port + '/realms/p53-synthetic'
  process.env.OIDC_ISSUER = issuer
  process.env.OIDC_AUDIENCE = audience
  require('reflect-metadata')
  const { NestFactory } = require('@nestjs/core')
  const { ValidationPipe } = require('@nestjs/common')
  const { AppModule } = require('../dist/src/app.module')
  app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  await app.listen(0, '127.0.0.1')
  apiOrigin = await app.getUrl()
})
after(async () => {
  if (app) await app.close()
  await new Promise(resolve => jwksServer.close(resolve))
})

test('OIDC guard requires explicit audience in strict mode', () => {
  const { AxJwtGuard } = require('../dist/src/modules/auth/guards/ax-jwt.guard')
  const previous = process.env.OIDC_AUDIENCE
  delete process.env.OIDC_AUDIENCE
  try { assert.throws(() => new AxJwtGuard({}, {}), /OIDC_AUDIENCE/) }
  finally { process.env.OIDC_AUDIENCE = previous }
  checks++
})

test('correct issuer, API audience and RS256 signature authorize a protected read', async () => {
  const response = await request('GET', '/production-orders', makeToken())
  assert.equal(response.status, 200, await response.text())
  checks++
})

test('wrong issuer, wrong audience, expired, tampered and incomplete claims are rejected', async () => {
  const invalid = [
    makeToken({ iss: issuer + '-wrong' }),
    makeToken({ aud: 'ax-mes-web' }),
    makeToken({ exp: Math.floor(Date.now() / 1000) - 10 }),
    tamperSignature(makeToken()),
    makeToken({ company_code: undefined }),
  ]
  for (const token of invalid) {
    const response = await request('GET', '/production-orders', token)
    assert.equal(response.status, 401, 'invalid OIDC token must fail closed')
  }
  checks += invalid.length
})

test('read-only OIDC role cannot perform a protected write', async () => {
  const response = await request('POST', '/production-orders/not-a-real-order/work-orders', makeToken(), { qty: 1 })
  assert.equal(response.status, 403, await response.text())
  checks++
})

test('Socket.IO accepts valid OIDC and disconnects a token after expiry', async () => {
  const validSocket = await connectSocket(makeToken())
  const firstKpi = await waitForKpi(validSocket)
  assert.ok(firstKpi && typeof firstKpi === 'object')
  validSocket.ws.close()

  const expiring = await connectSocket(makeToken({ exp: Math.floor(Date.now() / 1000) + 3 }))
  const initial = await waitForKpi(expiring)
  assert.ok(initial && typeof initial === 'object')
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { expiring.ws.close(); reject(new Error('expired OIDC socket was not disconnected')) }, 9000)
    waitForFrame(expiring, frame => frame.startsWith('41/kpi') || frame === '1', 9000).then(() => { clearTimeout(timer); resolve() }, reject)
  })
  await expectSocketDenied(makeToken({ aud: 'wrong-api' }))
  checks += 3
})
