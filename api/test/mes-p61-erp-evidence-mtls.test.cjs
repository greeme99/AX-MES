const { test } = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const https = require('node:https')
const { createErpEvidenceMtlsServer } = require('../dist/src/modules/integration/erp-evidence-mtls.server')

const expectedIdentity = 'spiffe://ax-erp/reservation-evidence'

function openssl(args) {
  execFileSync('openssl', args, { stdio: 'pipe' })
}
function issueSimple(root, name, san, eku) {
  const key = path.join(root, name + '.key')
  const csr = path.join(root, name + '.csr')
  const cert = path.join(root, name + '.crt')
  const ext = path.join(root, name + '.ext')
  openssl(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', csr, '-subj', `/CN=${name}`])
  fs.writeFileSync(ext, [
    'basicConstraints=critical,CA:FALSE',
    'keyUsage=critical,digitalSignature,keyEncipherment',
    `extendedKeyUsage=${eku}`,
    `subjectAltName=${san}`,
    '',
  ].join('\n'), { mode: 0o600 })
  openssl(['x509', '-req', '-in', csr, '-CA', path.join(root, 'ca.crt'), '-CAkey', path.join(root, 'ca.key'), '-CAcreateserial', '-out', cert, '-days', '1', '-sha256', '-extfile', ext])
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }
}
function request(port, identity, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'localhost',
      port,
      path: '/internal/erp/allocation-evidence',
      method: 'POST',
      ca: fs.readFileSync(path.join(rootPath, 'ca.crt')),
      ...(identity ? { key: identity.key, cert: identity.cert } : {}),
      headers: { 'content-type': 'application/json', ...headers },
    }, response => {
      response.resume()
      response.on('end', () => resolve(response.statusCode))
    })
    req.on('error', reject)
    req.end(JSON.stringify({ synthetic: true }))
  })
}

let rootPath

test('ERP evidence transport accepts only the exact authenticated TLS service identity', async t => {
  rootPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ax-mes-p61-'))
  let server
  try {
    openssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
      '-keyout', path.join(rootPath, 'ca.key'), '-out', path.join(rootPath, 'ca.crt'),
      '-days', '2', '-subj', '/CN=P61 synthetic ephemeral CA',
      '-addext', 'basicConstraints=critical,CA:TRUE',
      '-addext', 'keyUsage=critical,keyCertSign,cRLSign'])
    const serverIdentity = issueSimple(rootPath, 'synthetic-server', 'DNS:localhost,IP:127.0.0.1', 'serverAuth')
    const erpIdentity = issueSimple(rootPath, 'synthetic-erp', `URI:${expectedIdentity}`, 'clientAuth')
    const otherServiceIdentity = issueSimple(rootPath, 'synthetic-other-service', 'URI:spiffe://ax-other/worker', 'clientAuth')

    const expiredKey = path.join(rootPath, 'synthetic-expired.key')
    const expiredCsr = path.join(rootPath, 'synthetic-expired.csr')
    const expiredCert = path.join(rootPath, 'synthetic-expired.crt')
    openssl(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', expiredKey, '-out', expiredCsr,
      '-subj', '/CN=synthetic-expired', '-addext', `subjectAltName=URI:${expectedIdentity}`])
    fs.mkdirSync(path.join(rootPath, 'newcerts'))
    fs.writeFileSync(path.join(rootPath, 'index.txt'), '')
    fs.writeFileSync(path.join(rootPath, 'serial'), '1000\n')
    const caConfig = path.join(rootPath, 'ca.cnf')
    fs.writeFileSync(caConfig, `[ ca ]
default_ca = CA_default
[ CA_default ]
dir = ${rootPath}
database = $dir/index.txt
new_certs_dir = $dir/newcerts
certificate = $dir/ca.crt
private_key = $dir/ca.key
serial = $dir/serial
default_md = sha256
policy = policy_any
copy_extensions = copy
unique_subject = no
[ policy_any ]
commonName = supplied
[ usr_cert ]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = clientAuth
`)
    openssl(['ca', '-batch', '-config', caConfig, '-extensions', 'usr_cert',
      '-startdate', '20200101000000Z', '-enddate', '20200102000000Z',
      '-in', expiredCsr, '-out', expiredCert])
    const expiredIdentity = { key: fs.readFileSync(expiredKey), cert: fs.readFileSync(expiredCert) }

    let accepted = 0
    server = createErpEvidenceMtlsServer({
      key: serverIdentity.key,
      cert: serverIdentity.cert,
      ca: fs.readFileSync(path.join(rootPath, 'ca.crt')),
      expectedServiceUri: expectedIdentity,
    }, (req, res) => {
      accepted++
      assert.equal(req.url, '/internal/erp/allocation-evidence')
      res.writeHead(204).end()
    })
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const port = server.address().port

    await t.test('valid ERP identity can reach the evidence handler', async () => {
      assert.equal(await request(port, erpIdentity), 204)
      assert.equal(accepted, 1)
    })
    await t.test('no client certificate is rejected before the handler, even with a spoofed identity header', async () => {
      await assert.rejects(request(port, null, { 'x-client-cert': `URI:${expectedIdentity}` }))
      assert.equal(accepted, 1)
    })
    await t.test('a certificate from an untrusted CA is rejected by TLS', async () => {
      const rogue = path.join(rootPath, 'rogue')
      fs.mkdirSync(rogue)
      openssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
        '-keyout', path.join(rogue, 'ca.key'), '-out', path.join(rogue, 'ca.crt'),
        '-days', '1', '-subj', '/CN=P61 untrusted synthetic CA',
        '-addext', 'basicConstraints=critical,CA:TRUE',
        '-addext', 'keyUsage=critical,keyCertSign,cRLSign'])
      const key = path.join(rogue, 'client.key')
      const csr = path.join(rogue, 'client.csr')
      const cert = path.join(rogue, 'client.crt')
      const ext = path.join(rogue, 'client.ext')
      openssl(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', csr, '-subj', '/CN=rogue'])
      fs.writeFileSync(ext, `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=clientAuth\nsubjectAltName=URI:${expectedIdentity}\n`)
      openssl(['x509', '-req', '-in', csr, '-CA', path.join(rogue, 'ca.crt'), '-CAkey', path.join(rogue, 'ca.key'), '-CAcreateserial', '-out', cert, '-days', '1', '-sha256', '-extfile', ext])
      await assert.rejects(request(port, { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }))
      assert.equal(accepted, 1)
    })
    await t.test('a trusted certificate for another service identity is denied, including with a spoofed header', async () => {
      assert.equal(await request(port, otherServiceIdentity, { 'x-client-cert': `URI:${expectedIdentity}` }), 403)
      assert.equal(accepted, 1)
    })
    await t.test('expired client certificate is rejected by TLS', async () => {
      await assert.rejects(request(port, expiredIdentity))
      assert.equal(accepted, 1)
    })
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve))
    if (rootPath) fs.rmSync(rootPath, { recursive: true, force: true })
  }
})

test('transport configuration fails closed when CA, cert, or key is missing', () => {
  assert.throws(() => createErpEvidenceMtlsServer({ key: '', cert: 'x', ca: 'x', expectedServiceUri: expectedIdentity }, () => {}))
  assert.throws(() => createErpEvidenceMtlsServer({ key: 'x', cert: '', ca: 'x', expectedServiceUri: expectedIdentity }, () => {}))
  assert.throws(() => createErpEvidenceMtlsServer({ key: 'x', cert: 'x', ca: '', expectedServiceUri: expectedIdentity }, () => {}))
})
