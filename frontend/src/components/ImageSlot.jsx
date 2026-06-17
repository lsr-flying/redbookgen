import React, { useRef, useState } from 'react'

export default function ImageSlot({ page, onUpload, onUpdate }) {
  const fileInputRef = useRef(null)
  const [copied, setCopied] = useState(false)

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(page.imagePrompt || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handlePaste = async (e) => {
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
      <div className="image-slot has-image" onClick={() => fileInputRef.current?.click()}>
        <img src={page.imageUrl} alt="配图" />
        <div className="reupload-hint">点击替换图片</div>
        {page.imagePrompt && (
          <button className="copy-btn-overlay" onClick={(e) => { e.stopPropagation(); handleCopyPrompt() }}>
            {copied ? '✅' : '📋 复制Prompt'}
          </button>
        )}
        <button className="remove-btn" onClick={(e) => { e.stopPropagation(); onUpdate(page.id, { imageUrl: null }) }}>✕</button>
        <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(page.id, f) }} />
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
          <div>
            <button className="copy-btn" onClick={(e) => { e.stopPropagation(); handleCopyPrompt() }}>
              {copied ? '✅ 已复制' : '📋 复制图片Prompt'}
            </button>
            <div className="prompt-preview">{page.imagePrompt}</div>
          </div>
        )}
      </div>
      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(page.id, f) }} />
    </div>
  )
}
