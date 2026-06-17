import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../data')
const IMAGES_DIR = path.resolve(DATA_DIR, 'images')

await fs.mkdir(DATA_DIR, { recursive: true })
await fs.mkdir(IMAGES_DIR, { recursive: true })

export async function listBlogs() {
  const files = await fs.readdir(DATA_DIR)
  const blogs = []
  for (const f of files) {
    if (f.endsWith('.json')) {
      const data = JSON.parse(await fs.readFile(path.join(DATA_DIR, f), 'utf-8'))
      blogs.push({
        id: data.id,
        title: data.title || '未命名',
        status: data.status,
        updatedAt: data.updatedAt
      })
    }
  }
  blogs.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  return blogs
}

export async function getBlog(id) {
  const filePath = path.join(DATA_DIR, `${id}.json`)
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf-8'))
  } catch { return null }
}

export async function saveBlog(blog) {
  blog.updatedAt = new Date().toISOString()
  const filePath = path.join(DATA_DIR, `${blog.id}.json`)
  await fs.writeFile(filePath, JSON.stringify(blog, null, 2), 'utf-8')
  return blog
}

export async function deleteBlog(id) {
  const filePath = path.join(DATA_DIR, `${id}.json`)
  try { await fs.unlink(filePath) } catch {}
}

export async function saveImage(id, filename, buffer) {
  const ext = path.extname(filename) || '.png'
  const savedName = `${id}-${Date.now()}${ext}`
  const filePath = path.join(IMAGES_DIR, savedName)
  await fs.writeFile(filePath, buffer)
  return `/data/images/${savedName}`
}
