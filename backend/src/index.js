import 'dotenv/config'
import express from 'express'
import fs from 'fs/promises'
import net from 'node:net'
import path from 'path'
import { fileURLToPath } from 'url'
import blogRouter from './routes/blog.js'
import authRouter from './routes/auth.js'
import { getAuthConfig } from './auth/config.js'
import { csrfOriginCheck, requireAuth } from './auth/middleware.js'

// Node's global fetch (undici) in blog.js' Doubao image download does not use
// the custom https.Agent from services/deepseek/index.js and services/imageGen.js
// (which also only covers openai@4/node-fetch@2). Apply the same Happy Eyeballs
// per-attempt timeout process-wide so the image download also survives the
// unreachable IPv6 + slow IPv4 fallback on this server (ETIMEDOUT).
net.setDefaultAutoSelectFamilyAttemptTimeout(3000)

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3001
const HOST = process.env.HOST

// Needed so req.ip is the real client IP behind loopback nginx (rate limiting).
app.set('trust proxy', 'loopback')
app.disable('x-powered-by')

// Same-origin CSRF Origin check for mutating requests.
app.use(csrfOriginCheck)

// API responses are never cacheable (auth, data, errors).
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

// Public health check.
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})

// Public auth mechanics mount; unmatched /api/auth/* falls through to the gate.
app.use('/api/auth', express.json({ limit: '64kb' }), authRouter)

// Default-deny: every route mounted after this line requires a valid session.
app.use(requireAuth)

// Parse protected JSON bodies only after auth, so unauthenticated requests
// always receive 401 before body parsing.
app.use(express.json({ limit: '10mb' }))

app.use('/data/images', express.static(path.resolve(__dirname, 'data/images'), {
  setHeaders: (res) => { res.setHeader('Cache-Control', 'private') }
}))
app.use('/reference-images', express.static(path.resolve(__dirname, 'reference-images'), {
  setHeaders: (res) => { res.setHeader('Cache-Control', 'private') }
}))

app.get('/api/reference-images', async (req, res) => {
  try {
    const data = await fs.readFile(path.resolve(__dirname, 'reference-images/index.json'), 'utf-8')
    res.json(JSON.parse(data))
  } catch (err) {
    res.json({ images: [] })
  }
})

app.use('/api/blog', blogRouter)

// Unknown /api/* routes (authenticated at this point) -> JSON 404.
app.use('/api', (req, res) => {
  res.status(404).json({ error: '接口不存在' })
})

// Centralized error handler: JSON errors, never leak stack/body/headers/cookies.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: '请求体过大' })
  }
  if (err instanceof SyntaxError && (err.status === 400 || err.type === 'entity.parse.failed')) {
    return res.status(400).json({ error: '请求体格式错误' })
  }
  if (err?.status >= 400 && err?.status < 500) {
    return res.status(err.status).json({ error: '请求无效' })
  }
  console.error('[error]', req.method, req.path, 'status=500')
  return res.status(500).json({ error: '服务器内部错误' })
})

const onListening = () => {
  console.log(`后端服务运行在 http://${HOST || 'localhost'}:${PORT}`)
}

const authConfig = getAuthConfig()
if (!authConfig.configured) {
  console.warn('登录认证未配置（AUTH_USERS 或 SESSION_SECRET 缺失）：/api/auth/login 将返回 503，受保护接口将返回 401')
}

if (HOST) {
  app.listen(PORT, HOST, onListening)
} else {
  app.listen(PORT, onListening)
}
