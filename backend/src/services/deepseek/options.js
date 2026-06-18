export const LAYOUT_OPTIONS = [
  { id: 'dialogue', label: '💬 角色对话', desc: '角色气泡对话，一问一答解释概念' },
  { id: 'story', label: '📖 故事场景', desc: '一个完整的生活/投资场景，代入感强' },
  { id: 'text_illustration', label: '🖼️ 文字+插图', desc: '大字标题配小插图点缀，清爽干货感' },
  { id: 'chart', label: '📊 数据图表', desc: 'K线/饼图/柱状图为主视觉' },
  { id: 'checklist', label: '✅ 清单列表', desc: '逐条列举，每项配小图标' },
]

export const STYLE_OPTIONS = [
  { id: 'cartoon', label: '🎨 卡通插画', desc: 'Q版扁平矢量，默认风格' },
  { id: 'realistic', label: '📸 写实摄影', desc: '真实质感，适合产品展示' },
  { id: 'watercolor', label: '✏️ 手绘水彩', desc: '柔和晕染，手作温暖感' },
  { id: 'chinese', label: '🏮 国潮插画', desc: '中国风元素，工笔线描' },
  { id: 'infographic', label: '📐 极简信息图', desc: '干净简洁，信息可视化' },
]

export const TONE_OPTIONS = [
  { id: 'playful', label: '😊 俏皮轻松', desc: '口语化，emoji多，像朋友聊天' },
  { id: 'professional', label: '🎓 专业严谨', desc: '数据支撑，术语准确，权威感' },
  { id: 'warm', label: '🤗 温暖治愈', desc: '情感共鸣，鼓励式表达' },
  { id: 'guide', label: '📋 干货攻略', desc: '实操步骤，清单式，实用主义' },
  { id: 'friendly', label: '🗣️ 朋友闲聊', desc: '亲切自然，接地气' },
]

export const BODY_LENGTH_OPTIONS = [
  { id: 'brief', label: '✂️ 精简', desc: '约50字，只留核心引导' },
  { id: 'moderate', label: '📄 适中', desc: '约150字，标准推荐' },
  { id: 'detailed', label: '📚 详细', desc: '约300字，深度内容' },
]

export const IMAGE_TEXT_OPTIONS = [
  { id: 'separate', label: '📝 图文分离', desc: '图片仅配图，正文在下方' },
  { id: 'mixed', label: '🔀 混合', desc: '部分文案在图片上，部分在正文' },
]

export const DEFAULT_CONFIG = {
  layout: 'dialogue',
  style: 'cartoon',
  tone: 'playful',
  bodyLength: 'moderate',
  imageText: 'separate',
  pagesCount: 7
}
