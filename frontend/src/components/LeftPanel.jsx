import React, { useState, useEffect } from 'react'

const PHASES = [
  { id: 'phase-0', label: 'Phase 0  模式判断' },
  { id: 'phase-1', label: 'Phase 1  初稿创作' },
  { id: 'phase-1.5', label: 'Phase 1.5  审校优化' },
  { id: 'phase-2', label: 'Phase 2  风格迁移+适配' },
  { id: 'phase-2.5', label: 'Phase 2.5  爆款评分' },
  { id: 'phase-3', label: 'Phase 3  配图生成' }
]

export default function LeftPanel({ blog, onSelectBlog, onNewBlog }) {
  const [input, setInput] = useState('')
  const [pagesCount, setPagesCount] = useState(7)
  const [log, setLog] = useState([])

  useEffect(() => {
    if (!blog.currentBlog) {
      setInput('')
      setLog([])
      return
    }
    setInput(blog.currentBlog.originPrompt || '')
    if (blog.currentBlog.pages?.length > 0) {
      setPagesCount(blog.currentBlog.pages.length)
    }

    const history = blog.currentBlog.history || []
    const entries = []
    for (const msg of history) {
      if (msg.role === 'system') continue
      let text = msg.content
      try { const j = JSON.parse(text); text = j.body || j.title || text } catch {}
      if (text.length > 200) text = text.slice(0, 200) + '...'
      entries.push({
        type: msg.role === 'user' ? 'user' : 'ai',
        text,
        time: msg.role === 'user' ? '用户' : 'AI'
      })
    }
    setLog(entries)
  }, [blog.currentBlog?.id])

  const addLog = (type, text) => {
    setLog(prev => [...prev, { type, text, time: new Date().toLocaleTimeString() }])
  }

  const handleGenerate = async () => {
    if (!input.trim()) return
    addLog('user', input)
    setInput('')
    addLog('ai', `开始生成 (${pagesCount}页)...`)
    await blog.generate(input, null, pagesCount)
  }

  const handleRegenerate = async () => {
    if (!input.trim() || !blog.currentBlog) return
    addLog('user', '续改: ' + input)
    setInput('')
    addLog('ai', `开始续改生成 (${pagesCount}页)...`)
    await blog.generate(input, blog.currentBlog.id, pagesCount)
  }

  const handleSelectChange = async (e) => {
    const val = e.target.value
    if (!val || val === '__new__') {
      onNewBlog()
    } else {
      onSelectBlog(val)
    }
  }

  const getPhaseStatus = (phaseId) => {
    if (!blog.currentPhase) return ''
    const phases = PHASES.map(p => p.id)
    const currentIdx = phases.indexOf(blog.currentPhase)
    const thisIdx = phases.indexOf(phaseId)
    if (blog.currentPhase === 'completed') return 'completed'
    if (thisIdx < currentIdx) return 'completed'
    if (thisIdx === currentIdx) return 'active'
    return ''
  }

  return (
    <div className="left-panel">
      <div className="panel-header">
        <h1>小红书生成器</h1>
        <button className="btn btn-outline btn-sm" onClick={() => onNewBlog()}>
          + 新建
        </button>
      </div>

      <div className="blog-selector">
        <select value={blog.currentBlog?.id || ''} onChange={handleSelectChange}>
          <option value="">—— 新博客 ——</option>
          {blog.blogList.map(b => (
            <option key={b.id} value={b.id}>{b.title || '未命名'}</option>
          ))}
          <option value="__new__">+ 新建博客</option>
        </select>
      </div>

      <div className="api-key-section">
        <label>DeepSeek API Key</label>
        <input
          type="password"
          value={blog.apiKey}
          onChange={e => blog.saveApiKey(e.target.value)}
          placeholder="sk-..."
        />
      </div>

      <div className="input-section">
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="描述你的博客主题...&#10;例如：写一篇适合新手看的基金定投入门指南"
        />
        <div className="page-count-row">
          <label>页数</label>
          <div className="page-count-controls">
            <button className="btn btn-outline btn-sm" onClick={() => setPagesCount(p => Math.max(3, p - 1))}>−</button>
            <span className="page-count-value">{pagesCount}</span>
            <button className="btn btn-outline btn-sm" onClick={() => setPagesCount(p => Math.min(15, p + 1))}>+</button>
          </div>
        </div>
        <div className="input-actions">
          <button
            className="btn btn-primary"
            onClick={handleGenerate}
            disabled={blog.isGenerating || !input.trim()}
          >
            {blog.isGenerating ? '生成中...' : '✨ 生成'}
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleRegenerate}
            disabled={blog.isGenerating || !input.trim() || !blog.currentBlog}
          >
            🔄 续改优化
          </button>
        </div>
      </div>

      <div className="progress-section">
        <h3>📊 生成进度 {blog.phaseMessage && `— ${blog.phaseMessage}`}</h3>
        <div className="phase-list">
          {PHASES.map(p => {
            const status = getPhaseStatus(p.id)
            const icon = status === 'completed' ? '✅' : status === 'active' ? '⏳' : '⬜'
            return (
              <div key={p.id} className={`phase-item ${status}`}>
                <span className="phase-icon">{icon}</span>
                {p.label}
              </div>
            )
          })}
        </div>
      </div>

      <div className="log-section">
        <h3>💬 交互日志</h3>
        {log.length === 0 && (
          <div style={{ color: '#ccc', fontSize: 13, textAlign: 'center', marginTop: 20 }}>
            描述主题后点击"生成"
          </div>
        )}
        {log.map((entry, i) => (
          <div key={i} className={`log-entry ${entry.type}`}>
            <div className="log-label">{entry.type === 'ai' ? '🤖 AI' : '🧑 你'} {entry.time}</div>
            {entry.text}
          </div>
        ))}
      </div>

      {blog.error && (
        <div className="error-bar">
          <span>⚠ {blog.error}</span>
          <button onClick={() => blog.setError(null)}>✕</button>
        </div>
      )}
    </div>
  )
}
