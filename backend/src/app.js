import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import blogRouter from './routes/blog.js'
import authRouter from './routes/auth.js'
import { csrfOriginCheck, requireAuth } from './auth/middleware.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export function createApp() {
  const app = express()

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
  // JSON parsing is scoped to the public login handler inside routes/auth.js.
  app.use('/api/auth', authRouter)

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

  return app
}
