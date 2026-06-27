import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const cache = {}

async function readFile(filePath) {
  if (cache[filePath]) return cache[filePath]
  const content = await fs.readFile(filePath, 'utf-8')
  cache[filePath] = content
  return content
}

export async function getStylePrompt(id) {
  try {
    return await readFile(path.join(__dirname, `style/${id}.md`))
  } catch { return '' }
}

export async function getTonePrompt(id) {
  try {
    return await readFile(path.join(__dirname, `tone/${id}.md`))
  } catch { return '' }
}

export async function getLayoutPrompt(id) {
  try {
    return await readFile(path.join(__dirname, `layout/${id}.md`))
  } catch { return '' }
}

export async function getBasePrompt(name) {
  try {
    return await readFile(path.join(__dirname, `base/${name}.md`))
  } catch { return '' }
}

export async function getImageRequirements() {
  try {
    return await readFile(path.join(__dirname, `image/requirements.md`))
  } catch { return '' }
}

export function clearCache() {
  Object.keys(cache).forEach(k => delete cache[k])
}
