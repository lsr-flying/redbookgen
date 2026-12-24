import { parseAuthUsersDetailed } from './password.js'

export const DEFAULT_TTL_DAYS = 7
export const MAX_TTL_DAYS = 365
export const MIN_SESSION_SECRET_LENGTH = 32

const PLACEHOLDER_PREFIXES = [
  /^replace[-_ ]?with/i,
  /^change[-_ ]?me/i,
  /^your[-_ ]/i,
  /^placeholder/i,
  /^example/i,
  /^todo/i,
  /^secret[-_ ]?here/i,
  /^test[-_ ]?secret/i
]
const PLACEHOLDER_SUBSTRINGS = [
  'replace-with',
  'replace_with',
  'change-me',
  'change_me',
  'changeme',
  'placeholder',
  'your-secret',
  'your_secret',
  'example-secret',
  'example_secret',
  'test-secret',
  'test_secret'
]

function parseBoolean(value) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true'
}

function parseTtlDays(value) {
  const days = Number(value)
  if (Number.isFinite(days) && days > 0 && days <= MAX_TTL_DAYS) return days
  return DEFAULT_TTL_DAYS
}

function isRepeatedPattern(secret) {
  const n = secret.length
  for (let period = 1; period <= Math.floor(n / 2); period++) {
    if (n % period !== 0) continue
    let repeated = true
    for (let i = period; i < n; i++) {
      if (secret[i] !== secret[i - period]) {
        repeated = false
        break
      }
    }
    if (repeated) return true
  }
  return false
}

// Validate SESSION_SECRET strength without ever logging the value:
// - at least 32 characters (and therefore >= 32 bytes)
// - reject obvious placeholder / example values
// - reject low-diversity or repeated-pattern values
export function isValidSessionSecret(value) {
  if (typeof value !== 'string') return false
  const secret = value.trim()
  if (secret.length < MIN_SESSION_SECRET_LENGTH) return false
  if (/^<.*>$/.test(secret)) return false
  const lower = secret.toLowerCase()
  if (PLACEHOLDER_PREFIXES.some((re) => re.test(secret))) return false
  if (PLACEHOLDER_SUBSTRINGS.some((s) => lower.includes(s))) return false
  if (new Set(secret).size < 8) return false
  if (isRepeatedPattern(secret)) return false
  return true
}

// Read auth configuration from the environment lazily (after dotenv is loaded).
// Never log or expose any of these values. Duplicate usernames or an invalid
// SESSION_SECRET make `configured` false (fail closed).
export function getAuthConfig() {
  const parsed = parseAuthUsersDetailed(process.env.AUTH_USERS || '')
  const users = parsed.users
  const sessionSecret = (process.env.SESSION_SECRET || '').trim()
  const cookieSecure = parseBoolean(process.env.COOKIE_SECURE)
  const ttlDays = parseTtlDays(process.env.SESSION_TTL_DAYS)
  const ttlMs = Math.round(ttlDays * 24 * 60 * 60 * 1000)
  const usersValid = users.size > 0 && parsed.duplicateEntries === 0
  const secretValid = isValidSessionSecret(sessionSecret)

  return {
    users,
    sessionSecret,
    cookieSecure,
    ttlDays,
    ttlMs,
    maxAgeSeconds: Math.max(1, Math.floor(ttlMs / 1000)),
    configured: usersValid && secretValid,
    invalidUserEntryCount: parsed.invalidEntries,
    duplicateUserEntryCount: parsed.duplicateEntries
  }
}
