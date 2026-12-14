import test from 'node:test'
import assert from 'node:assert/strict'
import { syncWithRetry, type SyncTelemetry } from './sync-helpers.js'

function createTelemetry(): SyncTelemetry {
  return {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }
}

function createError(
  status: number,
  headers: Record<string, string> = {},
  code?: string
) {
  return Object.assign(new Error('Mock GitHub API error'), {
    status,
    code,
    response: { headers }
  })
}

test('primary rate limit fails immediately with status 429', async () => {
  const telemetry = createTelemetry()

  await assert.rejects(
    syncWithRetry(
      async () => {
        throw createError(403, {
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1800000000'
        })
      },
      telemetry,
      3,
      async () => {
        assert.fail('Primary rate limit must not wait')
      }
    ),
    (error: Error & { status?: number; code?: string }) => {
      assert.equal(error.status, 429)
      assert.equal(error.code, 'GITHUB_PRIMARY_RATE_LIMIT')
      return true
    }
  )

  assert.equal(telemetry.rateLimitRemaining, 0)
  assert.ok(telemetry.rateLimitReset)
})

test('secondary rate limit with long retry-after fails fast', async () => {
  const telemetry = createTelemetry()

  await assert.rejects(
    syncWithRetry(
      async () => {
        throw createError(429, { 'retry-after': '30' })
      },
      telemetry,
      3,
      async () => {
        assert.fail('Long secondary limit must not wait')
      }
    ),
    (error: Error & { status?: number; code?: string }) => {
      assert.equal(error.status, 429)
      assert.equal(error.code, 'GITHUB_SECONDARY_RATE_LIMIT')
      assert.match(error.message, /30 seconds/)
      return true
    }
  )
})


test('ordinary 403 permission error fails immediately without retry', async () => {
  const telemetry = createTelemetry()
  let calls = 0
  const delays: number[] = []

  await assert.rejects(
    syncWithRetry(
      async () => {
        calls++
        throw createError(403, {})
      },
      telemetry,
      3,
      async (ms) => {
        delays.push(ms)
      }
    ),
    /Mock GitHub API error/
  )

  assert.equal(calls, 1)
  assert.deepEqual(delays, [])
})

test('transient server error retries and succeeds', async () => {
  const telemetry = createTelemetry()
  let calls = 0
  const delays: number[] = []

  const result = await syncWithRetry(
    async () => {
      calls++
      if (calls === 1) throw createError(503)
      return 'success'
    },
    telemetry,
    3,
    async (ms) => {
      delays.push(ms)
    }
  )

  assert.equal(result, 'success')
  assert.equal(calls, 2)
  assert.deepEqual(delays, [1000])
})

test('network error retries with exponential backoff', async () => {
  const telemetry = createTelemetry()
  let calls = 0
  const delays: number[] = []

  await assert.rejects(
    syncWithRetry(
      async () => {
        calls++
        throw createError(0, {}, 'ECONNRESET')
      },
      telemetry,
      2,
      async (ms) => {
        delays.push(ms)
      }
    ),
    /Mock GitHub API error/
  )

  assert.equal(calls, 3)
  assert.deepEqual(delays, [1000, 2000])
})
