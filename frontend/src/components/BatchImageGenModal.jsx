import React, { useState, useEffect, useRef } from 'react'
import { apiFetch } from '../lib/api.js'

export default function BatchImageGenModal({ pages, onClose, onGenerateOne }) {
  const [items, setItems] = useState([])
  const [sysImages, setSysImages] = useState([])
  const [running, setRunning] = useState(false)
  const [refImage, setRefImage] = useState(null)
  const [refData, setRefData] = useState(null)
  const [previewRef, setPreviewRef] = useState(null)
  const [activeTab, setActiveTab] = useState(0)
  const [stopping, setStopping] = useState(false)
  const cancelled = useRef(false)
  const fileRef = useRef(null)

  useEffect(() => {
    apiFetch('/api/reference-images').then(r => r.json()).then(d => {
      setSysImages(d.images || [])
    }).catch(() => {})
    setItems(pages.map(p => ({
      id: p.id, type: p.type, prompt: p.imagePrompt || '', status: 'pending'
    })))
  }, [pages])

  const updatePrompt = (id, val) => {
    setItems(prev => prev.map(it => it.id === id ? { ...it, prompt: val } : it))
  }

  const handleBatch = async () => {
    cancelled.current = false
    setRunning(true)
    const ref = refData || refImage || undefined
    const ids = items.map(it => it.id)
    const prompts = items.map(it => it.prompt)

    for (let i = 0; i < ids.length; i++) {
      if (cancelled.current) break
      setItems(prev => prev.map(it => it.id === ids[i] ? { ...it, status: 'generating' } : it))
      setActiveTab(i)
      await new Promise(r => setTimeout(r, 200))
      if (cancelled.current) { setItems(prev => prev.map(it => it.id === ids[i] ? { ...it, status: 'pending' } : it)); break }

      try {
        const url = await onGenerateOne(ids[i], prompts[i], ref)
        if (cancelled.current) { setItems(prev => prev.map(it => it.id === ids[i] ? { ...it, status: 'generating', resultUrl: url || it.resultUrl } : it)); break }
        setItems(prev => prev.map(it => it.id === ids[i] ? { ...it, status: 'done', resultUrl: url || it.resultUrl } : it))
      } catch {
        setItems(prev => prev.map(it => it.id === ids[i] ? { ...it, status: 'error' } : it))
      }
    }
    setRunning(false)
  }

  const handleCancel = () => {
    if (running) {
      cancelled.current = true
      setStopping(true)
    } else {
      onClose()
    }
  }

  const handleUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => { setRefData(reader.result); setRefImage(reader.result) }
    reader.readAsDataURL(file)
  }

  const activeItem = items[activeTab]
  const TYPE_LABELS = { cover: '封面', content: '正文', footer: '尾页' }
  const counts = { total: items.length, done: items.filter(it => it.status === 'done').length }
  const STATUS_ICONS = { pending: '⬜', generating: '⏳', done: '✅', error: '❌' }
  const allDone = counts.done === counts.total && counts.total > 0

  return (
    <div className="modal-overlay">
      {previewRef && (
        <div className="ref-image-viewer" onClick={() => setPreviewRef(null)}>
          <img src={previewRef} alt="" onClick={e => e.stopPropagation()} />
          <button className="ref-image-viewer-close" onClick={() => setPreviewRef(null)}>✕</button>
        </div>
      )}
      <div className="batch-img-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>🖼️ 批量生成图片</h3>
          <button className="modal-close" onClick={handleCancel}>✕</button>
        </div>

        <div className="batch-img-body">
          <div className="batch-ref-section">
            <div className="modal-label">参考图片（统一应用于所有页面）</div>
            <div className="ref-image-selector">
              {sysImages.map(img => (
                <div key={img.id}
                  className={`ref-image-thumb ${refImage === `/reference-images/${img.file}` && !refData ? 'active' : ''}`}
                  onClick={() => {
                    if (refImage === `/reference-images/${img.file}` && !refData) setRefImage(null)
                    else { setRefImage(`/reference-images/${img.file}`); setRefData(null) }
                  }}>
                  <img src={`/reference-images/${img.file}`} alt={img.name} />
                  <span className="ref-image-name"
                    onClick={(e) => { e.stopPropagation(); setPreviewRef(`/reference-images/${img.file}`) }}>{img.name}</span>
                </div>
              ))}
              <div className="ref-image-thumb upload" onClick={() => fileRef.current?.click()}>
                <span>+</span>
              </div>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUpload} />
            </div>
            {(refImage || refData) && (
              <div className="ref-image-hint">
                ✅ 已选参考图 · <span className="ref-image-view-link" onClick={() => setPreviewRef((refData || refImage).startsWith('data:') ? (refData || refImage) : (refImage))}>查看大图</span> · <span className="ref-image-view-link" onClick={() => { setRefImage(null); setRefData(null) }}>取消</span>
              </div>
            )}
          </div>

          <div className="modal-label" style={{ marginTop: 4 }}>页面（{counts.done}/{counts.total}）</div>
          <div className="batch-tab-bar">
            {items.map((item, i) => (
              <div key={item.id}
                className={`batch-tab ${i === activeTab ? 'active' : ''} ${item.status} ${item.status === 'generating' ? 'pulse' : ''}`}
                onClick={() => !running && setActiveTab(i)}>
                {item.status === 'generating' ? <span className="batch-spinner" /> : STATUS_ICONS[item.status]} {i + 1}
              </div>
            ))}
          </div>

          {activeItem && (
            <div className={`batch-tab-panel ${activeItem.status}`}>
              <div className="batch-tab-panel-top">
                <span className={`batch-page-badge ${activeItem.type}`}>{TYPE_LABELS[activeItem.type] || activeItem.type}</span>
                <span className="batch-tab-panel-desc">
                  {activeItem.status === 'pending' && '编辑提示词后点击开始生成'}
                  {activeItem.status === 'generating' && '⏳ 正在生成...'}
                  {activeItem.status === 'done' && '✅ 已生成'}
                  {activeItem.status === 'error' && '❌ 生成失败'}
                </span>
              </div>
              {activeItem.resultUrl && (
                <div className="batch-tab-img-wrap">
                  <img src={activeItem.resultUrl} alt={`第${activeTab + 1}页配图`} />
                </div>
              )}
              <textarea className="batch-tab-prompt"
                value={activeItem.prompt}
                onChange={e => {
                  updatePrompt(activeItem.id, e.target.value)
                  e.target.style.height = 'auto'
                  e.target.style.height = e.target.scrollHeight + 'px'
                }}
                disabled={running}
                ref={el => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' } }} />
            </div>
          )}

          {allDone && !running && !stopping && (
            <div className="batch-complete-banner">
              🎉 全部图片已生成并保存到页面，关闭后即可在预览中查看
            </div>
          )}
          {!running && stopping && (
            <div className="batch-complete-banner" style={{ background: '#fff3e0', color: '#e65100' }}>
              ⏹ 已停止生成，已完成的图片已保存
            </div>
          )}
        </div>

        <div className="batch-img-footer">
          {allDone || (stopping && !running) ? (
            <button className="btn btn-primary" onClick={onClose}>✅ 完成，查看效果</button>
          ) : (
            <>
              <button className="btn btn-secondary" onClick={handleCancel} disabled={stopping}>
                {stopping ? '⏹ 正在停止...' : running ? '⏹ 停止生成' : '取消'}
              </button>
              <button className="btn btn-primary" onClick={handleBatch} disabled={running || stopping}>
                {running ? `⏳ 生成中 (${counts.done}/${counts.total})` : `✨ 批量生成图片 (${counts.total - counts.done}张)`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
