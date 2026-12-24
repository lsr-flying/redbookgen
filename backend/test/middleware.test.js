import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { csrfOriginCheck, requireAuth } from '../src/auth/middleware.js'
import { getAuthConfig } from '../src/auth/config.js'
import { createSession } from '../src/auth/sessions.js'
import { VALID_FORMAT_ENTRY, randomSecret } from './helpers.js'

const ENV_KEYS = ['AUTH_USERS', 'SESSION_SECRET', 'COOKIE_SECURE']
const originalEnv = {}
for (const key of ENV_KEYS) originalEnv[key] = process.env[key]

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key]
})
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key]
    else process.env[key] = originalEnv[key]
  }
})

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
    set(name, value) { this.headers[name.toLowerCase()] = value; return this }
  }
}

test('csrfOriginCheck allows safe methods, missing Origin, and same-origin host/port', () => {
  let nextCalls = 0
  const next = () => { nextCalls++ }

  csrfOriginCheck({ method: 'GET', headers: { origin: 'http://evil.example', host: 'app.example' } }, mockRes(), next)
  csrfOriginCheck({ method: 'POST', headers: { host: 'app.example' } }, mockRes(), next)
  csrfOriginCheck({ method: 'PUT', headers: { origin: 'http://localhost:5173', host: 'localhost:5173' } }, mockRes(), next)
  csrfOriginCheck({ method: 'DELETE', headers: { origin: 'http://Example.COM', host: 'example.com' } }, mockRes(), next)

  assert.equal(nextCalls, 4)
})

test('csrfOriginCheck rejects cross-origin, null, invalid, and port-mismatched origins', () => {
  const cases = [
    { origin: 'http://evil.example', host: 'app.example' },
    { origin: 'http://app.example:8080', host: 'app.example' },
    { origin: 'http://localhost:5173', host: 'localhost:3001' },
    { origin: 'null', host: 'app.example' },
    { origin: '', host: 'app.example' },
    { origin: 'not a url', host: 'app.example' },
    { origin: 'http://app.example', host: undefined }
  ]

  for (const headers of cases) {
    let nextCalled = false
    const res = mockRes()
    csrfOriginCheck({ method: 'POST', headers }, res, () => { nextCalled = true })
    assert.equal(nextCalled, false, JSON.stringify(headers))
    assert.equal(res.statusCode, 403)
    assert.deepEqual(res.body, { error: '跨站请求被拒绝' })
    assert.equal(res.headers['cache-control'], 'no-store')
  }
})

test('requireAuth fails closed when auth env is missing or invalid', () => {
  let nextCalled = false
  const res = mockRes()
  requireAuth({ method: 'GET', headers: {} }, res, () => { nextCalled = true })

  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 401)
  assert.deepEqual(res.body, { error: '未登录' })
  assert.equal(res.headers['cache-control'], 'no-store')

  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  process.env.SESSION_SECRET = 'replace-with-a-long-random-secret'
  const weakRes = mockRes()
  requireAuth({ method: 'GET', headers: {} }, weakRes, () => { nextCalled = true })
  assert.equal(nextCalled, false)
  assert.equal(weakRes.statusCode, 401)
})

test('requireAuth attaches req.auth for a valid session and rejects missing/tampered/expired cookies', () => {
  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  process.env.SESSION_SECRET = randomSecret()
  const config = getAuthConfig()
  assert.equal(config.configured, true)

  const session = createSession('alice', config)
  const req = { method: 'GET', headers: { cookie: `theme=dark; rg_session=${session.token}` } }
  let nextCalled = false
  requireAuth(req, mockRes(), () => { nextCalled = true })

  assert.equal(nextCalled, true)
  assert.deepEqual(req.auth, { username: 'alice', sid: session.sid })

  const missingRes = mockRes()
  let missingNext = false
  requireAuth({ method: 'GET', headers: {} }, missingRes, () => { missingNext = true })
  assert.equal(missingNext, false)
  assert.equal(missingRes.statusCode, 401)
  assert.deepEqual(missingRes.body, { error: '未登录' })
  assert.equal(missingRes.headers['cache-control'], 'no-store')

  const lastChar = session.token.slice(-1)
  const tampered = `${session.token.slice(0, -1)}${lastChar === 'A' ? 'B' : 'A'}`
  const tamperedRes = mockRes()
  let tamperedNext = false
  const tamperedReq = { method: 'GET', headers: { cookie: `rg_session=${tampered}` } }
  requireAuth(tamperedReq, tamperedRes, () => { tamperedNext = true })
  assert.equal(tamperedNext, false)
  assert.equal(tamperedRes.statusCode, 401)
  assert.equal(tamperedReq.auth, undefined)

  const expired = createSession('alice', { ...config, ttlMs: -1000 })
  const expiredRes = mockRes()
  let expiredNext = false
  requireAuth({ method: 'GET', headers: { cookie: `rg_session=${expired.token}` } }, expiredRes, () => { expiredNext = true })
  assert.equal(expiredNext, false)
  assert.equal(expiredRes.statusCode, 401)
})
