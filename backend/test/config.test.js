import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_TTL_DAYS,
  MAX_TTL_DAYS,
  getAuthConfig,
  isValidSessionSecret
} from '../src/auth/config.js'
import { VALID_FORMAT_ENTRY, makeAuthEntry, randomSecret } from './helpers.js'

const ENV_KEYS = ['AUTH_USERS', 'SESSION_SECRET', 'COOKIE_SECURE', 'SESSION_TTL_DAYS']
const originalEnv = {}
for (const key of ENV_KEYS) originalEnv[key] = process.env[key]

function clearEnv() {
  for (const key of ENV_KEYS) delete process.env[key]
}

beforeEach(clearEnv)
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key]
    else process.env[key] = originalEnv[key]
  }
})

test('missing env fails closed', () => {
  const config = getAuthConfig()
  assert.equal(config.configured, false)
  assert.equal(config.users.size, 0)
  assert.equal(config.sessionSecret, '')
})

test('valid generated secret with valid users is configured', () => {
  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  process.env.SESSION_SECRET = randomSecret()
  const config = getAuthConfig()

  assert.equal(config.configured, true)
  assert.equal(config.users.size, 1)
  assert.equal(config.cookieSecure, false)
  assert.equal(config.ttlDays, DEFAULT_TTL_DAYS)
  assert.equal(config.maxAgeSeconds, 604800)
})

test('placeholder, short, and low-entropy SESSION_SECRET values are rejected', () => {
  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  const weakSecrets = [
    '',
    'x',
    'short-secret',
    'a'.repeat(31),
    'replace-with-a-long-random-secret',
    'change-me-please-use-openssl-rand-base64',
    'placeholder-please-replace-this-value',
    'example-secret-value-for-testing-only',
    'test-secret-0123456789abcdefghijklmno',
    'x'.repeat(64),
    'abcdefgh'.repeat(4),
    '0123456789abcdef'.repeat(2),
    '<replace-with-long-random-secret>'
  ]

  for (const secret of weakSecrets) {
    assert.equal(isValidSessionSecret(secret), false, `expected weak secret rejected: ${JSON.stringify(secret)}`)
    process.env.SESSION_SECRET = secret
    assert.equal(getAuthConfig().configured, false, `expected unconfigured for secret: ${JSON.stringify(secret)}`)
  }
})

test('valid strong secrets are accepted and trimmed', () => {
  const secret = randomSecret()
  assert.equal(isValidSessionSecret(secret), true)
  assert.equal(isValidSessionSecret(`  ${secret}  `), true)

  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  process.env.SESSION_SECRET = `  ${secret}  `
  const config = getAuthConfig()
  assert.equal(config.configured, true)
  assert.equal(config.sessionSecret, secret)
})

test('duplicate AUTH_USERS usernames fail closed', () => {
  const oldEntry = makeAuthEntry('superpower', 'old-password')
  const newEntry = makeAuthEntry('superpower', 'new-password')
  process.env.AUTH_USERS = `${oldEntry},${newEntry}`
  process.env.SESSION_SECRET = randomSecret()

  const config = getAuthConfig()
  assert.equal(config.configured, false)
  assert.equal(config.duplicateUserEntryCount, 1)
  assert.equal(config.users.size, 1)
})

test('malformed AUTH_USERS entries are counted and skipped', () => {
  process.env.AUTH_USERS = `not-an-entry,${VALID_FORMAT_ENTRY},broken:scrypt:00:00`
  process.env.SESSION_SECRET = randomSecret()

  const config = getAuthConfig()
  assert.equal(config.configured, true)
  assert.equal(config.users.size, 1)
  assert.equal(config.invalidUserEntryCount, 2)
  assert.equal(config.duplicateUserEntryCount, 0)
})

test('SESSION_TTL_DAYS defaults and bounds', () => {
  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  process.env.SESSION_SECRET = randomSecret()

  process.env.SESSION_TTL_DAYS = '3'
  assert.equal(getAuthConfig().ttlDays, 3)

  process.env.SESSION_TTL_DAYS = String(MAX_TTL_DAYS)
  assert.equal(getAuthConfig().ttlDays, MAX_TTL_DAYS)

  process.env.SESSION_TTL_DAYS = '0.5'
  assert.equal(getAuthConfig().ttlDays, 0.5)

  for (const invalid of ['0', '-1', 'abc', '366', '1e300', '']) {
    process.env.SESSION_TTL_DAYS = invalid
    assert.equal(getAuthConfig().ttlDays, DEFAULT_TTL_DAYS, `expected fallback for ${JSON.stringify(invalid)}`)
  }
})

test('COOKIE_SECURE parsing', () => {
  process.env.AUTH_USERS = VALID_FORMAT_ENTRY
  process.env.SESSION_SECRET = randomSecret()

  delete process.env.COOKIE_SECURE
  assert.equal(getAuthConfig().cookieSecure, false)

  process.env.COOKIE_SECURE = 'false'
  assert.equal(getAuthConfig().cookieSecure, false)

  process.env.COOKIE_SECURE = 'true'
  assert.equal(getAuthConfig().cookieSecure, true)

  process.env.COOKIE_SECURE = 'TRUE'
  assert.equal(getAuthConfig().cookieSecure, true)

  process.env.COOKIE_SECURE = '1'
  assert.equal(getAuthConfig().cookieSecure, false)
})
