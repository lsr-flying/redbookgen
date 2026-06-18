import React, { useState, useEffect } from 'react'

export default function TopicSuggestModal({ onClose, onSelect, onRegenerate }) {
  const [topics, setTopics] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedIdx, setSelectedIdx] = useState(null)

  const load = async () => {
    setLoading(true)
    setSelectedIdx(null)
    try {
      const res = await onRegenerate()
      setTopics(res)
    } catch {}
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="tsp-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>💡 帮你选一个热门主题</h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="tsp-body">
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
              <div className="gen-spinner" style={{ margin: '0 auto 16px' }} />
              <div>正在推荐热门话题...</div>
            </div>
          ) : (
            <div className="tsp-list">
              {topics.map((t, i) => (
                <div key={i}
                  className={`tsp-item ${selectedIdx === i ? 'selected' : ''}`}
                  onClick={() => setSelectedIdx(i)}>
                  <div className="tsp-num">{i + 1}</div>
                  <div>
                    <div className="tsp-title">{t.title}</div>
                    <div className="tsp-desc">{t.prompt}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="tsp-footer">
          <button className="btn btn-secondary" onClick={onClose}>取消</button>
          <button className="btn btn-outline" onClick={load} disabled={loading}>🔄 换一批</button>
          <button className="btn btn-primary" onClick={() => onSelect(topics[selectedIdx])}
            disabled={selectedIdx === null || loading}>
            ✅ 使用这个主题
          </button>
        </div>
      </div>
    </div>
  )
}
