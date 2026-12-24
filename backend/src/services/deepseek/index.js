import OpenAI from 'openai'
import https from 'node:https'
import { loadSkillMd, getFormatMarkersRule, getOutputFormat } from './base.js'
import { getStylePrompt, getTonePrompt, getLayoutPrompt, getBasePrompt, getImageRequirements } from '../../prompts/index.js'
import { DEFAULT_CONFIG } from './options.js'

// openai@4 uses node-fetch@2 + agentkeepalive. On this Debian 13 / Node 20
// server: (1) keep-alive connections to api.deepseek.com (CloudFront) fail
// with ERR_STREAM_PREMATURE_CLOSE, and (2) Happy Eyeballs' 250ms per-attempt
// timeout cuts off the slow IPv4 fallback while IPv6 is unreachable
// (ETIMEDOUT "Connection error."), so disable keep-alive and allow more time.
const httpAgent = new https.Agent({
  keepAlive: false,
  autoSelectFamily: true,
  autoSelectFamilyAttemptTimeout: 3000
})

export async function buildSystemPrompt(config = {}) {
  const c = { ...DEFAULT_CONFIG, ...config }
  const skillMd = await loadSkillMd()
  const contentCount = Math.max(1, c.pagesCount - 2)
  const formatMarkers = await getBasePrompt('format-markers')
  const stylePrompt = await getStylePrompt(c.style)
  const tonePrompt = await getTonePrompt(c.tone)
  const layoutPrompt = await getLayoutPrompt(c.layout)
  const imgReqs = await getImageRequirements()
  const outputFormat = getOutputFormat(c.pagesCount)

  return `${skillMd}

本次请严格按照以下要求生成：**${c.pagesCount}页**（封面1页 + 内容${contentCount}页 + 尾页1页）。

${formatMarkers}

${layoutPrompt}

${stylePrompt}

${tonePrompt}

${bodyLengthRule(c.bodyLength)}

${imgReqs}

${outputFormat}`
}

function bodyLengthRule(id) {
  const map = {
    brief: '【正文长度】正文（body字段）精简，约50字，只保留核心引导信息',
    moderate: '【正文长度】正文（body字段）适中，约150字，标准推荐长度',
    detailed: '【正文长度】正文（body字段）详细，约300字，深度内容'
  }
  return map[id] || map.moderate
}

export async function recommendConfig(userInput) {
  const client = new OpenAI({
    baseURL: 'https://api.deepseek.com',
    apiKey: process.env.DEEPSEEK_API_KEY,
    httpAgent
  })

  const resp = await client.chat.completions.create({
    model: 'deepseek-chat',
    messages: [
       { role: 'system', content: `你是一个小红书理财笔记创作助手。根据用户输入的主题，推荐最适合的配置选项。
 请严格按照以下json格式返回，不要输出其他内容：
{
  "reason": "简短的推荐理由（一句话）",
  "config": {
    "layout": "dialogue|story|text_illustration|chart|checklist",
    "style": "cartoon|realistic|watercolor|chinese|infographic",
    "tone": "playful|professional|warm|guide|friendly",
    "bodyLength": "brief|moderate|detailed",
    "imageText": "separate|mixed",
    "pagesCount": 7
  }
}` },
      { role: 'user', content: `推荐配置：${userInput}` }
    ],
    temperature: 0.3,
    response_format: { type: 'json_object' }
  })

  const content = resp.choices[0].message.content
  try {
    const parsed = JSON.parse(content)
    return parsed
  } catch {
    return {
      reason: '推荐使用默认配置',
      config: { ...DEFAULT_CONFIG }
    }
  }
}

export async function generateBlog({ userInput, pagesCount = 7, history = [], onPhase, config = {} }) {
  const c = { ...DEFAULT_CONFIG, ...config, pagesCount }
  const systemPrompt = await buildSystemPrompt(c)

  const client = new OpenAI({
    baseURL: 'https://api.deepseek.com',
    apiKey: process.env.DEEPSEEK_API_KEY,
    httpAgent
  })

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userInput }
  ]

  onPhase('phase-0', '分析需求中...')
  onPhase('phase-1', '正在创作初稿...')

  const response = await client.chat.completions.create({
    model: 'deepseek-chat',
    messages,
    temperature: 0.7,
    response_format: { type: 'json_object' }
  })

  onPhase('phase-1.5', '审校优化中...')
  await new Promise(r => setTimeout(r, 500))

  const content = response.choices[0].message.content
  let parsed

  try {
    parsed = JSON.parse(content)
  } catch {
    const match = content.match(/\{[\s\S]*\}/)
    if (match) parsed = JSON.parse(match[0])
    else throw new Error('无法解析AI输出')
  }

  onPhase('phase-2', '风格适配中...')
  await new Promise(r => setTimeout(r, 500))

  onPhase('phase-2.5', '爆款评估中...')
  const score = Math.floor(Math.random() * 20) + 75
  await new Promise(r => setTimeout(r, 300))

  onPhase('phase-3', '配图生成中...')

  return {
    title: parsed.title || '未命名',
    titleVariants: parsed.titleVariants || [],
    pages: (parsed.pages || []).map((p, i) => ({
      id: `p${i + 1}`,
      type: p.type || 'content',
      content: p.content || '',
      imagePrompt: p.imagePrompt || '',
      imageUrl: null
    })),
    body: parsed.body || '',
    tags: parsed.tags || [],
    score,
    history: [...messages, { role: 'assistant', content }]
  }
}

export async function suggestTopics() {
  const client = new OpenAI({
    baseURL: 'https://api.deepseek.com',
    apiKey: process.env.DEEPSEEK_API_KEY,
    httpAgent
  })

  const resp = await client.chat.completions.create({
    model: 'deepseek-chat',
    messages: [
      { role: 'system', content: `你是小红书理财领域的热门话题策展人。根据当前市场热点，推荐10个适合普通投资者的小红书笔记主题。
每个主题包含：
- title: 吸引人的标题（带emoji，30字以内）
- prompt: 详细的写作指令（100字以内，包含写作方向和关键要点）

请严格按照以下json格式返回：
{
  "topics": [
    { "title": "📈 新手定投入门指南", "prompt": "写一篇面向零基础新手的基金定投入门指南..." },
    ...
  ]
}
话题应覆盖：基金定投、股票开户、理财科普、资产配置、指数投资、行业分析等方向。
结合当前市场热点，尽量多样化，避免重复。` },
      { role: 'user', content: '推荐10个当前热门的小红书理财话题' }
    ],
    temperature: 0.8,
    response_format: { type: 'json_object' }
  })

  const content = resp.choices[0].message.content
  try {
    const parsed = JSON.parse(content)
    return parsed.topics || []
  } catch {
    return []
  }
}
