import React, { useState, useEffect, useRef } from 'react'
import GenConfigModal from './GenConfigModal.jsx'
import TopicSuggestModal from './TopicSuggestModal.jsx'
import LogoutButton from './LogoutButton.jsx'
import { apiFetch } from '../lib/api.js'

export default function LeftPanel({ blog, onSelectBlog, onNewBlog, onLogout }) {
  const [input, setInput] = useState('')
  const [log, setLog] = useState([])
  const [showConfigModal, setShowConfigModal] = useState(false)
  const [recommended, setRecommended] = useState(null)
  const [hint, setHint] = useState(null)
  const hintTimer = useRef(null)
  const pendingText = useRef('')
  const [skipConfig, setSkipConfig] = useState(false)
  const [showSuggestModal, setShowSuggestModal] = useState(false)
  const [showRecommendLoading, setShowRecommendLoading] = useState(false)
  const regenBusy = useRef(false)

  const showHint = (msg) => {
    setHint(msg)
    if (hintTimer.current) clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setHint(null), 2000)
  }

  useEffect(() => {
    return () => { if (hintTimer.current) clearTimeout(hintTimer.current) }
  }, [])

  const isDuplicate = (text) => {
    if (!text) return false
    return log.some(e => e.text === text || e.text === '续改: ' + text)
  }

  useEffect(() => {
    if (!blog.currentBlog) {
      setInput('')
      setLog([])
      return
    }
    const history = blog.currentBlog.history || []
    const entries = []
    for (const msg of history) {
      if (msg.role !== 'user') continue
      let t = msg.content
      try { const j = JSON.parse(t); t = j.body || j.title || t } catch {}
      if (t.length > 200) t = t.slice(0, 200) + '...'
      entries.push({ type: 'user', text: t, time: new Date().toLocaleTimeString() })
    }
    setLog(entries)
  }, [blog.currentBlog?.id])

  const addLog = (text) => {
    setLog(prev => [...prev, { type: 'user', text, time: new Date().toLocaleTimeString() }])
  }

  const handleGenerate = async () => {
    const text = input.trim()
    if (!text) return
    if (isDuplicate(text)) {
      showHint('⚠ 这句话已经在日志中，请换一个描述')
      return
    }
    pendingText.current = text
    blog.setCurrentBlog(null)
    setShowRecommendLoading(true)
    setRecommended(null)
    blog.recommendConfig(text).then(r => {
      if (r) setRecommended(r)
    }).catch(() => {}).finally(() => {
      setShowRecommendLoading(false)
      setShowConfigModal(true)
    })
  }

  const handleStartGeneration = async (config) => {
    const text = pendingText.current
    if (!text) return
    await blog.generate(text, null, config)
    addLog(text)
    setInput('')
  }

  const handleRegenStart = async (config) => {
    const text = pendingText.current
    if (!text || regenBusy.current) return
    regenBusy.current = true
    try {
      await blog.generate(text, blog.currentBlog.id, config)
      addLog('续改: ' + text)
      setInput('')
    } finally {
      regenBusy.current = false
    }
  }

  const handleRegenerate = async () => {
    const text = input.trim()
    if (!text || !blog.currentBlog || regenBusy.current) return
    if (isDuplicate(text)) {
      showHint('⚠ 这句话已经在日志中，请换一个描述')
      return
    }
    pendingText.current = text
    const blogConfig = {
      pagesCount: blog.currentBlog.pages?.length || 7,
      layout: 'dialogue',
      style: 'cartoon',
      tone: 'playful',
      bodyLength: 'moderate',
      imageText: 'separate'
    }
    setRecommended({ config: blogConfig, reason: '沿用当前博客配置' })
    setSkipConfig(true)
    setShowConfigModal(true)
  }

  const handleSuggestTopic = async () => {
    try {
      const res = await apiFetch('/api/blog/suggest-topics', { method: 'POST' })
      const data = await res.json()
      return data.topics || []
    } catch { return [] }
  }

  const handleUseTopic = (topic) => {
    if (!topic) return
    setInput(topic.prompt)
    setShowSuggestModal(false)
  }

  const handleSelectChange = async (e) => {
    const val = e.target.value
    if (!val || val === '__new__') onNewBlog()
    else onSelectBlog(val)
  }

  const showGenerateBtn = !blog.currentBlog || blog.currentBlog.status !== 'completed'

  return (
    <div className="left-panel">
      <div className="panel-header">
        <h1>小红书生成器</h1>
        <div className="panel-header-actions">
          <button className="btn btn-outline btn-sm" onClick={() => onNewBlog()}>+ 新建</button>
          {onLogout && <LogoutButton onLogout={onLogout} />}
        </div>
      </div>

      <div className="blog-selector">
        <select value={blog.currentBlog?.id || ''} onChange={handleSelectChange}>
          <option value="">—— 新博客 ——</option>
          {blog.blogList.map(b => (<option key={b.id} value={b.id}>{b.title || '未命名'}</option>))}
          <option value="__new__">+ 新建博客</option>
        </select>
      </div>

      <div className="input-section">
        <button className="btn btn-outline btn-sm btn-suggest" onClick={() => setShowSuggestModal(true)}>
          💡 帮我想一个主题
        </button>
        <textarea value={input} onChange={e => setInput(e.target.value)}
          placeholder="描述你的博客主题...&#10;例如：写一篇适合新手看的基金定投入门指南" />
        <div className="input-actions">
          {showGenerateBtn && (
            <button className="btn btn-primary" onClick={handleGenerate}
              disabled={blog.isGenerating || !input.trim()}>
              {blog.isGenerating ? '生成中...' : '✨ 生成'}
            </button>
          )}
          <button className="btn btn-secondary" onClick={handleRegenerate}
            disabled={blog.isGenerating || !input.trim() || !blog.currentBlog}>
            {blog.isGenerating ? '生成中...' : '🔄 续改优化'}
          </button>
        </div>
        {hint && <div className="input-hint">{hint}</div>}
      </div>

      <div className="log-section">
        <h3>💬 交互日志</h3>
        {log.length === 0 && (
          <div style={{ color: '#ccc', fontSize: 13, textAlign: 'center', marginTop: 20 }}>
            描述主题后点击"生成"
          </div>
        )}
        {log.map((entry, i) => (
          <div key={i} className="log-entry user">
            <div className="log-label">🧑 你 {entry.time}</div>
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

      {showRecommendLoading && (
        <div className="modal-overlay">
          <div className="genconfig-modal" style={{ width: 360, padding: 40, textAlign: 'center' }}>
            <div className="gen-spinner" style={{ margin: '0 auto 16px' }} />
            <div style={{ fontSize: 15, color: '#555' }}>AI 正在分析你的主题...</div>
            <div style={{ fontSize: 12, color: '#999', marginTop: 6 }}>根据你的描述推荐最佳配置</div>
          </div>
        </div>
      )}

      {showSuggestModal && (
        <TopicSuggestModal
          onClose={() => setShowSuggestModal(false)}
          onSelect={handleUseTopic}
          onRegenerate={handleSuggestTopic}
        />
      )}

      {showConfigModal && (
        <GenConfigModal
          blog={blog}
          prompt={pendingText.current}
          initialConfig={recommended?.config}
          reason={recommended?.reason}
          skipConfig={skipConfig}
          onClose={() => { setShowConfigModal(false); setSkipConfig(false) }}
          onStartGeneration={skipConfig ? handleRegenStart : handleStartGeneration}
        />
      )}
    </div>
  )
}
