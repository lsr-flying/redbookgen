import React, { useState } from 'react'
import ImageSlot from './ImageSlot.jsx'
import RichContent from './RichContent.jsx'

const TYPE_LABELS = { cover: '封面', content: '正文', footer: '尾页' }

export default function PreviewCard({ page, index, total, onUpdatePage, onUploadImage, onGenerateImage, onPrev, onNext, onDotClick, currentPage }) {
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(page.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  return (
    <div className="carousel-page">
      <div className="page-number">
        <span>{index + 1} / {total}</span>
        <span className="page-type-badge">{TYPE_LABELS[page.type] || page.type}</span>
      </div>
      <ImageSlot
        page={page}
        onUpload={onUploadImage}
        onUpdate={onUpdatePage}
        onGenerateImage={onGenerateImage}
      />
      {total > 1 && (
        <div className="carousel-nav">
          <button onClick={onPrev} disabled={currentPage === 0}>‹</button>
          <div className="carousel-dots">
            {Array.from({length: total}).map((_, i) => (
              <div key={i} className={`carousel-dot ${i === currentPage ? 'active' : ''}`} onClick={() => onDotClick(i)} />
            ))}
          </div>
          <button onClick={onNext} disabled={currentPage === total - 1}>›</button>
        </div>
      )}
      {editing ? (
        <textarea
          className="page-content"
          value={page.content}
          onChange={e => onUpdatePage(page.id, { content: e.target.value })}
          onBlur={() => setEditing(false)}
          autoFocus
        />
      ) : (
        <div className="page-content preview" onClick={() => setEditing(true)}>
          <RichContent text={page.content} />
          <div className="text-toolbar">
            <span className="toolbar-btn" onClick={(e) => { e.stopPropagation(); setEditing(true) }}>✏️ 编辑</span>
            <span className="toolbar-btn" onClick={handleCopy}>{copied ? '✅ 已复制' : '📋 复制'}</span>
          </div>
        </div>
      )}
    </div>
  )
}
