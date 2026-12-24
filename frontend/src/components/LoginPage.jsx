import React, { useState } from 'react'

const ERROR_MESSAGES = {
  invalid_credentials: '用户名或密码错误',
  rate_limited: '尝试次数过多，请稍后再试',
  unconfigured: '登录服务未配置',
  network: '网络异常，请检查网络后重试'
}

export default function LoginPage({ onLogin, expired = false }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return
    if (!username.trim() || !password) {
      setError('请输入用户名和密码')
      return
    }
    setError(null)
    setLoading(true)
    try {
      await onLogin(username.trim(), password)
    } catch (err) {
      setError(ERROR_MESSAGES[err?.code] || err?.message || '登录失败，请稍后重试')
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-logo">📕</div>
          <h1>小红书博客生成器</h1>
          <p className="login-subtitle">请登录后继续使用</p>
        </div>

        {expired && (
          <div className="login-notice" role="status">登录已过期，请重新登录</div>
        )}

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <label className="login-field">
            <span>用户名</span>
            <input
              type="text"
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="请输入用户名"
              autoFocus
              disabled={loading}
            />
          </label>
          <label className="login-field">
            <span>密码</span>
            <input
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="请输入密码"
              disabled={loading}
            />
          </label>

          {error && <div className="login-error" role="alert">{error}</div>}

          <button type="submit" className="btn btn-primary login-submit" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
      </div>
    </div>
  )
}
