import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
let _skillMd = null

export async function loadSkillMd() {
  if (_skillMd) return _skillMd
  const skillPath = path.resolve(__dirname, '../../../../skill.md')
  _skillMd = await fs.readFile(skillPath, 'utf-8')
  return _skillMd
}

export function getFormatMarkersRule() {
  return `【格式标记要求 — 必须遵守】
文案内容中必须大量使用以下格式标记来美化渲染效果：
- **粗体** → 表示重点强调、核心数字、关键结论（每页至少2-3处）
- ##高亮## → 表示核心关键词、专有名词（每页至少1-2处）
- >>引用<< → 表示金句、名人名言、核心观点（每页至少1处）
- ===分隔线=== → 用于分段（长内容时使用）
- 适当使用emoji表情（💰📈🎯🔥⭐💡🚀🎉✅❌💎🏆）

【正确示例】
"**每月定投1000元**，坚持##复利效应##，30年后竟然变成**220万**！🎉
>>复利是世界第八大奇迹<<
=== 
**别让钱躺银行睡大觉** 💤，学会##资产配置##，让每一分钱都为你工作 💪
>>你不理财，财不理你<<"

【错误示例】
"每月定投1000元，坚持复利效应，30年后变成220万"`
}

export function getOutputFormat(pagesCount) {
  const contentCount = Math.max(1, pagesCount - 2)
  const contentPages = Array(contentCount).fill(0).map((_, i) =>
    i === 0
      ? `    { "type": "content", "content": "**重点数据** ##关键词## 💰\\\\n>>金句<<\\\\n===\\\\n更多内容...", "imagePrompt": "..."}`
      : `    { "type": "content", "content": "...", "imagePrompt": "..."}`
  ).join(',\n')

  return `请严格按照以下json格式输出，不要输出任何其他内容：
【输出格式 — 必须严格遵循】
{
  "title": "最终选定的标题",
  "titleVariants": ["标题1", "标题2", "标题3", "标题4", "标题5"],
  "pages": [
    { "type": "cover", "content": "封面文案\\n**重点** ##关键词## 📈\\n>>金句<<", "imagePrompt": "竖版3:4海报。前景层：上方1/3正中大字标题红色加粗白色描边。中景层相关文案场景。" },
${contentPages},
    { "type": "footer", "content": "推广+CTA+风险提示\\n💎 **核心信息** >>金句<<", "imagePrompt": "竖版3:4海报。温馨信赖感的收尾画面。"}
  ],
  "body": "引导语+正文（必须使用格式标记和emoji）\\n#理财 #投资",
  "tags": ["标签1", "标签2", "标签3"]
}`
}
