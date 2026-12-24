import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api.js'

export function useAuth() {
  const [status, setStatus] = useState('loading')
  const [user, setUser] = useState(null)
  const [expired, setExpired] = useState(false)
  const [error, setError] = useState(null)
  const statusRef = useRef(status)
  statusRef.current = status

  const checkAuth = useCallback(async () => {
    setStatus('loading')
    setError(null)
    try {
      const res = await apiFetch('/api/auth/me', { method: 'GET' })
      if (res.status === 401) {
        setUser(null)
        setExpired(false)
        setStatus('unauthenticated')
        return
      }
      if (!res.ok) {
        setStatus('error')
        setError(`服务暂不可用（HTTP ${res.status}），请稍后重试`)
        return
      }
      const data = await res.json().catch(() => null)
      if (data?.authenticated && typeof data.username === 'string') {
        setUser({ username: data.username })
        setExpired(false)
        setStatus('authenticated')
      } else {
        setUser(null)
        setExpired(false)
        setStatus('unauthenticated')
      }
    } catch {
      setStatus('error')
      setError('无法连接服务器，请检查网络后重试')
    }
  }, [])

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  useEffect(() => {
    const onUnauthorized = () => {
      if (statusRef.current === 'unauthenticated') return
      setUser(null)
      setError(null)
      setExpired(true)
      setStatus('unauthenticated')
    }
    window.addEventListener('rg:unauthorized', onUnauthorized)
    return () => window.removeEventListener('rg:unauthorized', onUnauthorized)
  }, [])

  const login = useCallback(async (username, password) => {
    let res
    try {
      res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      })
    } catch {
      const err = new Error('网络异常，请检查网络后重试')
      err.code = 'network'
      throw err
    }

    let data = null
    try { data = await res.json() } catch {}

    if (res.ok && data?.ok) {
      setUser({ username: data.username || username })
      setExpired(false)
      setError(null)
      setStatus('authenticated')
      return data
    }

    const err = new Error(data?.error || '登录失败')
    err.status = res.status
    if (res.status === 401) {
      err.code = 'invalid_credentials'
      err.message = '用户名或密码错误'
    } else if (res.status === 429) {
      err.code = 'rate_limited'
      err.message = '尝试次数过多，请稍后再试'
      err.retryAfter = res.headers.get('Retry-After')
    } else if (res.status === 503) {
      err.code = 'unconfigured'
      err.message = '登录服务未配置'
    } else if (res.status === 400) {
      err.code = 'invalid_input'
      err.message = data?.error || '请输入用户名和密码'
    } else if (res.status === 403) {
      err.code = 'forbidden'
      err.message = data?.error || '请求被拒绝'
    } else {
      err.code = 'server'
      err.message = data?.error || '登录失败，请稍后重试'
    }
    throw err
  }, [])

  const logout = useCallback(async () => {
    let res
    try {
      res = await apiFetch('/api/auth/logout', { method: 'POST' })
    } catch {
      throw new Error('退出失败，请重试')
    }
    if (!res.ok) throw new Error('退出失败，请重试')
    setUser(null)
    setExpired(false)
    setError(null)
    setStatus('unauthenticated')
  }, [])

  return { status, user, expired, error, login, logout, retry: checkAuth }
}
