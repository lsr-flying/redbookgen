import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { makeAuthEntry, randomSecret } from './helpers.js'

const ENV_KEYS = ['AUTH_USERS', 'SESSION_SECRET', 'COOKIE_SECURE', 'SESSION_TTL_DAYS']
const originalEnv = {}
for (const key of ENV_KEYS) originalEnv[key] = process.env[key]

let server
let base
let validEntry

before(async () => {
  validEntry = makeAuthEntry('superpower', 'test-password-123')
  process.env.AUTH_USERS = validEntry
  process.env.SESSION_SECRET = randomSecret()
  process.env.COOKIE_SECURE = 'false'
  process.env.SESSION_TTL_DAYS = '7'

  const app = createApp()
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', resolve)
    server.on('error', reject)
  })
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key]
    else process.env[key] = originalEnv[key]
  }
})

test('health is public and headers are hardened', async () => {
  const res = await fetch(`${base}/api/health`)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('x-powered-by'), null)
  assert.equal(res.headers.get('access-control-allow-origin'), null)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const body = await res.json()
  assert.equal(body.ok, true)
})

test('all protected routes return 401 JSON no-store when unauthenticated', async () => {
  const cases = [
    ['GET', '/api/blog'],
    ['GET', '/api/blog/abc'],
    ['PUT', '/api/blog/abc'],
    ['DELETE', '/api/blog/abc'],
    ['POST', '/api/blog/recommend'],
    ['POST', '/api/blog/suggest-topics'],
    ['POST', '/api/blog/generate'],
    ['POST', '/api/blog/abc/regenerate'],
    ['POST', '/api/blog/abc/image'],
    ['POST', '/api/blog/abc/generate-image'],
    ['GET', '/api/blog/abc/export'],
    ['GET', '/api/reference-images'],
    ['GET', '/data/images/test.png'],
    ['GET', '/reference-images/index.json'],
    ['GET', '/api/unknown'],
    ['GET', '/api/auth/unknown'],
    ['POST', '/api/auth/unknown']
  ]

  for (const [method, path] of cases) {
    const hasBody = method === 'POST' || method === 'PUT'
    const res = await fetch(`${base}${path}`, {
      method,
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? '{}' : undefined
    })
    assert.equal(res.status, 401, `${method} ${path}`)
    assert.equal(res.headers.get('cache-control'), 'no-store', `${method} ${path} cache-control`)
    assert.deepEqual(await res.json(), { error: '未登录' }, `${method} ${path} body`)
  }
})

test('unmatched /api/auth/* with malformed or oversized JSON reaches requireAuth first (401)', async () => {
  const malformed = await fetch(`${base}/api/auth/unknown`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json'
  })
  assert.equal(malformed.status, 401)
  assert.deepEqual(await malformed.json(), { error: '未登录' })

  const oversized = await fetch(`${base}/api/auth/unknown`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: 'x'.repeat(100 * 1024)
  })
  assert.equal(oversized.status, 401)
  assert.deepEqual(await oversized.json(), { error: '未登录' })
})

test('malformed JSON on /api/auth/login still returns 400', async () => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json'
  })
  assert.equal(res.status, 400)
  assert.deepEqual(await res.json(), { error: '请求体格式错误' })
})

test('CSRF rejects cross-origin login mutations', async () => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://evil.example'
    },
    body: JSON.stringify({ username: 'superpower', password: 'test-password-123' })
  })
  assert.equal(res.status, 403)
  assert.deepEqual(await res.json(), { error: '跨站请求被拒绝' })
})

test('login failure responses are generic and set no cookie', async () => {
  const attempts = [
    { ip: '198.51.100.11', body: { username: 'superpower', password: 'wrong-password' } },
    { ip: '198.51.100.12', body: { username: 'nobody', password: 'wrong-password' } }
  ]

  for (const attempt of attempts) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': attempt.ip
      },
      body: JSON.stringify(attempt.body)
    })
    assert.equal(res.status, 401)
    assert.equal(res.headers.get('set-cookie'), null)
    assert.deepEqual(await res.json(), { error: '用户名或密码错误' })
  }
})

test('valid login, me, authenticated routes, logout, and replay rejection', async () => {
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: base,
      'X-Forwarded-For': '198.51.100.13'
    },
    body: JSON.stringify({ username: 'superpower', password: 'test-password-123' })
  })
  assert.equal(login.status, 200)
  assert.equal(login.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await login.json(), { ok: true, username: 'superpower' })

  const setCookie = login.headers.get('set-cookie')
  assert.ok(setCookie && setCookie.startsWith('rg_session='))
  assert.ok(setCookie.includes('Path=/'))
  assert.ok(setCookie.includes('HttpOnly'))
  assert.ok(setCookie.includes('SameSite=Lax'))
  assert.ok(setCookie.includes('Max-Age=604800'))
  assert.equal(setCookie.includes('Secure'), false)
  assert.equal(setCookie.includes('Domain='), false)
  const cookie = setCookie.split(';')[0]

  let res = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { authenticated: true, username: 'superpower' })

  res = await fetch(`${base}/api/blog`, { headers: { Cookie: cookie } })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), [])

  res = await fetch(`${base}/api/reference-images`, { headers: { Cookie: cookie } })
  assert.equal(res.status, 200)

  res = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookie } })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true })
  const logoutCookie = res.headers.get('set-cookie')
  assert.ok(logoutCookie.includes('rg_session='))
  assert.ok(logoutCookie.includes('Max-Age=0'))
  assert.ok(logoutCookie.includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'))

  res = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })
  assert.equal(res.status, 401)
  assert.deepEqual(await res.json(), { error: '未登录' })

  res = await fetch(`${base}/api/blog`, { headers: { Cookie: cookie } })
  assert.equal(res.status, 401)
})

test('per-IP rate limit returns 429 with Retry-After after 5 failures', async () => {
  const ip = '198.51.100.20'
  for (let i = 0; i < 5; i++) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ username: 'superpower', password: 'wrong-password' })
    })
    assert.equal(res.status, 401)
  }

  const limited = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ username: 'superpower', password: 'test-password-123' })
  })
  assert.equal(limited.status, 429)
  assert.deepEqual(await limited.json(), { error: '登录尝试次数过多，请稍后再试' })
  const retryAfter = Number(limited.headers.get('retry-after'))
  assert.ok(Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 900)
})

test('missing env, weak SESSION_SECRET, and duplicate AUTH_USERS fail closed', async () => {
  const savedUsers = process.env.AUTH_USERS
  const savedSecret = process.env.SESSION_SECRET
  try {
    delete process.env.AUTH_USERS
    delete process.env.SESSION_SECRET
    let res = await fetch(`${base}/api/health`)
    assert.equal(res.status, 200)
    res = await fetch(`${base}/api/blog`)
    assert.equal(res.status, 401)
    res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.30' },
      body: JSON.stringify({ username: 'superpower', password: 'test-password-123' })
    })
    assert.equal(res.status, 503)
    assert.deepEqual(await res.json(), { error: '登录服务未配置' })

    process.env.AUTH_USERS = validEntry
    process.env.SESSION_SECRET = 'replace-with-a-long-random-secret'
    res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.31' },
      body: JSON.stringify({ username: 'superpower', password: 'test-password-123' })
    })
    assert.equal(res.status, 503)

    process.env.AUTH_USERS = `${validEntry},${validEntry}`
    process.env.SESSION_SECRET = randomSecret()
    res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.32' },
      body: JSON.stringify({ username: 'superpower', password: 'test-password-123' })
    })
    assert.equal(res.status, 503)
  } finally {
    process.env.AUTH_USERS = savedUsers
    process.env.SESSION_SECRET = savedSecret
  }
})
