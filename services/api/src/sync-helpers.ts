// ============================================================================
// REPOSITORY SYNC ENGINE HELPERS & TELEMETRY
// Pure, decoupled utilities for rate-limiting, backoff, and pagination.
// ============================================================================

export interface SyncTelemetry {
  pagesFetched: number
  recordsFetched: number
  recordsUpserted: number
  rateLimitRemaining: number | null
  rateLimitReset: string | null
  truncatedEndpoints: string[]
}

export interface PaginationResult<T> {
  items: T[]
  isTruncated: boolean
  pagesFetched: number
  recordsFetched: number
  truncationReason?: string
}

export interface RateLimitInfo {
  remaining: number | null
  reset: string | null
  retryAfterMs: number | null
}

// Default sleep function using setTimeout
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Parse GitHub rate-limit headers from an Octokit or HTTP response
export function parseRateLimitHeaders(
  headers: Record<string, string | undefined> = {}
): RateLimitInfo {
  const remaining = headers['x-ratelimit-remaining'] != null
    ? Number(headers['x-ratelimit-remaining'])
    : null
  const resetEpoch = headers['x-ratelimit-reset'] != null
    ? Number(headers['x-ratelimit-reset'])
    : null
  const reset = resetEpoch != null ? new Date(resetEpoch * 1000).toISOString() : null
  const retryAfterRaw = headers['retry-after']
  const retryAfterMs = retryAfterRaw != null ? Number(retryAfterRaw) * 1000 : null
  return { remaining, reset, retryAfterMs }
}

// Wraps an async API call with primary rate-limit sleeping, secondary retry-after,
// and exponential backoff for secondary limits and transient network/server errors.
export async function syncWithRetry<T>(
  fn: () => Promise<T>,
  telemetry: SyncTelemetry,
  maxRetries = 3,
  sleepFn: (ms: number) => Promise<void> = sleep
): Promise<T> {
  let attempt = 0

  while (true) {
    try {
      return await fn()
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status
      const code = (err as { code?: string })?.code
      const headers: Record<string, string | undefined> =
        (err as { response?: { headers?: Record<string, string | undefined> } })?.response?.headers ?? {}

      const rl = parseRateLimitHeaders(headers)

      if (rl.remaining !== null) telemetry.rateLimitRemaining = rl.remaining
      if (rl.reset !== null) telemetry.rateLimitReset = rl.reset

      // Primary GitHub quota exhausted: fail immediately instead of holding
      // the API request open until the quota reset time.
      if (status === 403 && rl.remaining === 0) {
        const resetMessage = rl.reset
          ? ` Quota resets at ${rl.reset}.`
          : ' Please try again later.'

        const rateLimitError = new Error(
          `GitHub API primary rate limit exhausted.${resetMessage} Configure a Personal Access Token in Settings for a higher quota.`
        ) as Error & { status: number; code: string; rateLimitReset: string | null }

        rateLimitError.status = 429
        rateLimitError.code = 'GITHUB_PRIMARY_RATE_LIMIT'
        rateLimitError.rateLimitReset = rl.reset
        throw rateLimitError
      }

      const errorMessage = err instanceof Error ? err.message.toLowerCase() : ''
      const isSecondaryRateLimit =
        status === 403 && (
          rl.retryAfterMs !== null ||
          errorMessage.includes('secondary rate limit') ||
          errorMessage.includes('abuse detection')
        )

      const isRateLimitError = status === 429 || isSecondaryRateLimit
      const isTransientError =
        status === 500 || status === 502 || status === 503 || status === 504 ||
        code === 'ECONNRESET' || code === 'ETIMEDOUT' || code === 'EAI_AGAIN'

      if ((!isRateLimitError && !isTransientError) || attempt >= maxRetries) {
        throw err
      }

      // Do not keep a browser request waiting for a long secondary-limit delay.
      if (isRateLimitError && rl.retryAfterMs !== null && rl.retryAfterMs > 10000) {
        const rateLimitError = new Error(
          `GitHub secondary rate limit reached. Retry after ${Math.ceil(rl.retryAfterMs / 1000)} seconds.`
        ) as Error & { status: number; code: string }

        rateLimitError.status = 429
        rateLimitError.code = 'GITHUB_SECONDARY_RATE_LIMIT'
        throw rateLimitError
      }

      attempt++

      if (isRateLimitError && rl.retryAfterMs !== null) {
        await sleepFn(rl.retryAfterMs + 500)
      } else {
        const backoffMs = Math.pow(2, attempt - 1) * 1000
        console.warn(
          `[Retry] Retryable error (${status ?? code ?? 'unknown'}), backoff ${backoffMs}ms, attempt ${attempt}/${maxRetries}`
        )
        await sleepFn(backoffMs)
      }
    }
  }
}

// Fully paginated fetcher with authoritative Link-header traversal and truncation detection
export async function fetchAllPages<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  endpoint: (params: Record<string, unknown>) => Promise<any>,
  params: Record<string, unknown>,
  telemetry: SyncTelemetry,
  maxPages = 50,
  endpointName = 'endpoint',
  sleepFn: (ms: number) => Promise<void> = sleep
): Promise<PaginationResult<T>> {
  const allItems: T[] = []
  let pageNum = 0
  let done = false
  let isTruncated = false
  let truncationReason: string | undefined

  while (!done && pageNum < maxPages) {
    pageNum++

    // Wrap each individual page request in syncWithRetry
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response: any = await syncWithRetry(
      () => endpoint({ ...params, per_page: 100, page: pageNum }),
      telemetry,
      3,
      sleepFn
    )

    const headers: Record<string, string | undefined> = response?.headers ?? {}
    const rl = parseRateLimitHeaders(headers)
    if (rl.remaining !== null) telemetry.rateLimitRemaining = rl.remaining
    if (rl.reset !== null) telemetry.rateLimitReset = rl.reset

    const pageData: T[] = Array.isArray(response?.data) ? response.data : []
    allItems.push(...pageData)

    telemetry.pagesFetched++
    telemetry.recordsFetched += pageData.length

    // Check Link header as the authoritative pagination signal
    const linkHeader: string | undefined = headers['link']
    const hasNext = linkHeader != null && /rel=["']next["']/i.test(linkHeader)

    if (pageData.length === 0) {
      // Empty page received, no more data
      done = true
    } else if (linkHeader != null) {
      // Authoritative signal: follow Link header
      if (!hasNext) {
        done = true
      }
    } else {
      // Fallback when Link header is absent: stop if page is smaller than requested (100)
      if (pageData.length < 100) {
        done = true
      }
    }

    // Truncation check: reached maxPages safety ceiling while more pages exist
    if (pageNum >= maxPages && !done) {
      isTruncated = true
      truncationReason = `${endpointName}-truncated-at-${maxPages}-pages-with-remaining-data`
      if (!telemetry.truncatedEndpoints.includes(endpointName)) {
        telemetry.truncatedEndpoints.push(endpointName)
      }
      console.warn(
        `[Pagination] Safety ceiling of ${maxPages} pages reached for ${endpointName} while more pages exist. ` +
        `Marking as truncated. Collected ${allItems.length} items so far.`
      )
    }
  }

  return {
    items: allItems,
    isTruncated,
    pagesFetched: pageNum,
    recordsFetched: allItems.length,
    ...(truncationReason ? { truncationReason } : {})
  }
}
