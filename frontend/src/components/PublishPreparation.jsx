import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../lib/api.js'
import './PublishPreparation.css'

const SELECTED_FEEDBACK = '已选择，请使用系统复制；电脑可按 Ctrl/Cmd+C'
const REFUSED_FEEDBACK = '请长按文本并使用系统全选/复制'
const PROTECTED_MEDIA_PREFIXES = ['/data/images/', '/reference-images/']

function isBlank(value) {
  return typeof value !== 'string' || value.trim() === ''
}

// Tags use the app's existing ordered tag strings; remove any leading # run
// before adding exactly one #, and join with single spaces without reordering.
export function deriveTagsText(tags) {
  if (!Array.isArray(tags)) return ''
  return tags
    .filter((tag) => typeof tag === 'string' && tag.trim() !== '')
    .map((tag) => '#' + tag.replace(/^#+/, ''))
    .join(' ')
}

// Exact text contract: keep title/body unchanged, derive tags as above, and
// join nonblank blocks with one blank line. Trim is only used for blankness.
export function derivePreparationText(note) {
  const title = note?.title == null ? '' : String(note.title)
  const body = note?.body == null ? '' : String(note.body)
  const tags = deriveTagsText(note?.tags)
  const allText = [title, body, tags]
    .filter((block) => block.trim() !== '')
    .join('\n\n')
  return { title, body, tags, allText }
}

// Stable session identity for the preparation view. Unrelated fields such as
// updatedAt, history, phase and status do not participate.
export function buildSourceToken(note) {
  if (!note) return ''
  const pages = Array.isArray(note.pages) ? note.pages : []
  return JSON.stringify([
    note.id ?? null,
    note.title ?? null,
    note.body ?? null,
    Array.isArray(note.tags) ? note.tags : [],
    pages.map((page) => [page?.id ?? null, page?.imageUrl ?? null])
  ])
}

// Only same-origin HTTP(S) protected media paths may be rendered/opened.
export function resolveProtectedImageUrl(
  raw,
  origin = typeof window !== 'undefined' ? window.location.origin : ''
) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  let url
  try {
    url = new URL(trimmed, origin)
  } catch {
    return null
  }
  if (url.origin !== origin) return null
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  let decoded
  try {
    decoded = decodeURIComponent(url.pathname)
  } catch {
    return null
  }
  if (!decoded || decoded.includes('\0') || decoded.includes('\\')) return null
  const prefix = PROTECTED_MEDIA_PREFIXES.find(
    (candidate) => decoded.startsWith(candidate) && decoded.length > candidate.length
  )
  if (!prefix) return null
  if (decoded.split('/').some((segment) => segment === '.' || segment === '..')) return null
  return url.href
}

function PreparationImage({ item, checked, onToggleChecked, onFirstImageError }) {
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState(item.resolvedUrl ? 'loading' : 'invalid')

  const handleLoad = () => setStatus('loaded')
  const handleError = () => {
    setStatus('error')
    onFirstImageError()
  }
  const handleRetry = () => {
    setStatus('loading')
    setAttempt((value) => value + 1)
  }

  const checkId = `publish-prep-image-check-${item.ordinal}`

  return (
    <div className="publish-prep-image-card">
      <div className="publish-prep-image-head">
        <span className="publish-prep-image-label">{item.label}</span>
        <span className="publish-prep-page-ref">第 {item.pageIndex + 1} 页</span>
      </div>

      {item.resolvedUrl ? (
        <>
          <img
            key={`${item.rawUrl}-${attempt}`}
            className="publish-prep-img"
            src={item.rawUrl}
            alt={item.label}
            onLoad={handleLoad}
            onError={handleError}
          />
          <div className="publish-prep-image-status" role="status" aria-live="polite">
            {status === 'loading' && '图片加载中…'}
            {status === 'loaded' && '图片已加载，仍需手动长按保存。'}
            {status === 'error' && (
              <span className="publish-prep-image-error">
                图片加载失败；请检查网络或登录状态，可重试或打开原图。
              </span>
            )}
          </div>
          <div className="publish-prep-image-actions">
            {status === 'error' && (
              <button type="button" className="publish-prep-btn" onClick={handleRetry}>
                重试
              </button>
            )}
            <a
              className="publish-prep-link"
              href={item.resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              打开原图
            </a>
          </div>
        </>
      ) : (
        <div className="publish-prep-image-error" role="status">
          图片地址无效或不受支持，无法显示或打开；请返回编辑器检查图片。
        </div>
      )}

      <label className="publish-prep-check" htmlFor={checkId}>
        <input
          id={checkId}
          type="checkbox"
          checked={checked}
          onChange={() => onToggleChecked(item.key)}
        />
        <span className="publish-prep-check-text">
          我已手动保存{item.label}（仅本次准备，不会自动勾选）
        </span>
      </label>
    </div>
  )
}

function TextBlock({
  blockKey,
  label,
  text,
  emptyText,
  feedback,
  onSelectAll,
  textareaRef,
  large
}) {
  const empty = text.trim() === ''
  const labelId = `publish-prep-label-${blockKey}`
  const textareaId = `publish-prep-text-${blockKey}`

  return (
    <section className="publish-prep-text-block" aria-labelledby={labelId}>
      <div className="publish-prep-text-head">
        <label className="publish-prep-text-label" id={labelId} htmlFor={empty ? undefined : textareaId}>
          {label}
        </label>
        <button
          type="button"
          className="publish-prep-btn"
          disabled={empty}
          onClick={() => onSelectAll(blockKey)}
        >
          全选
        </button>
      </div>
      {empty ? (
        <p className="publish-prep-empty">{emptyText}</p>
      ) : (
        <textarea
          id={textareaId}
          ref={textareaRef}
          className={`publish-prep-textarea${large ? ' publish-prep-textarea-large' : ''}`}
          readOnly
          value={text}
          rows={large ? 10 : blockKey === 'title' ? 2 : 3}
          spellCheck={false}
          aria-label={label}
        />
      )}
      {feedback && (
        <p className="publish-prep-feedback" role="status" aria-live="polite">
          {feedback}
        </p>
      )}
    </section>
  )
}

export default function PublishPreparation({ note, onClose }) {
  const headingRef = useRef(null)
  const cardRef = useRef(null)
  const overlayRef = useRef(null)
  const authProbeStartedRef = useRef(false)
  const titleRef = useRef(null)
  const bodyRef = useRef(null)
  const tagsRef = useRef(null)
  const allRef = useRef(null)

  const [imageChecks, setImageChecks] = useState({})
  const [copyChecks, setCopyChecks] = useState({})
  const [reviewed, setReviewed] = useState(false)
  const [selectionFeedback, setSelectionFeedback] = useState({})

  const text = useMemo(() => derivePreparationText(note), [note])
  const pages = useMemo(() => (Array.isArray(note?.pages) ? note.pages : []), [note])

  const totalImages = useMemo(
    () =>
      pages.filter(
        (page) => typeof page?.imageUrl === 'string' && page.imageUrl.trim() !== ''
      ).length,
    [pages]
  )

  const orderedItems = useMemo(() => {
    let ordinal = 0
    return pages.map((page, pageIndex) => {
      const rawUrl =
        typeof page?.imageUrl === 'string' && page.imageUrl.trim() !== ''
          ? page.imageUrl
          : null
      const pageKey = page?.id ?? `page-index-${pageIndex}`
      if (!rawUrl) {
        return {
          kind: 'missing',
          key: `${pageKey}-missing`,
          pageIndex
        }
      }
      ordinal += 1
      return {
        kind: 'image',
        key: `${pageKey}::${rawUrl}`,
        pageIndex,
        rawUrl,
        resolvedUrl: resolveProtectedImageUrl(rawUrl),
        ordinal,
        label: ordinal === 1 ? `封面 · 1/${totalImages}` : `图片 · ${ordinal}/${totalImages}`
      }
    })
  }, [pages, totalImages])

  const handleFirstImageError = useCallback(() => {
    if (authProbeStartedRef.current) return
    authProbeStartedRef.current = true
    apiFetch('/api/auth/me', { method: 'GET' })
      .then((res) => {
        if (res.status === 401) {
          window.dispatchEvent(new Event('rg:unauthorized'))
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (overlayRef.current) overlayRef.current.scrollTop = 0
    if (headingRef.current) headingRef.current.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const container = cardRef.current
      if (!container) return
      const focusable = Array.from(
        container.querySelectorAll(
          'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0)
      if (focusable.length === 0) {
        event.preventDefault()
        if (headingRef.current) headingRef.current.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      const activeIndex = focusable.indexOf(active)
      if (activeIndex === -1) {
        event.preventDefault()
        if (event.shiftKey) last.focus()
        else first.focus()
      } else if (event.shiftKey && activeIndex === 0) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && activeIndex === focusable.length - 1) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const toggleImageCheck = (key) => {
    setImageChecks((prev) => ({ ...prev, [key]: !prev[key] }))
  }
  const toggleCopyCheck = (key) => {
    setCopyChecks((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleSelectAll = (key) => {
    const refs = { title: titleRef, body: bodyRef, tags: tagsRef, all: allRef }
    const element = refs[key]?.current
    if (!element) return
    const length = element.value.length
    if (length === 0) return
    try {
      element.focus()
      element.select()
      element.setSelectionRange(0, length)
      const fullSelection =
        element.selectionStart === 0 && element.selectionEnd === length
      setSelectionFeedback((prev) => ({
        ...prev,
        [key]: fullSelection ? SELECTED_FEEDBACK : REFUSED_FEEDBACK
      }))
    } catch {
      setSelectionFeedback((prev) => ({ ...prev, [key]: REFUSED_FEEDBACK }))
    }
  }

  const copyCheckItems = [
    { key: 'title', label: '标题', available: !isBlank(text.title) },
    { key: 'body', label: '正文', available: !isBlank(text.body) },
    { key: 'tags', label: '标签', available: !isBlank(text.tags) },
    { key: 'all', label: '全部文本', available: !isBlank(text.allText) }
  ].filter((item) => item.available)

  const hasAnyText = !isBlank(text.title) || !isBlank(text.body) || !isBlank(text.tags)

  return createPortal(
    <div className="publish-prep-overlay" ref={overlayRef}>
      <div
        className="publish-prep-card"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-prep-heading"
      >
        <div className="publish-prep-header">
          <h2 className="publish-prep-title" id="publish-prep-heading" tabIndex={-1} ref={headingRef}>
            发布准备
          </h2>
          <button type="button" className="publish-prep-btn publish-prep-btn-primary" onClick={onClose}>
            返回编辑
          </button>
        </div>

        <p className="publish-prep-notice">
          使用当前显示的内容；本页不会自动保存笔记或记录发布结果。需要保存时请返回编辑器。
        </p>

        <section className="publish-prep-section" aria-labelledby="publish-prep-steps-heading">
          <h3 className="publish-prep-h3" id="publish-prep-steps-heading">
            手动发布步骤
          </h3>
          <p className="publish-prep-subtle">
            本页只帮助你准备素材，不会登录小红书、不会自动发布，也不会读取或记录发布结果。请在完成以下准备后，自行打开小红书 App 手动操作：
          </p>
          <ol className="publish-prep-steps">
            <li>按下方顺序长按保存图片。</li>
            <li>选择并复制标题、正文、标签，或复制全部文本。</li>
            <li>自行打开小红书，按本页显示的顺序选择图片，粘贴并核对内容后手动发布。</li>
          </ol>
        </section>

        <section className="publish-prep-section" aria-labelledby="publish-prep-images-heading">
          <h3 className="publish-prep-h3" id="publish-prep-images-heading">
            图片（按顺序手动保存）
          </h3>
          <p className="publish-prep-instructions">
            长按图片，选择浏览器提供的保存图片选项；按上方顺序逐张保存。相册顺序可能变化，发布时请按本页顺序选择。
          </p>
          <p className="publish-prep-subtle">
            不同浏览器的保存菜单和支持情况可能不同；如无法直接保存，可点“打开原图”并在支持保存图片的手机浏览器中尝试。图片显示或加载成功不代表已经保存。
          </p>

          {totalImages === 0 && (
            <p className="publish-prep-missing">暂无可保存的图片</p>
          )}

          <div className="publish-prep-image-list">
            {orderedItems.map((item) =>
              item.kind === 'image' ? (
                <PreparationImage
                  key={item.key}
                  item={item}
                  checked={!!imageChecks[item.key]}
                  onToggleChecked={toggleImageCheck}
                  onFirstImageError={handleFirstImageError}
                />
              ) : (
                <div className="publish-prep-missing" key={item.key}>
                  第 {item.pageIndex + 1} 页暂无图片
                </div>
              )
            )}
          </div>
        </section>

        <section className="publish-prep-section" aria-labelledby="publish-prep-text-heading">
          <h3 className="publish-prep-h3" id="publish-prep-text-heading">
            文本（选择后使用系统复制）
          </h3>
          <p className="publish-prep-subtle">
            点击“全选”只会选中对应文本，不会写入剪贴板；请使用系统复制（手机上长按选区选择复制，电脑可按 Ctrl/Cmd+C）。本页不会修改笔记内容。
          </p>

          <TextBlock
            blockKey="title"
            label="标题"
            text={text.title}
            emptyText="暂无标题"
            feedback={selectionFeedback.title}
            onSelectAll={handleSelectAll}
            textareaRef={titleRef}
          />
          <TextBlock
            blockKey="body"
            label="正文"
            text={text.body}
            emptyText="暂无正文"
            feedback={selectionFeedback.body}
            onSelectAll={handleSelectAll}
            textareaRef={bodyRef}
            large
          />
          <TextBlock
            blockKey="tags"
            label="标签"
            text={text.tags}
            emptyText="暂无标签"
            feedback={selectionFeedback.tags}
            onSelectAll={handleSelectAll}
            textareaRef={tagsRef}
          />
          <TextBlock
            blockKey="all"
            label="全部文本"
            text={text.allText}
            emptyText="暂无可复制文本"
            feedback={selectionFeedback.all}
            onSelectAll={handleSelectAll}
            textareaRef={allRef}
            large
          />
        </section>

        <section className="publish-prep-section publish-prep-checklist" aria-labelledby="publish-prep-checklist-heading">
          <h3 className="publish-prep-h3" id="publish-prep-checklist-heading">
            手动检查清单（可选）
          </h3>
          <p className="publish-prep-notice publish-prep-checklist-note">
            仅本次准备使用；不会保存为发布记录。以下检查由你自行勾选和取消，仅作提示，不会限制操作，也不会自动检测保存或复制结果。
          </p>

          {totalImages > 0 && (
            <div className="publish-prep-checklist-group">
              <p className="publish-prep-subtle">图片保存检查位于每张图片下方。</p>
            </div>
          )}

          <div className="publish-prep-checklist-group">
            <p className="publish-prep-checklist-title">文本复制检查</p>
            {copyCheckItems.length === 0 ? (
              <p className="publish-prep-subtle">暂无可勾选的复制项。</p>
            ) : (
              copyCheckItems.map((item) => {
                const checkId = `publish-prep-copy-check-${item.key}`
                return (
                  <label className="publish-prep-check" htmlFor={checkId} key={item.key}>
                    <input
                      id={checkId}
                      type="checkbox"
                      checked={!!copyChecks[item.key]}
                      onChange={() => toggleCopyCheck(item.key)}
                    />
                    <span className="publish-prep-check-text">我已手动复制{item.label}</span>
                  </label>
                )
              })
            )}
          </div>

          <div className="publish-prep-checklist-group">
            <p className="publish-prep-checklist-title">发布前核对</p>
            <label className="publish-prep-check" htmlFor="publish-prep-reviewed-check">
              <input
                id="publish-prep-reviewed-check"
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewed(event.target.checked)}
              />
              <span className="publish-prep-check-text">我已核对内容，准备在小红书手动发布</span>
            </label>
          </div>

          {!hasAnyText && (
            <p className="publish-prep-subtle">当前笔记没有可复制的文本，仍可返回编辑器补充内容。</p>
          )}
        </section>
      </div>
    </div>,
    document.body
  )
}
