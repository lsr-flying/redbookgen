import React, { useState, useCallback } from 'react'

function formatPrompt(text) {
  return (text || '').replace(/(前景层|中景层|背景层|前后层叠|画面氛围|互动情节|安全合规|【)/g, '\n$1').trim()
}

export default function ImageGenModal({ prompt, onClose, onGenerate, onSave }) {
  const [editedPrompt, setEditedPrompt] = useState(() => formatPrompt(prompt))
  const [generating, setGenerating] = useState(false)
  const [imageUrl, setImageUrl] = useState(null)
  const [error, setError] = useState(null)
  const [showResult, setShowResult] = useState(false)

  const handleGenerate = async () => {
    if (!editedPrompt.trim()) return
    setGenerating(true)
    setError(null)
    setShowResult(false)
    try {
      const url = await onGenerate(editedPrompt.trim())
      setImageUrl(url)
      setShowResult(true)
      setGenerating(false)
    } catch (e) {
      setError(e.message || '生成失败')
      setGenerating(false)
    }
  }

  const handleUseImage = () => {
    if (imageUrl && onSave) onSave(imageUrl)
    onClose()
  }

  const handleModify = () => {
    setShowResult(false)
  }

  const handleDownload = () => {
    if (!imageUrl) return
    const a = document.createElement('a')
    a.href = imageUrl
    a.download = 'generated-image.png'
    a.click()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content img-gen" onClick={e => e.stopPropagation()}>
        {generating ? (
          <div className="modal-gen-status">
            <div className="gen-spinner-large" />
            <div className="modal-gen-text">🖼️ 正在生成图片...</div>
            <div className="modal-gen-sub">请耐心等待，这可能需要 10-30 秒</div>
            <button className="btn btn-outline" style={{ marginTop: 20 }} onClick={onClose}>取消生成</button>
          </div>
        ) : (
          <>
            <div className="modal-header">
              <h3>🎨 AI 生成图片</h3>
              <button className="modal-close" onClick={onClose}>✕</button>
            </div>
            <div className="img-gen-body">
              <div className="img-gen-preview">
                <div className="igp-label">
                  {imageUrl ? '生成结果' : '预览'}
                </div>
                <div className="igp-phone">
                  {imageUrl ? (
                    <img src={imageUrl} alt="生成结果" className="igp-image" onError={(e) => { e.target.style.display = 'none' }} />
                  ) : (
                    <div className="igp-img-placeholder">🖼️</div>
                  )}
                  <div className="igp-content">
                    {prompt ? prompt.split(/前景层|中景层|背景层/)[0].trim() : ''}
                  </div>
                </div>
                {imageUrl && (
                  <div className="igp-actions">
                    <button className="btn btn-sm btn-outline" onClick={handleDownload}>⬇ 下载</button>
                    <button className="btn btn-sm btn-outline" onClick={() => { navigator.clipboard.writeText(imageUrl) }}>📋 复制链接</button>
                  </div>
                )}
              </div>
              <div className="img-gen-editor">
                {showResult ? (
                  <div className="igp-result-area">
                    <div className="igp-satisfaction">
                      <div className="igp-sat-text">✅ 图片已生成</div>
                      <p className="modal-desc">是否满意？不满意可修改提示词重新生成</p>
                    </div>
                    <div className="igp-sat-buttons">
                      <button className="btn btn-secondary" onClick={handleModify}>
                        ✏️ 修改提示词
                      </button>
                      <button className="btn btn-outline" onClick={onClose}>
                        取消
                      </button>
                      <button className="btn btn-primary" onClick={handleUseImage}>
                        ✅ 使用图片
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="modal-label">图片生成提示词</div>
                    <p className="modal-desc">修改描述后点击确认生成</p>
                    <textarea className="modal-textarea img-gen-textarea"
                      value={editedPrompt}
                      onChange={e => setEditedPrompt(e.target.value)}
                      placeholder="输入图片描述..." />
                    {error && <div className="modal-error">⚠ {error}</div>}
                    <div className="modal-footer" style={{ padding: '8px 0 0' }}>
                      <button className="btn btn-secondary" onClick={onClose}>取消</button>
                      <button className="btn btn-primary" onClick={handleGenerate} disabled={!editedPrompt.trim()}>
                        ✨ 确认生成
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
