import { getAuthConfig } from './config.js'
import { getSessionFromRequest } from './sessions.js'

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// Same-origin CSRF protection: if a browser sends Origin, its host must match
// the Host header. Missing Origin (curl/QA/non-browser clients) is allowed.
export function csrfOriginCheck(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next()
  const origin = req.headers.origin
  if (origin === undefined) return next()

  let originHost
  try {
    if (typeof origin !== 'string' || !origin) throw new Error('invalid origin')
    originHost = new URL(origin).host.toLowerCase()
  } catch {
    res.set('Cache-Control', 'no-store')
    return res.status(403).json({ error: '跨站请求被拒绝' })
  }

  const host = req.headers.host
  if (!host || originHost !== String(host).toLowerCase()) {
    res.set('Cache-Control', 'no-store')
    return res.status(403).json({ error: '跨站请求被拒绝' })
  }
  next()
}

// Default-deny auth gate. Fails closed when auth env config is missing.
export function requireAuth(req, res, next) {
  const config = getAuthConfig()
  const session = getSessionFromRequest(req, config)
  if (!session) {
    res.set('Cache-Control', 'no-store')
    return res.status(401).json({ error: '未登录' })
  }
  req.auth = { username: session.username, sid: session.sid }
  next()
}
