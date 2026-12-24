import crypto from 'node:crypto'

const USERNAME_RE = /^[A-Za-z0-9_.-]{1,64}$/
const HEX_RE = /^[0-9a-fA-F]+$/
const SALT_BYTES = 16
const KEY_BYTES = 64

export const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 }

// Fixed dummy values so unknown usernames still run a real scrypt derivation
// and take comparable time to a wrong-password check.
const DUMMY_SALT = Buffer.alloc(SALT_BYTES, 0)
const DUMMY_HASH = crypto.scryptSync('redbookgen-dummy-password', DUMMY_SALT, KEY_BYTES, SCRYPT_OPTIONS)

// Parse AUTH_USERS: comma-separated `<username>:scrypt:<saltHex>:<hashHex>`.
// Malformed or duplicate entries are skipped; the caller fails closed if the
// resulting map is empty.
export function parseAuthUsers(raw) {
  const users = new Map()
  if (typeof raw !== 'string') return users

  for (const entry of raw.split(',')) {
    const trimmed = entry.trim()
    if (!trimmed) continue
    const parts = trimmed.split(':')
    if (parts.length !== 4) continue
    const [username, scheme, saltHex, hashHex] = parts
    if (!USERNAME_RE.test(username)) continue
    if (scheme !== 'scrypt') continue
    if (!HEX_RE.test(saltHex) || saltHex.length !== SALT_BYTES * 2) continue
    if (!HEX_RE.test(hashHex) || hashHex.length !== KEY_BYTES * 2) continue
    if (users.has(username)) continue
    users.set(username, {
      salt: Buffer.from(saltHex, 'hex'),
      hash: Buffer.from(hashHex, 'hex')
    })
  }

  return users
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
