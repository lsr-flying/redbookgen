import React, { useEffect, useState } from 'react'
import { useBlog } from './hooks/useBlog.js'
import { useAuth } from './hooks/useAuth.js'
import LeftPanel from './components/LeftPanel.jsx'
import RightPanel from './components/RightPanel.jsx'
import LoginPage from './components/LoginPage.jsx'
import LogoutButton from './components/LogoutButton.jsx'

export default function App() {
  const auth = useAuth()

  if (auth.status === 'loading') {
    return (
      <div className="login-page">
        <div className="auth-loading">
          <div className="gen-spinner" />
          <div>加载中...</div>
        </div>
      </div>
    )
  }

  if (auth.status === 'error') {
    return (
      <div className="login-page">
        <div className="login-card auth-error-card">
          <h2>无法访问服务</h2>
          <div className="login-error" role="alert">{auth.error || '无法连接服务器，请稍后重试'}</div>
          <button type="button" className="btn btn-primary login-submit" onClick={() => auth.retry()}>
            重试
          </button>
        </div>
      </div>
    )
  }

  if (auth.status === 'unauthenticated') {
    return <LoginPage onLogin={auth.login} expired={auth.expired} />
  }

  return <AuthenticatedApp onLogout={auth.logout} />
}

function AuthenticatedApp({ onLogout }) {
  const blog = useBlog()
  const [showWelcome, setShowWelcome] = useState(null)

  const handleLogout = async () => {
    await onLogout()
    window.location.replace('/')
  }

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
            <div className="welcome-header">
              <h2>选择要编辑的博客</h2>
              <LogoutButton onLogout={handleLogout} />
            </div>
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
      <LeftPanel
        blog={blog}
        onSelectBlog={handleSelectBlog}
        onNewBlog={handleNewBlog}
        onLogout={handleLogout}
      />
      <RightPanel blog={blog} />
    </div>
  )
}
