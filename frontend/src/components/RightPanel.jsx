import React, { useState, useEffect, useRef } from 'react'
import PreviewCard from './PreviewCard.jsx'
import RichContent from './RichContent.jsx'
import EditorToolbar from './EditorToolbar.jsx'
import BatchImageGenModal from './BatchImageGenModal.jsx'
import { apiFetch } from '../lib/api.js'

export default function RightPanel({ blog, onPrepare, prepareButtonRef }) {
  const [currentPage, setCurrentPage] = useState(0)
  const [bodyEditing, setBodyEditing] = useState(false)
  const [bodyCopied, setBodyCopied] = useState(false)
  const [previewHtml, setPreviewHtml] = useState(null)
  const [showBatchImg, setShowBatchImg] = useState(false)
  const phoneRef = useRef(null)
  const bodyRef = useRef(null)
  const blogRef = useRef(blog.currentBlog)
  blogRef.current = blog.currentBlog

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
  const canPrepare = !!(blog.currentBlog && blog.currentBlog.status === 'completed' && !blog.isGenerating)

  const handlePrepare = () => {
    if (!blog.currentBlog || blog.currentBlog.status !== 'completed' || blog.isGenerating) return
    if (onPrepare) onPrepare()
  }

  return (
    <div className="right-panel">
      <div className="rp-layout">
        {blog.currentBlog && (
        <div className="rp-top-actions">
          <button className="btn btn-primary" onClick={() => blog.saveCurrentBlog()}>
            {blog.savedMessage || '💾 保存'}
          </button>
            <button className="btn btn-outline" onClick={async () => {
              const res = await apiFetch(`/api/blog/${blog.currentBlog.id}/export`)
              setPreviewHtml(await res.text())
            }}>👁 预览</button>
            <button className="btn btn-outline" onClick={() => setShowBatchImg(true)}>🖼️ 批量生成图片</button>
            <button className="btn btn-outline" onClick={() => blog.deleteBlog(blog.currentBlog.id)}>🗑 删除</button>
            <button
              ref={prepareButtonRef}
              type="button"
              className="btn btn-outline"
              disabled={!canPrepare}
              aria-describedby={!canPrepare ? 'rp-prepare-reason' : undefined}
              onClick={handlePrepare}
            >发布准备</button>
            {!canPrepare && (
              <span
                id="rp-prepare-reason"
                style={{ fontSize: 13, color: '#666', alignSelf: 'center', whiteSpace: 'normal' }}
              >生成完成后可进入发布准备</span>
            )}
        </div>
        )}
        <div className="rp-columns">
        <div className="rp-phone-col">
          <div className="phone-frame" ref={phoneRef}>
              {pages.map((page, i) => (
                <div key={page.id || i} style={{ display: i === currentPage ? '' : 'none' }}>
                  <PreviewCard page={page} index={i} total={totalPages || 1} currentPage={currentPage}
                    onUpdatePage={blog.updatePage} onUploadImage={blog.uploadImage}
                    onGenerateImage={blog.generateImage}
                    onPrev={() => setCurrentPage(p => Math.max(0, p - 1))}
                    onNext={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
                    onDotClick={(idx) => setCurrentPage(idx)} />
                </div>
              ))}
          </div>
        </div>

        {blog.currentBlog && (
        <div className="rp-edit-col no-actions">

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
                <span className="rp-section-action copy" onClick={async (e) => {
                  try {
                    await navigator.clipboard.writeText(blog.currentBlog.body || '')
                    setBodyCopied(true)
                    setTimeout(() => setBodyCopied(false), 1500)
                  } catch {}
                }}>{bodyCopied ? '✅ 已复制' : '📋 复制'}
                </span>
              </div>
            </div>
            {bodyEditing ? (
              <div className="rp-body-edit-wrap">
                <EditorToolbar textareaRef={bodyRef} />
                <textarea className="rp-body-textarea" ref={bodyRef}
                  value={blog.currentBlog.body || ''}
                  onChange={e => blog.updateBlog({ body: e.target.value })}
                  autoFocus
                  placeholder="支持 **粗体** ##高亮## >>引用<< ===分隔线=== 以及 emoji 🎯💰📈" />
              </div>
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
        </div>
        )}
        </div>
      </div>

      {previewHtml && (
        <div className="modal-overlay" onClick={() => setPreviewHtml(null)}>
          <div className="preview-modal" onClick={e => e.stopPropagation()}>
            <div className="preview-modal-header">
              <h3>📱 预览效果</h3>
              <div className="preview-header-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => blog.exportBlog(blog.currentBlog.id)}>📤 导出HTML</button>
                <button className="modal-close" onClick={() => setPreviewHtml(null)}>✕</button>
              </div>
            </div>
            <div className="preview-phone-frame">
              <iframe srcDoc={previewHtml} title="preview" className="preview-iframe" />
            </div>
          </div>
        </div>
      )}

      {showBatchImg && (
        <BatchImageGenModal
          pages={blog.currentBlog?.pages || []}
          onClose={() => { setShowBatchImg(false); if (blog.currentBlog?.id) blog.fetchBlog(blog.currentBlog.id) }}
          onGenerateOne={async (pageId, prompt, ref) => {
            const url = await blog.generateImage(pageId, prompt, ref)
            if (url && blogRef.current) {
              const updatedPages = blogRef.current.pages.map(p =>
                p.id === pageId ? { ...p, imageUrl: url } : p
              )
              blogRef.current = { ...blogRef.current, pages: updatedPages }
              await apiFetch(`/api/blog/${blogRef.current.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pages: updatedPages })
              })
            }
            return url
          }}
        />
      )}
    </div>
  )
}
