import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import fs from 'fs/promises'
import blogRouter from './routes/blog.js'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3001
const HOST = process.env.HOST

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use('/data/images', express.static(path.resolve(__dirname, 'data/images')))
app.use('/reference-images', express.static(path.resolve(__dirname, 'reference-images')))

app.get('/api/reference-images', async (req, res) => {
  try {
    const data = await fs.readFile(path.resolve(__dirname, 'reference-images/index.json'), 'utf-8')
    res.json(JSON.parse(data))
  } catch (err) {
    res.json({ images: [] })
  }
})

app.use('/api/blog', blogRouter)

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})

const onListening = () => {
  console.log(`后端服务运行在 http://${HOST || 'localhost'}:${PORT}`)
}

if (HOST) {
  app.listen(PORT, HOST, onListening)
} else {
  app.listen(PORT, onListening)
}
