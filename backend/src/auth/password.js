import crypto from 'node:crypto'

export const USERNAME_RE = /^[A-Za-z0-9_.-]{1,64}$/
const HEX_RE = /^[0-9a-fA-F]+$/
export const SALT_BYTES = 16
export const KEY_BYTES = 64

export const SCRYPT_OPTIONS = Object.freeze({ N: 16384, r: 8, p: 1 })

// Fixed dummy values so unknown usernames still run a real scrypt derivation
// and take comparable time to a wrong-password check.
const DUMMY_SALT = Buffer.alloc(SALT_BYTES, 0)
const DUMMY_HASH = crypto.scryptSync('redbookgen-dummy-password', DUMMY_SALT, KEY_BYTES, SCRYPT_OPTIONS)

// Parse AUTH_USERS: comma-separated `<username>:scrypt:<saltHex>:<hashHex>`.
// Returns { users, invalidEntries, duplicateEntries } so callers can warn with
// counts (never values) and fail closed when duplicate usernames are present.
// Duplicate usernames keep the first entry in `users` but are reported via
// `duplicateEntries`; getAuthConfig() treats any duplicate as invalid config.
export function parseAuthUsersDetailed(raw) {
  const users = new Map()
  let invalidEntries = 0
  let duplicateEntries = 0

  if (typeof raw !== 'string') {
    return { users, invalidEntries, duplicateEntries }
  }

  for (const entry of raw.split(',')) {
    const trimmed = entry.trim()
    if (!trimmed) continue
    const parts = trimmed.split(':')
    if (parts.length !== 4) {
      invalidEntries++
      continue
    }
    const [username, scheme, saltHex, hashHex] = parts
    if (
      !USERNAME_RE.test(username) ||
      scheme !== 'scrypt' ||
      !HEX_RE.test(saltHex) ||
      saltHex.length !== SALT_BYTES * 2 ||
      !HEX_RE.test(hashHex) ||
      hashHex.length !== KEY_BYTES * 2
    ) {
      invalidEntries++
      continue
    }
    if (users.has(username)) {
      duplicateEntries++
      continue
    }
    users.set(username, {
      salt: Buffer.from(saltHex, 'hex'),
      hash: Buffer.from(hashHex, 'hex')
    })
  }

  return { users, invalidEntries, duplicateEntries }
}

export function parseAuthUsers(raw) {
  return parseAuthUsersDetailed(raw).users
}

export function verifyPassword(user, password) {
  if (!user || typeof password !== 'string') return false
  let derived
  try {
    derived = crypto.scryptSync(password, user.salt, KEY_BYTES, SCRYPT_OPTIONS)
  } catch {
    return false
  }
  if (derived.length !== user.hash.length) return false
  return crypto.timingSafeEqual(derived, user.hash)
}

export function verifyDummyPassword(password) {
  let derived
  try {
    derived = crypto.scryptSync(typeof password === 'string' ? password : '', DUMMY_SALT, KEY_BYTES, SCRYPT_OPTIONS)
  } catch {
    return false
  }
  // Perform the timing-safe comparison to keep timing consistent; always false.
  crypto.timingSafeEqual(derived, DUMMY_HASH)
  return false
}
