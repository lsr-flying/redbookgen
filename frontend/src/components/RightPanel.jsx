import React, { useState, useEffect, useRef } from 'react'
import PreviewCard from './PreviewCard.jsx'
import RichContent from './RichContent.jsx'

const PHASE_ORDER = ['phase-0','phase-1','phase-1.5','phase-2','phase-2.5','phase-3']

export default function RightPanel({ blog }) {
  const [currentPage, setCurrentPage] = useState(0)
  const [bodyEditing, setBodyEditing] = useState(false)
  const [bodyCopied, setBodyCopied] = useState(false)
  const phoneRef = useRef(null)

  useEffect(() => {
    if (phoneRef.current) phoneRef.current.scrollTop = 0
  }, [currentPage])

  const showPhone = blog.currentBlog || blog.isGenerating

  if (!showPhone) {
    return (
      <div className="right-panel">
        <div style={{ textAlign: 'center', color: '#ccc' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📱</div>
          <div style={{ fontSize: 16 }}>在左侧输入主题，点击"生成"</div>
        </div>
      </div>
    )
  }

  const { pages = [], tags = [] } = blog.currentBlog || { pages: [], tags: [] }
  const totalPages = pages.length

  const handlePrev = () => setCurrentPage(p => Math.max(0, p - 1))
  const handleNext = () => setCurrentPage(p => Math.min(totalPages - 1, p + 1))
  const handleDotClick = (idx) => setCurrentPage(idx)

  return (
    <div className="right-panel" style={{ position: 'relative' }}>
      {blog.isGenerating && (
        <div className="gen-modal-overlay">
          <div className="gen-modal-content">
            <div className="gen-spinner" />
            <div className="gen-phase">{blog.phaseMessage || '生成中...'}</div>
            <div className="gen-progress">
              {PHASE_ORDER.map((pid, i) => {
                const curIdx = PHASE_ORDER.indexOf(blog.currentPhase)
                const done = i < curIdx; const active = i === curIdx
                return (
                  <div key={pid} className={`gen-dot ${done?'done':''} ${active?'active':''}`}>
                    <div className="gen-dot-inner" />
                  </div>
                )
              })}
            </div>
            <div className="gen-progress-bar">
              <div className="gen-progress-fill" style={{ width: `${((PHASE_ORDER.indexOf(blog.currentPhase) + 1) / 6) * 100}%` }} />
            </div>
          </div>
        </div>
      )}
      <div className="rp-layout">
        <div className="rp-phone-col">
          <div className="phone-frame" ref={phoneRef}>
              {pages.map((page, i) => (
                <div key={page.id || i} style={{ display: i === currentPage ? '' : 'none' }}>
                  <PreviewCard page={page} index={i} total={totalPages || 1} currentPage={currentPage}
                    onUpdatePage={blog.updatePage} onUploadImage={blog.uploadImage}
                    onGenerateImage={blog.generateImage}
                    onPrev={handlePrev} onNext={handleNext} onDotClick={handleDotClick} />
                </div>
              ))}
        </div>
        </div>

        {blog.currentBlog && (
        <div className="rp-edit-col">
          <div className="rp-title-area">
            <input className="rp-title-input"
              value={blog.currentBlog.title || ''}
              onChange={e => blog.updateBlog({ title: e.target.value })}
              placeholder="输入标题..." />
            {blog.currentBlog.titleVariants?.length > 0 && (
              <div className="rp-variants">
                {blog.currentBlog.titleVariants.map((v, i) => (
                  <span key={i} className="rp-variant-tag" onClick={() => blog.updateBlog({ title: v })}>
                    {v}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rp-body-area">
            <div className="rp-section-label">
              <span>正文</span>
              <div className="rp-section-actions">
                <span className="rp-section-action" onClick={() => setBodyEditing(!bodyEditing)}>
                  {bodyEditing ? '👁 预览' : '✏️ 编辑'}
                </span>
                {!bodyEditing && (
                  <span className="rp-section-action copy" onClick={async (e) => {
                    e.stopPropagation()
                    try {
                      await navigator.clipboard.writeText(blog.currentBlog.body || '')
                      setBodyCopied(true)
                      setTimeout(() => setBodyCopied(false), 1500)
                    } catch {}
                  }}>{bodyCopied ? '✅ 已复制' : '📋 复制'}
                  </span>
                )}
              </div>
            </div>
            {bodyEditing ? (
              <textarea className="rp-body-textarea"
                value={blog.currentBlog.body || ''}
                onChange={e => blog.updateBlog({ body: e.target.value })}
                autoFocus
                placeholder="支持 **粗体** ##高亮## >>引用<< ===分隔线=== 以及 emoji 🎯💰📈" />
            ) : (
              <div className="rp-body-preview" onClick={() => setBodyEditing(true)}>
                <RichContent text={blog.currentBlog.body || ''} />
              </div>
            )}
          </div>

          <div className="rp-tags-area">
            <div className="rp-section-label">标签</div>
            <div className="rp-tags-list">
              {tags.map((tag, i) => (
                <span key={i} className="tag">
                  #{tag}
                  <span className="tag-remove" onClick={() => { const t = tags.filter((_, j) => j !== i); blog.updateBlog({ tags: t }) }}>×</span>
                </span>
              ))}
              <input className="rp-tag-input" placeholder="添加标签 Enter..."
                onKeyDown={e => { if (e.key === 'Enter' && e.target.value.trim()) { e.preventDefault(); blog.updateBlog({ tags: [...tags, e.target.value.trim()] }); e.target.value = '' } }} />
            </div>
          </div>

          <div className="rp-actions">
            <button className="btn btn-primary" onClick={() => blog.saveCurrentBlog()}>
              {blog.savedMessage || '💾 保存'}
            </button>
            <button className="btn btn-secondary" onClick={() => blog.exportBlog(blog.currentBlog.id)}>📤 导出HTML</button>
            <button className="btn btn-outline" onClick={() => blog.deleteBlog(blog.currentBlog.id)}>🗑 删除</button>
          </div>
        </div>
        )}
      </div>
    </div>
  )
}
