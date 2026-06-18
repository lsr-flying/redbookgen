import React, { useState } from 'react'

function formatPrompt(text) {
  return (text || '').replace(/(前景层|中景层|背景层|前后层叠|画面氛围|互动情节|安全合规|【)/g, '\n$1').trim()
}

export default function ImageGenModal({ prompt, onClose, onGenerate }) {
  const [editedPrompt, setEditedPrompt] = useState(() => formatPrompt(prompt))
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState(null)

  const handleGenerate = async () => {
    if (!editedPrompt.trim()) return
    setGenerating(true)
    setError(null)
    try {
      await onGenerate(editedPrompt.trim())
      onClose()
    } catch (e) {
      setError(e.message || '生成失败')
      setGenerating(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={generating ? undefined : onClose}>
      <div className="modal-content wide" onClick={e => e.stopPropagation()}>
        {generating ? (
          <div className="modal-gen-status">
            <div className="gen-spinner-large" />
            <div className="modal-gen-text">🖼️ 正在生成图片...</div>
            <div className="modal-gen-sub">请耐心等待，这可能需要 10-30 秒</div>
          </div>
        ) : (
          <>
            <div className="modal-header">
              <h3>🎨 AI 生成图片</h3>
              <button className="modal-close" onClick={onClose}>✕</button>
            </div>
            <div className="modal-body">
              <label className="modal-label">图片描述 Prompt</label>
              <p className="modal-desc">可在此编辑或优化描述，确认后生成配图</p>
              <textarea className="modal-textarea gen-prompt-input"
                value={editedPrompt}
                onChange={e => setEditedPrompt(e.target.value)}
                placeholder="输入图片描述..." />
              {error && <div className="modal-error">⚠ {error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={onClose}>取消</button>
              <button className="btn btn-primary" onClick={handleGenerate} disabled={!editedPrompt.trim()}>
                ✨ 确认生成
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
