import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import multer from 'multer'
import { listBlogs, getBlog, saveBlog, deleteBlog, saveImage } from '../services/fileStore.js'
import { generateBlog, suggestTopics, recommendConfig } from '../services/deepseek.js'
import { generateImage } from '../services/imageGen.js'

const router = Router()
const upload = multer({ storage: multer.memoryStorage() })

// Keep the server running without API keys; only AI endpoints that need a key
// return a clear 503 JSON error.
const requireEnv = (name, label) => (req, res, next) => {
  if (!process.env[name] || !process.env[name].trim()) {
    return res.status(503).json({
      error: `服务端未配置 ${name}（${label}）：请在 backend/.env 中设置后重启后端服务`
    })
  }
  next()
}

const requireDeepseekKey = requireEnv('DEEPSEEK_API_KEY', 'AI 文本生成')
const requireDoubaoKey = requireEnv('DOUBAO_API_KEY', 'AI 图片生成')

router.get('/', async (req, res) => {
  try {
    const blogs = await listBlogs()
    res.json(blogs)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const blog = await getBlog(req.params.id)
    if (!blog) return res.status(404).json({ error: '博客不存在' })
    res.json(blog)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const existing = await getBlog(req.params.id)
    if (!existing) return res.status(404).json({ error: '博客不存在' })
    const updated = { ...existing, ...req.body, id: req.params.id, updatedAt: new Date().toISOString() }
    await saveBlog(updated)
    res.json(updated)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    await deleteBlog(req.params.id)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/recommend', requireDeepseekKey, async (req, res) => {
  const { prompt } = req.body
  if (!prompt) return res.status(400).json({ error: '缺少 prompt' })
  try {
    const result = await recommendConfig(prompt)
    res.json(result)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/suggest-topics', requireDeepseekKey, async (req, res) => {
  try {
    const topics = await suggestTopics()
    res.json({ topics })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/generate', requireDeepseekKey, async (req, res) => {
  const { prompt, history, pagesCount, config } = req.body
  if (!prompt) return res.status(400).json({ error: "缺少 prompt" })

  const blogId = uuidv4()
  let blog = {
    id: blogId,
    originPrompt: prompt,
    title: '生成中...',
    titleVariants: [],
    pages: [],
    body: '',
    tags: [],
    status: 'generating',
    phase: 'phase-0',
    history: history || [],
    score: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  })

  sendEvent('blog-created', blog)
  sendEvent('phase', { phase: 'phase-0', message: '开始生成...' })

  try {
    const result = await generateBlog({
      userInput: prompt,
      pagesCount: pagesCount || 7,
      config: config || {},      history: blog.history,
      onPhase: (phase, message) => {
        blog.phase = phase
        sendEvent('phase', { phase, message })
      }
    })

    blog = {
      ...blog,
      title: result.title,
      titleVariants: result.titleVariants,
      pages: result.pages,
      body: result.body,
      tags: result.tags,
      score: result.score,
      history: result.history,
      status: 'completed',
      phase: 'completed'
    }

    await saveBlog(blog)
    sendEvent('completed', blog)
    res.end()
  } catch (err) {
    blog.status = 'error'
    blog.phase = 'error'
    await saveBlog(blog)
    sendEvent('error', { message: err.message })
    res.end()
  }
})

router.post('/:id/regenerate', requireDeepseekKey, async (req, res) => {
  const { prompt, pagesCount, config } = req.body
  if (!prompt) return res.status(400).json({ error: "缺少 prompt" })

  const existing = await getBlog(req.params.id)
  if (!existing) return res.status(404).json({ error: '博客不存在' })

  existing.status = 'generating'
  existing.phase = 'phase-0'

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  })

  try {
    const result = await generateBlog({
      userInput: prompt,
      pagesCount: pagesCount || 7,
      config: config || {},
      history: existing.history || [],
      onPhase: (phase, message) => {
        existing.phase = phase
        sendEvent('phase', { phase, message })
      }
    })

    const mergedPages = result.pages.map((p, i) => {
      const old = existing.pages[i]
      return { ...p, imageUrl: old?.imageUrl || null }
    })

    const updated = {
      ...existing,
      title: result.title,
      titleVariants: result.titleVariants,
      pages: mergedPages,
      body: result.body,
      tags: result.tags,
      score: result.score,
      history: result.history,
      status: 'completed',
      phase: 'completed',
      originPrompt: existing.originPrompt + '\n---\n' + prompt
    }

    await saveBlog(updated)
    sendEvent('completed', updated)
    res.end()
  } catch (err) {
    existing.status = 'error'
    existing.phase = 'error'
    await saveBlog(existing)
    sendEvent('error', { message: err.message })
    res.end()
  }
})

router.post('/:id/image', upload.single('image'), async (req, res) => {
  try {
    const { pageId } = req.body
    const blog = await getBlog(req.params.id)
    if (!blog) return res.status(404).json({ error: '博客不存在' })

    const url = await saveImage(req.params.id, req.file.originalname, req.file.buffer)



    res.json({ url })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/:id/generate-image', requireDoubaoKey, async (req, res) => {
  const { prompt, pageId, refImageUrl } = req.body
  if (!prompt) return res.status(400).json({ error: '缺少 prompt' })

  try {
    const blog = await getBlog(req.params.id)
    if (!blog) return res.status(404).json({ error: '博客不存在' })

    const imageUrl = await generateImage(prompt, refImageUrl)

    const imgRes = await fetch(imageUrl)
    const buffer = Buffer.from(await imgRes.arrayBuffer())
    const url = await saveImage(req.params.id, `gen-${pageId}.png`, buffer)



    res.json({ url })
  } catch (err) {
    res.status(500).json({ error: `图片生成失败: ${err.message}` })
  }
})

router.get('/:id/export', async (req, res) => {
  try {
    const blog = await getBlog(req.params.id)
    if (!blog) return res.status(404).json({ error: '博客不存在' })
    const { exportHtml } = await import('../services/htmlExporter.js')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    const safeName = (blog.title || 'blog').replace(/[^\w\-]/g, '_').slice(0, 50)
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.html"`)
    const baseUrl = `${req.protocol}://${req.get('host')}`
    res.send(exportHtml(blog, baseUrl))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
