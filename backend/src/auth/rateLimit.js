const WINDOW_MS = 15 * 60 * 1000
const MAX_FAILURES = 5
const PRUNE_INTERVAL_MS = 5 * 60 * 1000
const MAX_KEYS = 5000

// In-memory failed-login limiter keyed by client IP.
// Sliding 15-minute window; successful login clears the IP's entry.
// The map is capped to bound memory under many distinct client IPs.
const failuresByIp = new Map()

function pruneList(list, now) {
  const cutoff = now - WINDOW_MS
  let remove = 0
  while (remove < list.length && list[remove] <= cutoff) remove++
  if (remove > 0) list.splice(0, remove)
  return list
}

export function checkLoginRateLimit(ip) {
  const key = typeof ip === 'string' && ip ? ip : 'unknown'
  const now = Date.now()
  const list = failuresByIp.get(key)
  if (!list) return { limited: false, retryAfterSeconds: 0 }

  pruneList(list, now)
  if (list.length === 0) {
    failuresByIp.delete(key)
    return { limited: false, retryAfterSeconds: 0 }
  }
  if (list.length >= MAX_FAILURES) {
    const retryMs = list[0] + WINDOW_MS - now
    return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil(retryMs / 1000)) }
  }
  return { limited: false, retryAfterSeconds: 0 }
}

export function recordLoginFailure(ip) {
  const key = typeof ip === 'string' && ip ? ip : 'unknown'
  const now = Date.now()
  let list = failuresByIp.get(key)
  if (!list) {
    if (failuresByIp.size >= MAX_KEYS) {
      pruneAll(now)
      if (failuresByIp.size >= MAX_KEYS) {
        const oldestKey = failuresByIp.keys().next().value
        if (oldestKey !== undefined) failuresByIp.delete(oldestKey)
      }
    }
    list = []
    failuresByIp.set(key, list)
  }
  pruneList(list, now)
  list.push(now)
}

export function resetLoginFailures(ip) {
  const key = typeof ip === 'string' && ip ? ip : 'unknown'
  failuresByIp.delete(key)
}

function pruneAll(now = Date.now()) {
  for (const [key, list] of failuresByIp) {
    pruneList(list, now)
    if (list.length === 0) failuresByIp.delete(key)
  }
}

const pruneTimer = setInterval(pruneAll, PRUNE_INTERVAL_MS)
if (typeof pruneTimer.unref === 'function') pruneTimer.unref()
