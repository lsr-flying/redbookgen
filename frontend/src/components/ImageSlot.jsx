import React, { useRef, useState } from 'react'
import ImageGenModal from './ImageGenModal.jsx'
import { apiFetch } from '../lib/api.js'

export default function ImageSlot({ page, onUpload, onUpdate, onGenerateImage }) {
  const fileInputRef = useRef(null)
  const [copied, setCopied] = useState(false)
  const [imgCopied, setImgCopied] = useState(false)
  const [showGenModal, setShowGenModal] = useState(false)

  const handleCopyPrompt = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(page.imagePrompt || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handleCopyImage = async (e) => {
    e.stopPropagation()
    try {
      const res = await apiFetch(page.imageUrl)
      const blob = await res.blob()
      await navigator.clipboard.write([
        new ClipboardItem({ [blob.type]: blob })
      ])
      setImgCopied(true)
      setTimeout(() => setImgCopied(false), 2000)
    } catch {}
  }

  const handleDownload = (e) => {
    e.stopPropagation()
    const a = document.createElement('a')
    a.href = page.imageUrl
    a.download = `page-${page.id}.png`
    a.click()
  }

  const handlePaste = (e) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) { onUpload(page.id, file); break }
      }
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    const file = e.dataTransfer?.files?.[0]
    if (file && file.type.startsWith('image/')) onUpload(page.id, file)
  }

  if (page.imageUrl) {
    return (
      <div className="image-slot has-image">
        <img src={page.imageUrl} alt="配图" onClick={() => fileInputRef.current?.click()} />
        <div className="image-overlay">
          <span className="overlay-btn gen" onClick={(e) => { e.stopPropagation(); setShowGenModal(true) }}>
            🎨 AI生成
          </span>
          <span className="overlay-btn" onClick={(e) => { e.stopPropagation(); handleCopyPrompt(e) }}>
            {copied ? '✅' : '📋'} 复制提示词
          </span>
          <span className="overlay-btn" onClick={handleCopyImage}>
            {imgCopied ? '✅' : '📋'} 复制图片
          </span>
          <span className="overlay-btn" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click() }}>
            🔄 替换
          </span>
          <span className="overlay-btn" onClick={handleDownload}>
            ⬇ 下载
          </span>
          <span className="overlay-btn remove" onClick={(e) => { e.stopPropagation(); onUpdate(page.id, { imageUrl: null }) }}>
            ✕ 删除
          </span>
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(page.id, f) }} />
        {showGenModal && (
          <ImageGenModal prompt={page.imagePrompt}
            onClose={() => setShowGenModal(false)}
            onGenerate={async (p, ref) => { return await onGenerateImage(page.id, p, ref) }}
            onSave={(url) => onUpdate(page.id, { imageUrl: url })} />
        )}
      </div>
    )
  }

  return (
    <div className="image-slot" onPaste={handlePaste} onDrop={handleDrop}
      onDragOver={e => e.preventDefault()} onClick={() => fileInputRef.current?.click()}>
      <div className="placeholder">
        <div className="icon">🖼️</div>
        <div>粘贴 / 拖拽 / 点击上传图片</div>
        {page.imagePrompt && (
          <div className="prompt-actions">
            <button className="copy-btn" onClick={(e) => { e.stopPropagation(); handleCopyPrompt(e) }}>
              {copied ? '✅ 已复制' : '📋 复制图片提示词'}
            </button>
            <button className="gen-btn" onClick={(e) => { e.stopPropagation(); setShowGenModal(true) }}>
              🎨 AI生成
            </button>
            <div className="prompt-preview">{page.imagePrompt}</div>
          </div>
        )}
      </div>
      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(page.id, f) }} />
      {showGenModal && (
        <ImageGenModal prompt={page.imagePrompt}
          onClose={() => setShowGenModal(false)}
          onGenerate={async (p, ref) => { return await onGenerateImage(page.id, p, ref) }}
          onSave={(url) => onUpdate(page.id, { imageUrl: url })} />
      )}
    </div>
  )
}
