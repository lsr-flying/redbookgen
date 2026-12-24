import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import {
  clearSessionCookieHeader,
  createSession,
  getSessionFromRequest,
  parseSessionCookie,
  revokeSessionFromRequest,
  sessionCookieHeader
} from '../src/auth/sessions.js'
import { randomSecret } from './helpers.js'

const USERS = new Map([['alice', { salt: Buffer.alloc(16), hash: Buffer.alloc(64) }]])

function makeConfig(overrides = {}) {
  return {
    users: USERS,
    sessionSecret: randomSecret(),
    cookieSecure: false,
    ttlMs: 7 * 24 * 60 * 60 * 1000,
    maxAgeSeconds: 604800,
    configured: true,
    ...overrides
  }
}

function reqWithCookie(cookie) {
  return { headers: cookie === undefined ? {} : { cookie } }
}

function signSid(sid, secret) {
  return crypto.createHmac('sha256', secret).update(sid).digest('base64url')
}

test('parseSessionCookie handles valid, extra, duplicate, and malformed cookies', () => {
  assert.equal(parseSessionCookie('rg_session=abc.def'), 'abc.def')
  assert.equal(parseSessionCookie('theme=dark; rg_session=abc.def; other=1'), 'abc.def')
  assert.equal(parseSessionCookie('theme=dark'), null)
  assert.equal(parseSessionCookie(''), null)
  assert.equal(parseSessionCookie(undefined), null)
  assert.equal(parseSessionCookie('rg_session=abc.def; rg_session=ghi.jkl'), null)
  assert.equal(parseSessionCookie('rg_session='), null)
  assert.equal(parseSessionCookie('rg_session="abc.def"'), null)
  assert.equal(parseSessionCookie('rg_session=abc%2Edef'), null)
  assert.equal(parseSessionCookie('rg_session=abc=def'), null)
  assert.equal(parseSessionCookie('rg_session=abc def'), null)
  assert.equal(parseSessionCookie('malformed-cookie-no-equals'), null)
})

test('createSession issues fresh signed tokens and validates them', () => {
  const config = makeConfig()
  const first = createSession('alice', config)
  const second = createSession('alice', config)

  assert.notEqual(first.sid, second.sid)
  assert.notEqual(first.token, second.token)
  assert.equal(first.token, `${first.sid}.${signSid(first.sid, config.sessionSecret)}`)

  const session = getSessionFromRequest(reqWithCookie(`rg_session=${first.token}`), config)
  assert.deepEqual(session, { sid: first.sid, username: 'alice', expiresAt: first.expiresAt })

  // Extra cookies are fine; duplicate rg_session is rejected.
  const withExtra = getSessionFromRequest(reqWithCookie(`theme=dark; rg_session=${first.token}`), config)
  assert.equal(withExtra.sid, first.sid)
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${first.token}; rg_session=${second.token}`), config), null)
})

test('rejects tampered signatures, tampered sids, unknown sids, and missing cookies', () => {
  const config = makeConfig()
  const session = createSession('alice', config)

  const lastChar = session.token.slice(-1)
  const tamperedSig = `${session.token.slice(0, -1)}${lastChar === 'A' ? 'B' : 'A'}`
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${tamperedSig}`), config), null)

  const tamperedSid = `${session.sid.slice(0, -1)}${session.sid.endsWith('A') ? 'B' : 'A'}.${session.token.split('.')[1]}`
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${tamperedSid}`), config), null)

  const unknownSid = crypto.randomBytes(32).toString('base64url')
  const unknownToken = `${unknownSid}.${signSid(unknownSid, config.sessionSecret)}`
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${unknownToken}`), config), null)

  assert.equal(getSessionFromRequest(reqWithCookie(undefined), config), null)
  assert.equal(getSessionFromRequest(reqWithCookie('rg_session=garbage'), config), null)
})

test('expired sessions are rejected and removed', () => {
  const config = makeConfig()
  const shortLived = createSession('alice', { ...config, ttlMs: -1000 })
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${shortLived.token}`), config), null)
  // Second lookup still null (entry was pruned).
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${shortLived.token}`), config), null)
})

test('sessions are rejected when auth is unconfigured or user is removed', () => {
  const config = makeConfig()
  const session = createSession('alice', config)

  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${session.token}`), { ...config, configured: false }), null)

  const removedUser = getSessionFromRequest(reqWithCookie(`rg_session=${session.token}`), {
    ...config,
    users: new Map()
  })
  assert.equal(removedUser, null)
})

test('revokeSessionFromRequest deletes the server-side session and replay fails', () => {
  const config = makeConfig()
  const session = createSession('alice', config)
  const req = reqWithCookie(`rg_session=${session.token}`)

  assert.equal(getSessionFromRequest(req, config).sid, session.sid)
  assert.equal(revokeSessionFromRequest(req, config), true)
  assert.equal(getSessionFromRequest(req, config), null)
  assert.equal(revokeSessionFromRequest(req, config), false)
})

test('revocation ignores tampered cookies and leaves the real session intact', () => {
  const config = makeConfig()
  const session = createSession('alice', config)
  const lastChar = session.token.slice(-1)
  const tampered = `${session.token.slice(0, -1)}${lastChar === 'A' ? 'B' : 'A'}`

  assert.equal(revokeSessionFromRequest(reqWithCookie(`rg_session=${tampered}`), config), false)
  assert.equal(getSessionFromRequest(reqWithCookie(`rg_session=${session.token}`), config).sid, session.sid)
})

test('cookie header serialization matches design attributes', () => {
  const config = makeConfig()
  const token = 'sid.sig'

  const httpCookie = sessionCookieHeader(token, config)
  assert.equal(httpCookie, `rg_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`)
  assert.equal(httpCookie.includes('Secure'), false)
  assert.equal(httpCookie.includes('Domain='), false)

  const secureCookie = sessionCookieHeader(token, { ...config, cookieSecure: true, maxAgeSeconds: 60 })
  assert.equal(secureCookie, `rg_session=${token}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=60`)

  const cleared = clearSessionCookieHeader(config)
  assert.equal(cleared, 'rg_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT')

  const clearedSecure = clearSessionCookieHeader({ ...config, cookieSecure: true })
  assert.equal(clearedSecure.includes('; Secure'), true)
  assert.equal(clearedSecure.includes('Max-Age=0'), true)
})
