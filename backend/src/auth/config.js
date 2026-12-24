import { parseAuthUsers } from './password.js'

const DEFAULT_TTL_DAYS = 7

function parseBoolean(value) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true'
}

function parseTtlDays(value) {
  const days = Number(value)
  if (Number.isFinite(days) && days > 0) return days
  return DEFAULT_TTL_DAYS
}

// Read auth configuration from the environment lazily (after dotenv is loaded).
// Never log or expose any of these values.
export function getAuthConfig() {
  const users = parseAuthUsers(process.env.AUTH_USERS || '')
  const sessionSecret = process.env.SESSION_SECRET || ''
  const cookieSecure = parseBoolean(process.env.COOKIE_SECURE)
  const ttlDays = parseTtlDays(process.env.SESSION_TTL_DAYS)
  const ttlMs = Math.round(ttlDays * 24 * 60 * 60 * 1000)

  return {
    users,
    sessionSecret,
    cookieSecure,
    ttlDays,
    ttlMs,
    maxAgeSeconds: Math.max(1, Math.floor(ttlMs / 1000)),
    configured: users.size > 0 && sessionSecret.trim().length > 0
  }
}
