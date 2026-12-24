import express, { Router } from 'express'
import { getAuthConfig } from '../auth/config.js'
import { verifyDummyPassword, verifyPassword } from '../auth/password.js'
import {
  clearSessionCookieHeader,
  createSession,
  getSessionFromRequest,
  revokeSessionFromRequest,
  sessionCookieHeader
} from '../auth/sessions.js'
import {
  checkLoginRateLimit,
  recordLoginFailure,
  resetLoginFailures
} from '../auth/rateLimit.js'

const router = Router()

// JSON body parsing is attached only to the public login handler so unmatched
// /api/auth/* paths fall through to requireAuth (401) before any body parsing.
const loginJson = express.json({ limit: '64kb' })

// No auth response may be cached.
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

router.post('/login', loginJson, (req, res) => {
  const config = getAuthConfig()
  if (!config.configured) {
    return res.status(503).json({ error: '登录服务未配置' })
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const rawUsername = body.username
  const password = body.password
  if (
    typeof rawUsername !== 'string' ||
    typeof password !== 'string' ||
    !rawUsername.trim() ||
    !password ||
    rawUsername.length > 64 ||
    password.length > 256
  ) {
    return res.status(400).json({ error: '请输入用户名和密码' })
  }
  const username = rawUsername.trim()

  const ip = req.ip
  const limit = checkLoginRateLimit(ip)
  if (limit.limited) {
    res.set('Retry-After', String(limit.retryAfterSeconds))
    return res.status(429).json({ error: '登录尝试次数过多，请稍后再试' })
  }

  const user = config.users.get(username)
  const ok = user ? verifyPassword(user, password) : verifyDummyPassword(password)
  if (!ok) {
    recordLoginFailure(ip)
    return res.status(401).json({ error: '用户名或密码错误' })
  }

  resetLoginFailures(ip)
  const session = createSession(username, config)
  res.setHeader('Set-Cookie', sessionCookieHeader(session.token, config))
  return res.status(200).json({ ok: true, username })
})

// Idempotent: revoke the current session if present, always clear the cookie.
// No JSON body parsing here, so logout always succeeds and clears the cookie.
router.post('/logout', (req, res) => {
  const config = getAuthConfig()
  revokeSessionFromRequest(req, config)
  res.setHeader('Set-Cookie', clearSessionCookieHeader(config))
  return res.status(200).json({ ok: true })
})

router.get('/me', (req, res) => {
  const config = getAuthConfig()
  const session = getSessionFromRequest(req, config)
  if (!session) {
    return res.status(401).json({ error: '未登录' })
  }
  return res.status(200).json({ authenticated: true, username: session.username })
})

export default router
