const AUTH_ENDPOINTS = new Set(['/api/auth/login', '/api/auth/me', '/api/auth/logout'])

function resolveApiPath(input) {
  try {
    const raw = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input?.url
    if (typeof raw !== 'string' || !raw) return ''
    const url = new URL(raw, window.location.origin)
    if (url.origin !== window.location.origin) return ''
    return url.pathname
  } catch {
    return ''
  }
}

// Same-origin fetch wrapper. On a 401 from protected /api/* endpoints it
// notifies the auth layer (rg:unauthorized). The Response body is left
// untouched so SSE streams remain readable by callers.
export async function apiFetch(input, init = {}) {
  const res = await fetch(input, { credentials: 'same-origin', ...init })
  if (res.status === 401) {
    const pathname = resolveApiPath(input)
    if (pathname.startsWith('/api/') && !AUTH_ENDPOINTS.has(pathname)) {
      window.dispatchEvent(new Event('rg:unauthorized'))
    }
  }
  return res
}

export default apiFetch
