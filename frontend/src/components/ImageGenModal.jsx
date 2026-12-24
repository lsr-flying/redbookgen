import React, { useState, useRef, useEffect } from 'react'
import { apiFetch } from '../lib/api.js'

function formatPrompt(text) {
  return (text || '').replace(/(前景层|中景层|背景层|前后层叠|画面氛围|互动情节|安全合规|【)/g, '\n$1').trim()
}

export default function ImageGenModal({ prompt, onClose, onGenerate, onSave }) {
  const [editedPrompt, setEditedPrompt] = useState(() => formatPrompt(prompt))
  const [generating, setGenerating] = useState(false)
  const [imageUrl, setImageUrl] = useState(null)
  const [error, setError] = useState(null)
  const [showResult, setShowResult] = useState(false)
  const [refImage, setRefImage] = useState(null)
  const [refImageData, setRefImageData] = useState(null)
  const [sysImages, setSysImages] = useState([])
  const [previewRef, setPreviewRef] = useState(null)
  const fileRef = useRef(null)

  useEffect(() => {
    apiFetch('/api/reference-images').then(r => r.json()).then(d => {
      setSysImages(d.images || [])
    }).catch(() => {})
  }, [])

  const toggleRefImage = (url) => {
    if (refImage === url && !refImageData) {
      setRefImage(null)
    } else {
      setRefImage(url)
      setRefImageData(null)
    }
  }

  const handleUploadRef = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setRefImageData(reader.result)
      setRefImage(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const handleGenerate = async () => {
    if (!editedPrompt.trim()) return
    setGenerating(true)
    setError(null)
    setShowResult(false)
    try {
      const ref = refImageData || refImage || undefined
      const url = await onGenerate(editedPrompt.trim(), ref)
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

  const handleModify = () => setShowResult(false)

  const handleDownload = () => {
    if (!imageUrl) return
    const a = document.createElement('a')
    a.href = imageUrl; a.download = 'generated-image.png'; a.click()
  }

  return (
    <div className="modal-overlay">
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
                <div className="igp-label">{imageUrl ? '生成结果' : '预览'}</div>
                <div className="igp-phone">
                  {imageUrl ? (
                    <img src={imageUrl} alt="生成结果" className="igp-image" onError={(e) => { e.target.style.display = 'none' }} />
                  ) : (
                    <div className="igp-img-placeholder">🖼️</div>
                  )}
                  {!imageUrl && (
                    <div className="igp-content">
                      {prompt ? prompt.split(/前景层|中景层|背景层/)[0].trim() : ''}
                    </div>
                  )}
                </div>
                {imageUrl && (
                  <div className="igp-actions">
                    <button className="btn btn-sm btn-outline" onClick={handleDownload}>⬇ 下载</button>
                    <button className="btn btn-sm btn-outline" onClick={() => navigator.clipboard.writeText(imageUrl)}>📋 复制链接</button>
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
                      <button className="btn btn-secondary" onClick={handleModify}>✏️ 修改提示词</button>
                      <button className="btn btn-outline" onClick={onClose}>取消</button>
                      <button className="btn btn-primary" onClick={handleUseImage}>✅ 使用图片</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="modal-label">图片生成提示词</div>
                    <textarea className="modal-textarea img-gen-textarea"
                      value={editedPrompt}
                      onChange={e => setEditedPrompt(e.target.value)}
                      placeholder="输入图片描述..." />

                    <div className="modal-label" style={{ marginTop: 12 }}>参考图片（可选）</div>
                    <p className="modal-desc">点击缩略图选中/取消，点击名称放大查看</p>
                    <div className="ref-image-selector">
                      {sysImages.map(img => (
                        <div key={img.id}
                          className={`ref-image-thumb ${refImage === `/reference-images/${img.file}` && !refImageData ? 'active' : ''}`}
                          onClick={() => toggleRefImage(`/reference-images/${img.file}`)}>
                          <img src={`/reference-images/${img.file}`} alt={img.name} />
                          <span className="ref-image-name"
                            onClick={(e) => { e.stopPropagation(); setPreviewRef(`/reference-images/${img.file}`) }}
                          >{img.name}</span>
                        </div>
                      ))}
                      <div className="ref-image-thumb upload" onClick={() => fileRef.current?.click()}>
                        <span>+</span>
                      </div>
                      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUploadRef} />
                    </div>
                    {refImage && (
                      <div className="ref-image-hint">
                        ✅ 已选参考图 · <span className="ref-image-view-link" onClick={() => setPreviewRef(refImage.startsWith('data:') ? refImage : refImage)}>点击查看大图</span> · <span className="ref-image-view-link" onClick={() => { setRefImage(null); setRefImageData(null) }}>取消</span>
                      </div>
                    )}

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

      {previewRef && (
        <div className="ref-image-viewer" onClick={() => setPreviewRef(null)}>
          <img src={previewRef} alt="大图" onClick={e => e.stopPropagation()} />
          <button className="ref-image-viewer-close" onClick={() => setPreviewRef(null)}>✕</button>
        </div>
      )}
    </div>
  )
}
