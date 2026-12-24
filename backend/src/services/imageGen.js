import fs from 'fs/promises'
import path from 'path'
import https from 'node:https'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REF_IMAGES = path.resolve(__dirname, '../reference-images')

// Same openai@4 / node-fetch keep-alive workaround as deepseek/index.js:
// disable keep-alive to avoid ERR_STREAM_PREMATURE_CLOSE on this platform.
const httpAgent = new https.Agent({ keepAlive: false })

async function loadRefImage(refImage) {
  if (refImage.startsWith('data:image/')) {
    return refImage
  }
  const filePath = path.resolve(REF_IMAGES, path.basename(refImage))
  try {
    const buffer = await fs.readFile(filePath)
    const ext = path.extname(filePath).slice(1) || 'png'
    return `data:image/${ext};base64,${buffer.toString('base64')}`
  } catch (e) {
    throw new Error(`参考图片读取失败: ${refImage} (文件不存在)`)
  }
}

export async function generateImage(prompt, refImage) {
  const { default: OpenAI } = await import('openai')
  const client = new OpenAI({
    baseURL: process.env.DOUBAO_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3',
    apiKey: process.env.DOUBAO_API_KEY,
    httpAgent
  })

  const params = {
    model: process.env.DOUBAO_MODEL || 'doubao-seedream-4-5-251128',
    prompt,
    size: '2K',
    response_format: 'url',
    extra_body: { watermark: false }
  }

  if (refImage) {
    params.image = await loadRefImage(refImage)
  }

  const resp = await client.images.generate(params)
  return resp.data[0].url
}
