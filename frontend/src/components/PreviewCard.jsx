import React from 'react'
import ImageSlot from './ImageSlot.jsx'
import RichContent from './RichContent.jsx'

const TYPE_LABELS = { cover: '封面', content: '正文', footer: '尾页' }

export default function PreviewCard({ page, index, total, onUpdatePage, onUploadImage, onGenerateImage, onPrev, onNext, onDotClick, currentPage }) {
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
      {page.content && <div className="page-caption"><RichContent text={page.content} plain /></div>}
    </div>
  )
}
