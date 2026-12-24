import crypto from 'node:crypto'

const COOKIE_NAME = 'rg_session'
const PRUNE_INTERVAL_MS = 10 * 60 * 1000
const MAX_SESSIONS = 1000
const COOKIE_VALUE_RE = /^[A-Za-z0-9_.-]+$/

// In-memory session store: sid -> { username, createdAt, expiresAt }.
// Backend restart clears all sessions (accepted v1 tradeoff).
// The map is capped (see createSession) to bound memory on long-running servers.
const sessions = new Map()

function sign(sid, secret) {
  return crypto.createHmac('sha256', secret).update(sid).digest('base64url')
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length === 0 || bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

// Returns the raw rg_session cookie value, or null if missing/malformed/duplicated.
export function parseSessionCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string' || !cookieHeader) return null
  let value = null
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    const name = part.slice(0, eq).trim()
    if (name !== COOKIE_NAME) continue
    if (value !== null) return null // multiple rg_session cookies -> reject
    const raw = part.slice(eq + 1).trim()
    if (!raw || !COOKIE_VALUE_RE.test(raw)) return null
    value = raw
  }
  return value
}

function parseToken(token) {
  if (typeof token !== 'string') return null
  const dot = token.indexOf('.')
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null
  const sid = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  if (!sid || !sig) return null
  if (!/^[A-Za-z0-9_-]+$/.test(sid) || !/^[A-Za-z0-9_-]+$/.test(sig)) return null
  return { sid, sig }
}

export function pruneExpired(now = Date.now()) {
  for (const [sid, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(sid)
  }
}

export function createSession(username, config) {
  // Always generate a fresh sid; any cookie supplied on login is ignored.
  const sid = crypto.randomBytes(32).toString('base64url')
  const sig = sign(sid, config.sessionSecret)
  const now = Date.now()
  const expiresAt = now + config.ttlMs
  pruneExpired(now)
  if (sessions.size >= MAX_SESSIONS) {
    // Evict the oldest session to keep memory bounded.
    const oldestSid = sessions.keys().next().value
    if (oldestSid !== undefined) sessions.delete(oldestSid)
  }
  sessions.set(sid, { username, createdAt: now, expiresAt })
  return { sid, token: `${sid}.${sig}`, expiresAt }
}

export function getSessionFromRequest(req, config) {
  if (!config || !config.configured) return null
  pruneExpired()
  const token = parseSessionCookie(req.headers?.cookie)
  if (!token) return null
  const parsed = parseToken(token)
  if (!parsed) return null

  const expectedSig = sign(parsed.sid, config.sessionSecret)
  if (!safeEqual(parsed.sig, expectedSig)) return null

  const session = sessions.get(parsed.sid)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    sessions.delete(parsed.sid)
    return null
  }
  if (!config.users.has(session.username)) {
    sessions.delete(parsed.sid)
    return null
  }

  return { sid: parsed.sid, username: session.username, expiresAt: session.expiresAt }
}

export function revokeSessionFromRequest(req, config) {
  if (!config || !config.sessionSecret || config.sessionSecret.trim().length === 0) return false
  const token = parseSessionCookie(req.headers?.cookie)
  if (!token) return false
  const parsed = parseToken(token)
  if (!parsed) return false
  const expectedSig = sign(parsed.sid, config.sessionSecret)
  if (!safeEqual(parsed.sig, expectedSig)) return false
  return sessions.delete(parsed.sid)
}

function cookieAttributes(config) {
  let attrs = 'Path=/; HttpOnly; SameSite=Lax'
  if (config.cookieSecure) attrs += '; Secure'
  return attrs
}

export function sessionCookieHeader(token, config) {
  return `${COOKIE_NAME}=${token}; ${cookieAttributes(config)}; Max-Age=${config.maxAgeSeconds}`
}

export function clearSessionCookieHeader(config) {
  return `${COOKIE_NAME}=; ${cookieAttributes(config)}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
}

const pruneTimer = setInterval(() => pruneExpired(), PRUNE_INTERVAL_MS)
if (typeof pruneTimer.unref === 'function') pruneTimer.unref()
