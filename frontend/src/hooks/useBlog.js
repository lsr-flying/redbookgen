import { useState, useCallback, useEffect, useRef } from 'react'
import { apiFetch } from '../lib/api.js'

export function useBlog() {
  const [blogList, setBlogList] = useState([])
  const [currentBlog, setCurrentBlog] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [currentPhase, setCurrentPhase] = useState(null)
  const [phaseMessage, setPhaseMessage] = useState('')
  const [error, setError] = useState(null)
  const [savedMessage, setSavedMessage] = useState(null)

  const fetchList = useCallback(async () => {
    try {
      const res = await apiFetch('/api/blog')
      const data = await res.json()
      setBlogList(data)
    } catch (e) {
      console.error('获取博客列表失败', e)
    }
  }, [])

  const fetchBlog = useCallback(async (id) => {
    try {
      const res = await apiFetch(`/api/blog/${id}`)
      const data = await res.json()
      setCurrentBlog(data)
      return data
    } catch (e) {
      setError('获取博客失败')
      return null
    }
  }, [])

    const recommendConfig = useCallback(async (prompt) => {
    const res = await apiFetch("/api/blog/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || "推荐失败")
    setCurrentBlog(null)
    return data
  }, [])

  useEffect(() => { fetchList() }, [fetchList])

  const generate = useCallback(async (prompt, existingId = null, config = {}) => {
    if (!prompt) { setError('请输入描述'); return }

    setError(null)
    setIsGenerating(true)
    setCurrentPhase('phase-0')
    setPhaseMessage('启动中...')

    const endpoint = existingId
      ? `/api/blog/${existingId}/regenerate`
      : '/api/blog/generate'

    try {
      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, pagesCount: config.pagesCount || 7, config })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: '请求失败' }))
        throw new Error(err.error || '生成失败')
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })

        const parts = buf.split('\n\n')
        buf = parts.pop() || ''
        for (const part of parts) {
          if (!part.trim()) continue
          processEvent(part)
        }
      }
      processEvent(buf)
    } catch (e) {
      setError(e.message)
      setIsGenerating(false)
    }
  }, [])

  function processEvent(raw) {
    const lines = raw.split('\n')
    let eventType = 'message'
    let dataStr = ''

    for (const line of lines) {
      if (line.startsWith('event: ')) eventType = line.slice(7).trim()
      else if (line.startsWith('data: ')) dataStr = line.slice(6)
    }

    if (!dataStr) return

    let data
    try { data = JSON.parse(dataStr) } catch { return }

    switch (eventType) {
      case 'phase':
        setCurrentPhase(data.phase)
        setPhaseMessage(data.message)
        break
      case 'completed':
        setCurrentBlog(data)
        setCurrentPhase('completed')
        setPhaseMessage('生成完成！')
        setIsGenerating(false)
        fetchList()
        break
      case 'error':
        setError(data.message || '生成出错')
        setIsGenerating(false)
        break
      case 'blog-created':
        break
    }
  }

  const updateBlog = useCallback(async (updates) => {
    if (!currentBlog) return
    const updated = { ...currentBlog, ...updates }
    setCurrentBlog(updated)
    try {
      await apiFetch(`/api/blog/${currentBlog.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      })
      fetchList()
    } catch (e) {
      console.error('保存失败', e)
    }
  }, [currentBlog, fetchList])

  const saveCurrentBlog = useCallback(async () => {
    if (!currentBlog) return
    setSavedMessage('保存中...')
    try {
      await apiFetch(`/api/blog/${currentBlog.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentBlog)
      })
      setSavedMessage('✅ 已保存')
      fetchList()
      setTimeout(() => setSavedMessage(null), 2000)
    } catch (e) {
      setSavedMessage('保存失败')
      setTimeout(() => setSavedMessage(null), 2000)
    }
  }, [currentBlog, fetchList])

  const updatePage = useCallback(async (pageId, updates) => {
    if (!currentBlog) return
    const pages = currentBlog.pages.map(p =>
      p.id === pageId ? { ...p, ...updates } : p
    )
    await updateBlog({ pages })
  }, [currentBlog, updateBlog])

  const deleteBlog = useCallback(async (id) => {
    try {
      await apiFetch(`/api/blog/${id}`, { method: 'DELETE' })
      if (currentBlog?.id === id) setCurrentBlog(null)
      fetchList()
    } catch (e) {
      console.error('删除失败', e)
    }
  }, [currentBlog, fetchList])

  const exportBlog = useCallback(async (id) => {
    if (!currentBlog) return
    try {
      const res = await apiFetch(`/api/blog/${id}/export`)
      const html = await res.text()
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${currentBlog.title || 'blog'}.html`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError('导出失败')
    }
  }, [currentBlog])

  const uploadImage = useCallback(async (pageId, file) => {
    if (!currentBlog) return
    const form = new FormData()
    form.append('image', file)
    form.append('pageId', pageId)
    try {
      const res = await apiFetch(`/api/blog/${currentBlog.id}/image`, {
        method: 'POST',
        body: form
      })
      const { url } = await res.json()
      await updatePage(pageId, { imageUrl: url })
    } catch (e) {
      setError('上传图片失败')
    }
  }, [currentBlog, updatePage])

  const generateImage = useCallback(async (pageId, prompt, refImageUrl) => {
    if (!currentBlog) throw new Error('请先创建博客')
    const res = await apiFetch(`/api/blog/${currentBlog.id}/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, pageId, refImageUrl })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || '图片生成失败')
    return data.url
  }, [currentBlog])

  return {
    blogList, currentBlog, savedMessage, isGenerating, recommendConfig,
    currentPhase, phaseMessage, error,
    fetchList, fetchBlog, setCurrentBlog,
    generate, updateBlog, updatePage, saveCurrentBlog,
    deleteBlog, exportBlog, uploadImage, generateImage,
    setError
  }
}
