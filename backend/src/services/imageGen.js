export async function generateImage(prompt) {
  if (process.env.DOUBAO_API_KEY) {
    return await genDoubao(prompt)
  }
  if (process.env.IMAGE_GEN_KEY) {
    return await genOpenAI(prompt)
  }
  return genPollinations(prompt)
}

async function genDoubao(prompt) {
  const { default: OpenAI } = await import('openai')
  const client = new OpenAI({
    baseURL: process.env.DOUBAO_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3',
    apiKey: process.env.DOUBAO_API_KEY
  })
  const resp = await client.images.generate({
    model: process.env.DOUBAO_MODEL || 'doubao-seedream-4-5-251128',
    prompt,
    size: '2K',
    response_format: 'url',
    extra_body: { watermark: false }
  })
  return resp.data[0].url
}

async function genOpenAI(prompt) {
  const { default: OpenAI } = await import('openai')
  const client = new OpenAI({
    baseURL: process.env.IMAGE_GEN_BASE_URL || 'https://api.openai.com/v1',
    apiKey: process.env.IMAGE_GEN_KEY
  })
  const resp = await client.images.generate({
    model: process.env.IMAGE_GEN_MODEL || 'dall-e-3',
    prompt, n: 1, size: '1024x1792', quality: 'standard'
  })
  return resp.data[0].url
}

function genPollinations(prompt) {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=1344&nofeed=true`
}
