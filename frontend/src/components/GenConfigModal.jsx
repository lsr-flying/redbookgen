import React, { useState, useEffect, useRef } from 'react'

const PHASES = [
  { id: 'phase-0', label: '分析需求' },
  { id: 'phase-1', label: '创作初稿' },
  { id: 'phase-1.5', label: '审校优化' },
  { id: 'phase-2', label: '风格适配' },
  { id: 'phase-2.5', label: '爆款评估' },
  { id: 'phase-3', label: '配图生成' }
]

const LAYOUTS = [
  { id: 'dialogue', label: '💬 角色对话', desc: '角色对话解释概念' },
  { id: 'story', label: '📖 故事场景', desc: '完整场景代入感强' },
  { id: 'text_illustration', label: '🖼️ 文字+插图', desc: '大字标题配插图' },
  { id: 'chart', label: '📊 数据图表', desc: 'K线/饼图为主视觉' },
  { id: 'checklist', label: '✅ 清单列表', desc: '逐条列举配图标' },
]

const STYLES = [
  { id: 'cartoon', label: '🎨 卡通插画' },
  { id: 'realistic', label: '📸 写实摄影' },
  { id: 'watercolor', label: '✏️ 手绘水彩' },
  { id: 'chinese', label: '🏮 国潮插画' },
  { id: 'infographic', label: '📐 极简信息图' },
]

const TONES = [
  { id: 'playful', label: '😊 俏皮轻松' },
  { id: 'professional', label: '🎓 专业严谨' },
  { id: 'warm', label: '🤗 温暖治愈' },
  { id: 'guide', label: '📋 干货攻略' },
  { id: 'friendly', label: '🗣️ 朋友闲聊' },
]

const BODY_LENGTHS = [
  { id: 'brief', label: '✂️ 精简', desc: '约50字' },
  { id: 'moderate', label: '📄 适中', desc: '约200字' },
  { id: 'detailed', label: '📚 详细', desc: '约400字' },
]

const bodyWordCount = { brief: 50, moderate: 200, detailed: 400 }

const IMAGE_TEXTS = [
  { id: 'separate', label: '📝 图文分离', desc: '图片仅配图' },
  { id: 'mixed', label: '🔀 混合', desc: '文案可在图片上' },
]

export default function GenConfigModal({ blog, prompt, initialConfig, reason, onClose, onStartGeneration, skipConfig }) {
  const [config, setConfig] = useState(initialConfig || {})
  const [generating, setGenerating] = useState(false)
  const hasInteracted = useRef(false)

  const update = (key, val) => {
    hasInteracted.current = true
    setConfig(prev => ({ ...prev, [key]: val }))
  }

  useEffect(() => {
    if (initialConfig && !hasInteracted.current) {
      setConfig(prev => ({ ...prev, ...initialConfig }))
    }
  }, [initialConfig])

  useEffect(() => {
    if (skipConfig && !generating) {
      setGenerating(true)
      onStartGeneration(config)
    }
  }, [skipConfig]) // eslint-disable-line

  useEffect(() => {
    if (blog.isGenerating) setGenerating(true)
    else if (blog.currentPhase === 'completed' && generating) {
      onClose()
    }
  }, [blog.isGenerating, blog.currentPhase, generating, onClose])

  const handleCancel = () => {
    if (generating) {
      setGenerating(false)
    } else {
      onClose()
    }
  }

  const handleStart = () => {
    setGenerating(true)
    onStartGeneration(config)
  }

  const getPhaseStatus = (phaseId) => {
    if (!blog.currentPhase) return ''
    const idx = PHASES.map(p => p.id)
    const curIdx = idx.indexOf(blog.currentPhase)
    const thisIdx = idx.indexOf(phaseId)
    if (blog.currentPhase === 'completed') return 'completed'
    if (thisIdx < curIdx) return 'completed'
    if (thisIdx === curIdx) return 'active'
    return ''
  }

  return (
    <div className="modal-overlay" onClick={generating ? undefined : onClose}>
      <div className="genconfig-modal" onClick={e => e.stopPropagation()}>
        {generating ? (
          <div className="genconfig-progress">
            <div className="gen-spinner" />
            <div className="genconfig-phase-text">{blog.phaseMessage || '生成中...'}</div>
            <div className="genconfig-phases">
              {PHASES.map(p => {
                const status = getPhaseStatus(p.id)
                const icon = status === 'completed' ? '✅' : status === 'active' ? '⏳' : '⬜'
                return (
                  <div key={p.id} className={`genconfig-phase-item ${status}`}>
                    <span className="genconfig-phase-icon">{icon}</span>
                    <span>{p.label}</span>
                  </div>
                )
              })}
            </div>
            <div className="gen-progress-bar" style={{ width: '100%', maxWidth: 300 }}>
              <div className="gen-progress-fill" style={{
                width: `${((PHASES.findIndex(p => p.id === blog.currentPhase) + 1) / 6) * 100}%`
              }} />
            </div>
            <button className="btn btn-outline" style={{ marginTop: 16 }} onClick={handleCancel}>
              取消返回配置
            </button>
          </div>
        ) : (
          <>
            <div className="genconfig-header">
              <h3>🎨 生成小红书笔记</h3>
              <button className="modal-close" onClick={onClose}>✕</button>
            </div>
            <div className="genconfig-body">
              <div className="genconfig-topic">
                <label>📝 主题</label>
                <div className="genconfig-topic-text">{prompt}</div>
              </div>
              {reason && <div className="genconfig-reason">💡 AI推荐：{reason}</div>}

              <div className="genconfig-section">
                <label>画面构型</label>
                <div className="genconfig-option-row">
                  {LAYOUTS.map(o => (
                    <span key={o.id}
                      className={`genconfig-chip ${config.layout === o.id ? 'active' : ''}`}
                      onClick={() => update('layout', o.id)}
                      title={o.desc}>{o.label}</span>
                  ))}
                </div>
              </div>

              <div className="genconfig-section">
                <label>视觉风格</label>
                <div className="genconfig-option-row">
                  {STYLES.map(o => (
                    <span key={o.id}
                      className={`genconfig-chip ${config.style === o.id ? 'active' : ''}`}
                      onClick={() => update('style', o.id)}>{o.label}</span>
                  ))}
                </div>
              </div>

              <div className="genconfig-section">
                <label>内容调性</label>
                <div className="genconfig-option-row">
                  {TONES.map(o => (
                    <span key={o.id}
                      className={`genconfig-chip ${config.tone === o.id ? 'active' : ''}`}
                      onClick={() => update('tone', o.id)}>{o.label}</span>
                  ))}
                </div>
              </div>

              <div className="genconfig-section">
                <label>正文</label>
                <div className="genconfig-option-row" style={{ marginBottom: 4 }}>
                  {BODY_LENGTHS.map(o => (
                    <span key={o.id}
                      className={`genconfig-chip ${config.bodyLength === o.id ? 'active' : ''}`}
                      onClick={() => update('bodyLength', o.id)}>
                      {o.label} <span style={{ color: '#aaa', fontSize: 10 }}>{o.desc}</span>
                    </span>
                  ))}
                </div>
                <div className="genconfig-page-row">
                  <span style={{ fontSize: 11, color: '#999' }}>字数</span>
                  <button className="btn btn-outline btn-sm" onClick={() => {
                    const cur = bodyWordCount[config.bodyLength || 'moderate']
                    const v = Math.max(50, cur - 50)
                    const id = v <= 100 ? 'brief' : v <= 300 ? 'moderate' : 'detailed'
                    update('bodyLength', id)
                  }}>−</button>
                  <span className="page-count-value">{bodyWordCount[config.bodyLength || 'moderate']}</span>
                  <button className="btn btn-outline btn-sm" onClick={() => {
                    const cur = bodyWordCount[config.bodyLength || 'moderate']
                    const v = Math.min(500, cur + 50)
                    const id = v <= 100 ? 'brief' : v <= 300 ? 'moderate' : 'detailed'
                    update('bodyLength', id)
                  }}>+</button>
                </div>
              </div>

              <div className="genconfig-section">
                <label>图文关系</label>
                <div className="genconfig-option-row">
                  {IMAGE_TEXTS.map(o => (
                    <span key={o.id}
                      className={`genconfig-chip ${config.imageText === o.id ? 'active' : ''}`}
                      onClick={() => update('imageText', o.id)}
                      title={o.desc}>{o.label}</span>
                  ))}
                </div>
              </div>

              <div className="genconfig-section">
                <label>页数</label>
                <div className="genconfig-page-row">
                  <button className="btn btn-outline btn-sm" onClick={() => update('pagesCount', Math.max(3, (config.pagesCount || 7) - 1))}>−</button>
                  <span className="page-count-value">{config.pagesCount || 7}</span>
                  <button className="btn btn-outline btn-sm" onClick={() => update('pagesCount', Math.min(15, (config.pagesCount || 7) + 1))}>+</button>
                </div>
              </div>
            </div>
            <div className="genconfig-footer">
              <button className="btn btn-secondary" onClick={onClose}>取消</button>
              <button className="btn btn-primary" onClick={handleStart}>✨ 开始生成</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
