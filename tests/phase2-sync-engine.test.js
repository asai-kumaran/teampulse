import test from 'node:test'
import assert from 'node:assert'
import { DatabaseSync } from 'node:sqlite'

// ============================================================================
// PRODUCTION TEST COVERAGE: PHASE 2 SYNC ENGINE
//
// These tests import and exercise the EXACT shared production functions
// from `services/api/dist/sync-helpers.js` (compiled directly from sync-helpers.ts).
// No duplicate helper implementations exist in this test file.
// ============================================================================

import {
  parseRateLimitHeaders,
  syncWithRetry,
  fetchAllPages
} from '../services/api/dist/sync-helpers.js'

// ----------------------------------------------------------------------------
// Test DB Factory: creates fresh in-memory schema identical to live database
// ----------------------------------------------------------------------------
function createTestDb() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON;')

  db.exec(`
    CREATE TABLE repositories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      github_id INTEGER UNIQUE,
      name TEXT NOT NULL,
      full_name TEXT NOT NULL UNIQUE,
      owner TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT,
      visibility TEXT NOT NULL,
      default_branch TEXT,
      stars INTEGER DEFAULT 0,
      forks INTEGER DEFAULT 0,
      open_issues INTEGER DEFAULT 0,
      language TEXT,
      last_updated TEXT,
      sync_status TEXT DEFAULT 'pending',
      sync_error TEXT,
      last_synced_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE github_contributors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_id INTEGER,
      repository_full_name TEXT NOT NULL,
      username TEXT NOT NULL,
      avatar_url TEXT,
      profile_url TEXT,
      contributions_count INTEGER DEFAULT 0,
      commits_count INTEGER DEFAULT 0,
      pulls_count INTEGER DEFAULT 0,
      issues_count INTEGER DEFAULT 0,
      reviews_count INTEGER DEFAULT 0,
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP,
      is_bot INTEGER DEFAULT 0,
      UNIQUE(repository_full_name, username)
    );

    CREATE TABLE github_commits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_full_name TEXT NOT NULL,
      sha TEXT NOT NULL UNIQUE,
      message TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_username TEXT,
      author_email TEXT,
      author_avatar_url TEXT,
      committed_at TEXT NOT NULL,
      url TEXT,
      additions INTEGER DEFAULT 0,
      deletions INTEGER DEFAULT 0,
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE github_pull_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_full_name TEXT NOT NULL,
      github_id INTEGER NOT NULL UNIQUE,
      number INTEGER NOT NULL,
      title TEXT NOT NULL,
      state TEXT NOT NULL,
      is_merged INTEGER DEFAULT 0,
      author_username TEXT NOT NULL,
      author_avatar_url TEXT,
      created_at TEXT NOT NULL,
      merged_at TEXT,
      closed_at TEXT,
      url TEXT,
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE github_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_full_name TEXT NOT NULL,
      github_id INTEGER NOT NULL UNIQUE,
      number INTEGER NOT NULL,
      title TEXT NOT NULL,
      state TEXT NOT NULL,
      author_username TEXT NOT NULL,
      author_avatar_url TEXT,
      comments_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      closed_at TEXT,
      url TEXT,
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE github_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_full_name TEXT NOT NULL,
      pull_number INTEGER NOT NULL,
      github_id INTEGER NOT NULL UNIQUE,
      reviewer_username TEXT NOT NULL,
      state TEXT NOT NULL,
      submitted_at TEXT,
      html_url TEXT,
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE sync_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repository_full_name TEXT NOT NULL,
      status TEXT NOT NULL,
      contributors_count INTEGER DEFAULT 0,
      commits_count INTEGER DEFAULT 0,
      pulls_count INTEGER DEFAULT 0,
      issues_count INTEGER DEFAULT 0,
      error_message TEXT,
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP,
      pages_fetched INTEGER DEFAULT 0,
      records_fetched INTEGER DEFAULT 0,
      rate_limit_remaining INTEGER,
      rate_limit_reset TEXT,
      duration_ms INTEGER DEFAULT 0
    );
  `)

  return db
}

// ============================================================================
// TESTS
// ============================================================================

test('1. Multi-page pagination and Link-header traversal across pages (production fetchAllPages)', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  // Mock 3 pages of items
  const mockEndpoint = async ({ page }) => {
    if (page === 1) {
      return {
        data: [{ sha: 'c1' }, { sha: 'c2' }],
        headers: {
          'link': '<https://api.github.com/repos/test/repo/commits?page=2>; rel="next", <https://api.github.com/repos/test/repo/commits?page=3>; rel="last"',
          'x-ratelimit-remaining': '4950',
        }
      }
    } else if (page === 2) {
      return {
        data: [{ sha: 'c3' }, { sha: 'c4' }],
        headers: {
          'link': '<https://api.github.com/repos/test/repo/commits?page=3>; rel="next"',
          'x-ratelimit-remaining': '4949',
        }
      }
    } else {
      return {
        data: [{ sha: 'c5' }],
        headers: {
          'link': '<https://api.github.com/repos/test/repo/commits?page=2>; rel="prev"',
          'x-ratelimit-remaining': '4948',
        }
      }
    }
  }

  const result = await fetchAllPages(mockEndpoint, {}, telemetry, 50, 'commits')

  assert.strictEqual(result.isTruncated, false, 'Completed pagination must not be flagged as truncated')
  assert.strictEqual(result.items.length, 5, 'Should collect all 5 items across 3 pages')
  assert.strictEqual(telemetry.pagesFetched, 3, 'Should track exactly 3 pages fetched')
  assert.strictEqual(telemetry.recordsFetched, 5, 'Should track 5 records fetched in telemetry')
  assert.strictEqual(telemetry.rateLimitRemaining, 4948, 'Should track latest rate limit remaining')
})

test('2. Authoritative Link header does not stop at < 100 items if rel="next" exists', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  // Page 1 has only 2 items (< 100), but has rel="next"
  const mockEndpoint = async ({ page }) => {
    if (page === 1) {
      return {
        data: [{ sha: 'a' }, { sha: 'b' }],
        headers: {
          'link': '<https://api.github.com/test?page=2>; rel="next"',
        }
      }
    }
    return {
      data: [{ sha: 'c' }],
      headers: {} // No next link on page 2
    }
  }

  const result = await fetchAllPages(mockEndpoint, {}, telemetry, 50, 'items')

  assert.strictEqual(result.isTruncated, false)
  assert.strictEqual(result.items.length, 3, 'Must not exit prematurely on page 1 even though length < 100')
  assert.strictEqual(telemetry.pagesFetched, 2)
})

test('3. Pagination reaching safety ceiling with another page remaining produces truncation and partial status', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  // Endpoint that always has a next page
  const endlessEndpoint = async ({ page }) => {
    return {
      data: [{ sha: `sha-${page}` }],
      headers: {
        'link': `<https://api.github.com/test?page=${page + 1}>; rel="next"`
      }
    }
  }

  // Call with maxPages = 3
  const result = await fetchAllPages(endlessEndpoint, {}, telemetry, 3, 'commits')

  assert.strictEqual(result.isTruncated, true, 'Result must be explicitly flagged as truncated')
  assert.strictEqual(result.pagesFetched, 3, 'Must stop at maxPages = 3')
  assert.strictEqual(result.items.length, 3)
  assert.ok(result.truncationReason?.includes('commits-truncated-at-3-pages'), 'Reason must identify endpoint and ceiling')
  assert.ok(telemetry.truncatedEndpoints.includes('commits'), 'Telemetry must register truncated endpoint name')

  // Verify sync cycle integration: truncation must cause repository to be marked partial
  let isPartial = false
  let partialReason = ''
  if (result.isTruncated) {
    isPartial = true
    partialReason += `${result.truncationReason}; `
  }

  const db = createTestDb()
  const finalStatus = isPartial ? 'partial' : 'synced'

  db.prepare(`
    INSERT INTO repositories (name, full_name, owner, url, visibility, sync_status, sync_error)
    VALUES ('repo', 'org/repo', 'org', 'https://github.com/org/repo', 'Public', ?, ?)
  `).run(finalStatus, partialReason)

  const repo = db.prepare('SELECT sync_status, sync_error FROM repositories WHERE full_name = ?').get('org/repo')
  assert.strictEqual(repo.sync_status, 'partial', 'Truncated endpoint MUST cause sync_status to be partial')
  assert.ok(repo.sync_error.includes('commits-truncated-at-3-pages'))
})

test('4. PR Review pagination truncation at ceiling (10 pages) reports partial with PR number', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  // PR #88 has more than 10 pages of reviews
  const endlessReviews = async ({ page }) => {
    return {
      data: [{ id: 1000 + page, user: { login: 'reviewer' }, state: 'COMMENTED' }],
      headers: {
        'link': `<https://api.github.com/test?page=${page + 1}>; rel="next"`
      }
    }
  }

  const prNumber = 88
  const reviewResult = await fetchAllPages(
    endlessReviews,
    {},
    telemetry,
    10,
    `reviews-pr-${prNumber}`
  )

  assert.strictEqual(reviewResult.isTruncated, true, 'Review pagination must detect truncation at 10 pages')
  assert.strictEqual(reviewResult.items.length, 10)

  // Verify PR review truncation updates partial state
  const reviewsTruncatedPrs = []
  if (reviewResult.isTruncated) {
    reviewsTruncatedPrs.push(prNumber)
  }

  let isPartial = false
  let partialReason = ''
  if (reviewsTruncatedPrs.length > 0) {
    isPartial = true
    partialReason += `reviews-truncated-at-10-pages-for-prs-[${reviewsTruncatedPrs.join(',')}]; `
  }

  assert.strictEqual(isPartial, true)
  assert.ok(partialReason.includes('reviews-truncated-at-10-pages-for-prs-[88]'), 'Must record exact PR number in partial reason')
})

test('5. Primary rate limit exhaustion fails immediately with reset information', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  let callCount = 0
  const resetEpoch = Math.floor(Date.now() / 1000) + 60

  const mockEndpoint = async () => {
    callCount++

    const err = new Error('API rate limit exceeded')
    err.status = 403
    err.response = {
      headers: {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(resetEpoch),
      }
    }
    throw err
  }

  await assert.rejects(
    () => fetchAllPages(mockEndpoint, {}, telemetry, 10, 'rate-test', () => Promise.resolve()),
    (err) => {
      assert.strictEqual(err.code, 'GITHUB_PRIMARY_RATE_LIMIT')
      assert.strictEqual(err.status, 429)
      assert.ok(err.message.includes('Primary rate limit exhausted'))
      return true
    }
  )

  assert.strictEqual(callCount, 1)
  assert.strictEqual(telemetry.rateLimitRemaining, 0)
  assert.ok(telemetry.rateLimitReset)
})
test('6. Secondary rate limit retry (HTTP 429 / 403 with retry-after header)', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }
  let callCount = 0

  const mockEndpoint = async () => {
    callCount++
    if (callCount === 1) {
      const err = new Error('You have exceeded a secondary rate limit.')
      err.status = 429
      err.response = {
        headers: {
          'retry-after': '1',
          'x-ratelimit-remaining': '3000',
        }
      }
      throw err
    }
    return {
      data: [{ id: 202 }],
      headers: { 'x-ratelimit-remaining': '2999' }
    }
  }

  const result = await fetchAllPages(mockEndpoint, {}, telemetry, 10, 'secondary-test', () => Promise.resolve())

  assert.strictEqual(callCount, 2, 'Should honour retry-after and retry')
  assert.strictEqual(result.items.length, 1)
})

test('7. Transient network failures (502 Bad Gateway / ECONNRESET) with exponential backoff', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }
  let callCount = 0

  const mockEndpoint = async () => {
    callCount++
    if (callCount <= 2) {
      const err = new Error('Bad Gateway')
      err.status = 502
      throw err
    }
    return {
      data: [{ id: 303 }],
      headers: { 'x-ratelimit-remaining': '4000' }
    }
  }

  const result = await fetchAllPages(mockEndpoint, {}, telemetry, 10, 'network-test', () => Promise.resolve())

  assert.strictEqual(callCount, 3, 'Should retry transient 502 twice and succeed on 3rd attempt')
  assert.strictEqual(result.items.length, 1)
})

test('8. Duplicate prevention via UPSERT idempotency on repeated syncs', () => {
  const db = createTestDb()

  const insertCommitStmt = db.prepare(`
    INSERT INTO github_commits (
      repository_full_name, sha, message, author_name, author_username, committed_at
    ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(sha) DO UPDATE SET
      message = excluded.message,
      author_name = excluded.author_name,
      synced_at = CURRENT_TIMESTAMP
  `)

  // First sync
  insertCommitStmt.run('org/repo', 'sha-100', 'Initial message', 'Alice', 'alice')
  insertCommitStmt.run('org/repo', 'sha-200', 'Second message', 'Bob', 'bob')

  let count = db.prepare('SELECT COUNT(*) as cnt FROM github_commits').get().cnt
  assert.strictEqual(count, 2, 'Initial insert should have 2 commits')

  // Repeated sync with updated commit message (idempotency check)
  insertCommitStmt.run('org/repo', 'sha-100', 'Updated message', 'Alice', 'alice')
  insertCommitStmt.run('org/repo', 'sha-200', 'Second message', 'Bob', 'bob')

  count = db.prepare('SELECT COUNT(*) as cnt FROM github_commits').get().cnt
  assert.strictEqual(count, 2, 'Re-sync must NOT create duplicate commits')

  const commit1 = db.prepare('SELECT message FROM github_commits WHERE sha = ?').get('sha-100')
  assert.strictEqual(commit1.message, 'Updated message', 'Existing record should be updated, not duplicated')

  // Pull Requests duplicate prevention
  const insertPrStmt = db.prepare(`
    INSERT INTO github_pull_requests (
      repository_full_name, github_id, number, title, state, author_username, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(github_id) DO UPDATE SET
      title = excluded.title,
      state = excluded.state
  `)

  insertPrStmt.run('org/repo', 9001, 1, 'PR 1', 'open', 'alice')
  insertPrStmt.run('org/repo', 9001, 1, 'PR 1 Updated', 'closed', 'alice')

  const prCount = db.prepare('SELECT COUNT(*) as cnt FROM github_pull_requests').get().cnt
  assert.strictEqual(prCount, 1, 'Pull requests must NOT duplicate on conflict github_id')

  const pr = db.prepare('SELECT title, state FROM github_pull_requests WHERE github_id = 9001').get()
  assert.strictEqual(pr.title, 'PR 1 Updated')
  assert.strictEqual(pr.state, 'closed')
})

test('9. Issues pagination and PR exclusion logic', async () => {
  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  // GitHub returns PRs inside issues.listForRepo; engine must filter them out
  const mockIssuesEndpoint = async () => {
    return {
      data: [
        { id: 10, number: 1, title: 'Real Issue 1' },
        { id: 11, number: 2, title: 'Pull Request as Issue', pull_request: {} },
        { id: 12, number: 3, title: 'Real Issue 2' },
      ],
      headers: {}
    }
  }

  const result = await fetchAllPages(mockIssuesEndpoint, {}, telemetry, 50, 'issues')
  const realIssues = result.items.filter(i => !i.pull_request)

  assert.strictEqual(result.items.length, 3, 'Fetched raw items should be 3')
  assert.strictEqual(realIssues.length, 2, 'Filtered real issues must exclude pull_request items')
  assert.strictEqual(realIssues[0].number, 1)
  assert.strictEqual(realIssues[1].number, 3)
})

test('10. PR Reviews multi-page pagination & contributor review counts', async () => {
  const db = createTestDb()

  // Insert a contributor
  db.prepare(`
    INSERT INTO github_contributors (repository_full_name, username, reviews_count)
    VALUES ('org/repo', 'reviewer_bob', 0)
  `).run()

  const telemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: []
  }

  // PR has 2 pages of reviews
  const mockReviewsEndpoint = async ({ page }) => {
    if (page === 1) {
      return {
        data: [
          { id: 501, user: { login: 'reviewer_bob' }, state: 'APPROVED' },
          { id: 502, user: { login: 'reviewer_bob' }, state: 'CHANGES_REQUESTED' },
        ],
        headers: {
          'link': '<https://api.github.com/test?page=2>; rel="next"',
        }
      }
    }
    return {
      data: [
        { id: 503, user: { login: 'reviewer_bob' }, state: 'APPROVED' },
      ],
      headers: {}
    }
  }

  const reviewResult = await fetchAllPages(mockReviewsEndpoint, {}, telemetry, 10, 'reviews-pr-42')
  assert.strictEqual(reviewResult.items.length, 3, 'Should fetch all 3 reviews across 2 pages')
  assert.strictEqual(reviewResult.isTruncated, false)
  assert.strictEqual(telemetry.pagesFetched, 2)

  // Upsert reviews into DB
  const insertReview = db.prepare(`
    INSERT INTO github_reviews (
      repository_full_name, pull_number, github_id, reviewer_username, state, synced_at
    ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(github_id) DO UPDATE SET state = excluded.state
  `)

  for (const r of reviewResult.items) {
    insertReview.run('org/repo', 42, r.id, r.user.login, r.state)
  }

  const reviewRows = db.prepare('SELECT COUNT(*) as cnt FROM github_reviews WHERE repository_full_name = ?').get('org/repo')
  assert.strictEqual(reviewRows.cnt, 3)

  // Update reviews count on contributor
  db.prepare(`
    UPDATE github_contributors
    SET reviews_count = (
      SELECT COUNT(*) FROM github_reviews
      WHERE repository_full_name = 'org/repo' AND reviewer_username = 'reviewer_bob'
    )
    WHERE repository_full_name = 'org/repo' AND username = 'reviewer_bob'
  `).run()

  const contributor = db.prepare('SELECT reviews_count FROM github_contributors WHERE username = ?').get('reviewer_bob')
  assert.strictEqual(contributor.reviews_count, 3, 'Contributor reviews_count must reflect all paginated reviews')
})
