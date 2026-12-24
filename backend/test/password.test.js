import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KEY_BYTES,
  parseAuthUsers,
  parseAuthUsersDetailed,
  verifyDummyPassword,
  verifyPassword
} from '../src/auth/password.js'
import { makeAuthEntry } from './helpers.js'

test('parses valid entries and verifies passwords', () => {
  const entryA = makeAuthEntry('alice', 'correct horse battery staple')
  const entryB = makeAuthEntry('bob', 'another password')
  const parsed = parseAuthUsersDetailed(`${entryA}, ${entryB}`)

  assert.equal(parsed.users.size, 2)
  assert.equal(parsed.invalidEntries, 0)
  assert.equal(parsed.duplicateEntries, 0)
  assert.equal(verifyPassword(parsed.users.get('alice'), 'correct horse battery staple'), true)
  assert.equal(verifyPassword(parsed.users.get('alice'), 'wrong'), false)
  assert.equal(verifyPassword(parsed.users.get('bob'), 'another password'), true)
  assert.equal(verifyPassword(parsed.users.get('bob'), ''), false)
})

test('skips malformed entries and reports invalid counts', () => {
  const valid = makeAuthEntry('alice', 'pw')
  const invalidEntries = [
    'no-colons-here',
    `bad:md5:${'00'.repeat(16)}:${'00'.repeat(64)}`,
    `alice:scrypt:zz${'00'.repeat(15)}:${'00'.repeat(64)}`,
    `bad$user:scrypt:${'00'.repeat(16)}:${'00'.repeat(64)}`,
    `short:scrypt:${'00'.repeat(15)}:${'00'.repeat(64)}`,
    `badhash:scrypt:${'00'.repeat(16)}:${'00'.repeat(63)}`
  ]
  const parsed = parseAuthUsersDetailed(`${invalidEntries.join(',')},${valid}`)

  assert.equal(parsed.users.size, 1)
  assert.equal(parsed.users.has('alice'), true)
  assert.equal(parsed.invalidEntries, invalidEntries.length)
  assert.equal(parsed.duplicateEntries, 0)
})

test('detects duplicate usernames (fail-closed signal)', () => {
  const oldEntry = makeAuthEntry('alice', 'old-password')
  const newEntry = makeAuthEntry('alice', 'new-password')
  const parsed = parseAuthUsersDetailed(`${oldEntry},${newEntry}`)

  assert.equal(parsed.duplicateEntries, 1)
  assert.equal(parsed.users.size, 1)
  // parseAuthUsers keeps the first entry; getAuthConfig() uses detailed counts
  // and fails closed when duplicates are present.
  assert.equal(verifyPassword(parseAuthUsers(`${oldEntry},${newEntry}`).get('alice'), 'old-password'), true)
  assert.equal(verifyPassword(parseAuthUsers(`${oldEntry},${newEntry}`).get('alice'), 'new-password'), false)
})

test('prototype-like usernames are safe Map keys', () => {
  const entries = [makeAuthEntry('__proto__', 'p1'), makeAuthEntry('constructor', 'p2')].join(',')
  const parsed = parseAuthUsersDetailed(entries)

  assert.equal(parsed.users.size, 2)
  assert.equal(parsed.users.get('__proto__').hash.length, KEY_BYTES)
  assert.equal(verifyPassword(parsed.users.get('constructor'), 'p2'), true)
  assert.equal(parsed.users.get('toString'), undefined)
})

test('verifyDummyPassword always returns false and handles bad input', () => {
  assert.equal(verifyDummyPassword('anything'), false)
  assert.equal(verifyDummyPassword(''), false)
  assert.equal(verifyDummyPassword(null), false)
  assert.equal(verifyDummyPassword(123), false)
})
