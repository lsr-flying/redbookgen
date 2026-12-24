import React, { useState } from 'react'

export default function LogoutButton({ onLogout }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const handleClick = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onLogout()
    } catch {
      setError('退出失败，请重试')
      setBusy(false)
    }
  }

  return (
    <span className="logout-control">
      <button type="button" className="btn btn-outline btn-sm logout-btn" onClick={handleClick} disabled={busy}>
        {busy ? '退出中...' : '退出登录'}
      </button>
      {error && <span className="logout-error" role="alert">{error}</span>}
    </span>
  )
}
