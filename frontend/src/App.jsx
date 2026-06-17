import React, { useEffect, useState } from 'react'
import { useBlog } from './hooks/useBlog.js'
import LeftPanel from './components/LeftPanel.jsx'
import RightPanel from './components/RightPanel.jsx'

export default function App() {
  const blog = useBlog()
  const [showWelcome, setShowWelcome] = useState(null)

  useEffect(() => {
    if (showWelcome !== null) return
    if (blog.blogList.length > 0) setShowWelcome(true)
    else setShowWelcome(false)
  }, [blog.blogList, showWelcome])

  const handleSelectBlog = async (id) => {
    await blog.fetchBlog(id)
    setShowWelcome(false)
  }

  const handleNewBlog = () => {
    blog.setCurrentBlog(null)
    setShowWelcome(false)
  }

  if (showWelcome && blog.blogList.length > 0) {
    return (
      <div className="app">
        <div className="welcome-overlay">
          <div className="welcome-modal">
            <h2>选择要编辑的博客</h2>
            <div className="welcome-list">
              {blog.blogList.map(b => (
                <div key={b.id} className="welcome-item" onClick={() => handleSelectBlog(b.id)}>
                  <div className="welcome-title">{b.title || '未命名'}</div>
                  <div className="welcome-meta">
                    {new Date(b.updatedAt).toLocaleString('zh-CN')}
                    <span className={`status-badge ${b.status}`}>{b.status}</span>
                  </div>
                </div>
              ))}
            </div>
            <button className="btn btn-primary" onClick={handleNewBlog}>创建新博客</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <LeftPanel blog={blog} onSelectBlog={handleSelectBlog} onNewBlog={handleNewBlog} />
      <RightPanel blog={blog} />
    </div>
  )
}
