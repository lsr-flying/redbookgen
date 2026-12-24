import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkLoginRateLimit,
  recordLoginFailure,
  resetLoginFailures
} from '../src/auth/rateLimit.js'

test('allows 4 failures, blocks the 6th attempt for 15 minutes, and 429 checks do not extend it', () => {
  const realNow = Date.now
  let now = 1_000_000_000_000
  Date.now = () => now
  try {
    const ip = '203.0.113.201'

    for (let i = 0; i < 4; i++) {
      assert.equal(checkLoginRateLimit(ip).limited, false)
      recordLoginFailure(ip)
    }
    assert.equal(checkLoginRateLimit(ip).limited, false)

    recordLoginFailure(ip) // 5th failure
    const first = checkLoginRateLimit(ip)
    assert.equal(first.limited, true)
    assert.ok(first.retryAfterSeconds >= 899 && first.retryAfterSeconds <= 900)

    now += 1000
    const second = checkLoginRateLimit(ip)
    assert.equal(second.limited, true)
    assert.equal(second.retryAfterSeconds, 899)

    // Repeated limited checks (429 responses) do not append failures/extend.
    const third = checkLoginRateLimit(ip)
    assert.equal(third.limited, true)
    assert.equal(third.retryAfterSeconds, 899)

    // After the 15-minute window from the first failure, attempts are allowed.
    now += 15 * 60 * 1000
    assert.equal(checkLoginRateLimit(ip).limited, false)
  } finally {
    Date.now = realNow
  }
})

test('successful login reset clears failures and different IPs are independent', () => {
  const ipA = '203.0.113.211'
  const ipB = '203.0.113.212'

  for (let i = 0; i < 5; i++) recordLoginFailure(ipA)
  assert.equal(checkLoginRateLimit(ipA).limited, true)
  assert.equal(checkLoginRateLimit(ipB).limited, false)

  resetLoginFailures(ipA)
  assert.equal(checkLoginRateLimit(ipA).limited, false)

  for (let i = 0; i < 5; i++) recordLoginFailure(ipA)
  assert.equal(checkLoginRateLimit(ipA).limited, true)
  assert.equal(checkLoginRateLimit(ipB).limited, false)
})
