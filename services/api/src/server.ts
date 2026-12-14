
import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import { Octokit } from 'octokit'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SyncTelemetry,
  parseRateLimitHeaders,
  syncWithRetry,
  fetchAllPages
} from './sync-helpers.js'

const app = express()
const PORT = Number(process.env.PORT) || 4000
const octokit = new Octokit(
  process.env.GITHUB_TOKEN ? { auth: process.env.GITHUB_TOKEN } : {}
)

// SQLite database setup
const currentDir = dirname(fileURLToPath(import.meta.url))
const dataDir = resolve(currentDir, '..', 'data')

mkdirSync(dataDir, { recursive: true })

const db = new DatabaseSync(resolve(dataDir, 'teampulse.db'))

// Configure database performance and relational constraints
try {
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA foreign_keys = ON;')
} catch (e) {
  console.error('Failed to configure SQLite PRAGMAs:', e)
}

// Ensure schema_migrations table exists for version-controlled non-destructive migrations
db.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version TEXT NOT NULL UNIQUE,
    applied_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create repositories table
db.exec(`
  CREATE TABLE IF NOT EXISTS repositories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    github_id INTEGER NOT NULL UNIQUE,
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
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create contributions table
db.exec(`
  CREATE TABLE IF NOT EXISTS contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    date TEXT NOT NULL,
    repository TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create projects table
db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    members INTEGER DEFAULT 1,
    progress INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create settings table
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create ai_insights table
db.exec(`
  CREATE TABLE IF NOT EXISTS ai_insights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository TEXT,
    summary TEXT NOT NULL,
    score INTEGER DEFAULT 0,
    metrics_json TEXT,
    recommendations_json TEXT,
    evaluations_json TEXT,
    provider TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create chat_messages table
db.exec(`
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    message TEXT NOT NULL,
    role TEXT DEFAULT 'user',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// Create github_contributors table
db.exec(`
  CREATE TABLE IF NOT EXISTS github_contributors (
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
    synced_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(repository_full_name, username)
  )
`)

// Create github_commits table
db.exec(`
  CREATE TABLE IF NOT EXISTS github_commits (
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
  )
`)

// Create github_pull_requests table
db.exec(`
  CREATE TABLE IF NOT EXISTS github_pull_requests (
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
  )
`)

// Create github_issues table
db.exec(`
  CREATE TABLE IF NOT EXISTS github_issues (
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
  )
`)

// Create sync_history table
db.exec(`
  CREATE TABLE IF NOT EXISTS sync_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_full_name TEXT NOT NULL,
    status TEXT NOT NULL,
    contributors_count INTEGER DEFAULT 0,
    commits_count INTEGER DEFAULT 0,
    pulls_count INTEGER DEFAULT 0,
    issues_count INTEGER DEFAULT 0,
    error_message TEXT,
    synced_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`)

// --- Version-Controlled Non-Destructive Migrations ---
function runDatabaseMigrations() {
  const columnExists = (table: string, column: string): boolean => {
    try {
      const cols = (db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>).map(c => c.name)
      return cols.includes(column)
    } catch {
      return false
    }
  }

  const isMigrationApplied = (version: string): boolean => {
    try {
      const row = db.prepare('SELECT id FROM schema_migrations WHERE version = ?').get(version)
      return !!row
    } catch {
      return false
    }
  }

  const executeMigration = (version: string, migrationFn: () => void) => {
    if (isMigrationApplied(version)) {
      return
    }
    db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      migrationFn()
      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version)
      db.exec('COMMIT;')
    } catch (error) {
      try {
        db.exec('ROLLBACK;')
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr)
      }
      console.error(`Migration ${version} failed and was rolled back:`, error)
      throw error
    }
  }

  // 001: Initial schema baseline
  executeMigration('001_initial_schema', () => {
    // Baseline registration
  })

  // 002: Repository & Contribution lifecycle columns
  executeMigration('002_contributions_lifecycle', () => {
    if (!columnExists('repositories', 'last_synced_at')) {
      db.exec("ALTER TABLE repositories ADD COLUMN last_synced_at TEXT")
    }
    if (!columnExists('repositories', 'sync_status')) {
      db.exec("ALTER TABLE repositories ADD COLUMN sync_status TEXT DEFAULT 'idle'")
    }
    if (!columnExists('repositories', 'sync_error')) {
      db.exec("ALTER TABLE repositories ADD COLUMN sync_error TEXT")
    }
    if (!columnExists('contributions', 'hours')) {
      db.exec("ALTER TABLE contributions ADD COLUMN hours REAL DEFAULT 0")
    }
    if (!columnExists('contributions', 'source')) {
      db.exec("ALTER TABLE contributions ADD COLUMN source TEXT DEFAULT 'manual'")
    }
    if (!columnExists('contributions', 'status')) {
      db.exec("ALTER TABLE contributions ADD COLUMN status TEXT DEFAULT 'approved'")
    }
    if (!columnExists('contributions', 'reviewer')) {
      db.exec("ALTER TABLE contributions ADD COLUMN reviewer TEXT")
    }
    if (!columnExists('contributions', 'evidence_url')) {
      db.exec("ALTER TABLE contributions ADD COLUMN evidence_url TEXT")
    }
    if (!columnExists('contributions', 'verified_at')) {
      db.exec("ALTER TABLE contributions ADD COLUMN verified_at TEXT")
    }
  })

  // 003: Contributor bot identification
  executeMigration('003_contributors_bot_tracking', () => {
    if (!columnExists('github_contributors', 'is_bot')) {
      db.exec("ALTER TABLE github_contributors ADD COLUMN is_bot INTEGER DEFAULT 0")
    }
    db.prepare(`
      UPDATE github_contributors 
      SET is_bot = 1 
      WHERE username LIKE '%[bot]' 
         OR username LIKE '%bot'
         OR LOWER(username) IN ('dependabot', 'github-actions', 'snyk-bot', 'snyk-io', 'streamlitbot', 'greenkeeper')
    `).run()
  })

  // 004: Pull request diff stats
  executeMigration('004_pull_requests_diff_stats', () => {
    if (!columnExists('github_pull_requests', 'additions')) {
      db.exec("ALTER TABLE github_pull_requests ADD COLUMN additions INTEGER DEFAULT 0")
    }
    if (!columnExists('github_pull_requests', 'deletions')) {
      db.exec("ALTER TABLE github_pull_requests ADD COLUMN deletions INTEGER DEFAULT 0")
    }
    if (!columnExists('github_pull_requests', 'changed_files')) {
      db.exec("ALTER TABLE github_pull_requests ADD COLUMN changed_files INTEGER DEFAULT 0")
    }
  })

  // 005: Query performance indexes
  executeMigration('005_performance_indexes', () => {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_commits_repo_name ON github_commits(repository_full_name);
      CREATE INDEX IF NOT EXISTS idx_commits_author ON github_commits(author_username);
      CREATE INDEX IF NOT EXISTS idx_prs_repo_name ON github_pull_requests(repository_full_name);
      CREATE INDEX IF NOT EXISTS idx_issues_repo_name ON github_issues(repository_full_name);
      CREATE INDEX IF NOT EXISTS idx_contributors_repo_name ON github_contributors(repository_full_name);
      CREATE INDEX IF NOT EXISTS idx_contributors_username ON github_contributors(username);
      CREATE INDEX IF NOT EXISTS idx_contributions_member ON contributions(member);
      CREATE INDEX IF NOT EXISTS idx_contributions_repo ON contributions(repository);
    `)
  })

  // 006: Settings table default weights
  executeMigration('006_settings_defaults', () => {
    const defaults = [
      ['weight_commit', '10'],
      ['weight_pr_merged', '25'],
      ['weight_pr_opened', '5'],
      ['weight_review', '15'],
      ['weight_issue', '10'],
      ['weight_manual_hour', '8'],
      ['exclude_bots', '1']
    ]
    for (const [k, v] of defaults) {
      db.prepare(`
        INSERT INTO settings (key, value, updated_at) 
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO NOTHING
      `).run(k, v)
    }
  })

  // 007: Refine bot classification with literal escaped underscore and strict account whitelist
  executeMigration('007_refine_bot_classification', () => {
    // Flag verified bot patterns using escaped literal underscore (%/_bot ESCAPE '/')
    db.prepare(`
      UPDATE github_contributors 
      SET is_bot = 1 
      WHERE username LIKE '%[bot]' 
         OR username LIKE '%-bot'
         OR username LIKE '%/_bot' ESCAPE '/'
         OR LOWER(username) IN (
           'dependabot', 
           'github-actions', 
           'snyk-bot', 
           'snyk-io', 
           'streamlitbot', 
           'greenkeeper', 
           'codecov', 
           'renovate', 
           'imgbot', 
           'sonarcloud', 
           'coveralls'
         )
    `).run()

    // Safety guard: ensure regular human usernames (e.g. abbot, talbot) are strictly reset to 0
    db.prepare(`
      UPDATE github_contributors 
      SET is_bot = 0 
      WHERE is_bot = 1
        AND NOT (
          username LIKE '%[bot]' 
          OR username LIKE '%-bot'
          OR username LIKE '%/_bot' ESCAPE '/'
          OR LOWER(username) IN (
            'dependabot', 
            'github-actions', 
            'snyk-bot', 
            'snyk-io', 
            'streamlitbot', 
            'greenkeeper', 
            'codecov', 
            'renovate', 
            'imgbot', 
            'sonarcloud', 
            'coveralls'
          )
        )
    `).run()
  })

  // 008: Reviews table and sync telemetry metrics
  executeMigration('008_create_reviews_and_sync_metrics', () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS github_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        repository_full_name TEXT NOT NULL,
        pull_number INTEGER NOT NULL,
        github_id INTEGER NOT NULL UNIQUE,
        reviewer_username TEXT NOT NULL,
        state TEXT NOT NULL,
        submitted_at TEXT NOT NULL,
        html_url TEXT,
        synced_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_reviews_repo_name ON github_reviews(repository_full_name);
      CREATE INDEX IF NOT EXISTS idx_reviews_reviewer ON github_reviews(reviewer_username);
    `)

    if (!columnExists('github_contributors', 'reviews_count')) {
      db.exec("ALTER TABLE github_contributors ADD COLUMN reviews_count INTEGER DEFAULT 0")
    }

    if (!columnExists('sync_history', 'pages_fetched')) {
      db.exec("ALTER TABLE sync_history ADD COLUMN pages_fetched INTEGER DEFAULT 0")
    }
    if (!columnExists('sync_history', 'records_fetched')) {
      db.exec("ALTER TABLE sync_history ADD COLUMN records_fetched INTEGER DEFAULT 0")
    }
    if (!columnExists('sync_history', 'rate_limit_remaining')) {
      db.exec("ALTER TABLE sync_history ADD COLUMN rate_limit_remaining INTEGER")
    }
    if (!columnExists('sync_history', 'rate_limit_reset')) {
      db.exec("ALTER TABLE sync_history ADD COLUMN rate_limit_reset TEXT")
    }
    if (!columnExists('sync_history', 'duration_ms')) {
      db.exec("ALTER TABLE sync_history ADD COLUMN duration_ms INTEGER DEFAULT 0")
    }
  })

  // 009: Cached GitHub repository metadata
  executeMigration('009_github_repository_cache', () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS github_repository_cache (
        full_name TEXT PRIMARY KEY,
        response_json TEXT NOT NULL,
        cached_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_github_repository_cache_time
      ON github_repository_cache(cached_at);
    `)
  })
}

try {
  runDatabaseMigrations()
} catch (e) {
  console.error('Database migration error:', e)
}

// Seed initial projects if empty
const existingProjects = db.prepare('SELECT COUNT(*) as count FROM projects').get() as { count: number } | undefined
if (Number(existingProjects?.count || 0) === 0) {
  db.prepare(`
    INSERT INTO projects (name, description, members, progress)
    VALUES
      ('Contribution Analyzer', 'GitHub team contribution analysis', 6, 78),
      ('Team Workspace UI', 'Team collaboration workspace', 4, 52)
  `).run()
}

// Seed initial chat messages if empty
const existingChat = db.prepare('SELECT COUNT(*) as count FROM chat_messages').get() as { count: number } | undefined
if (Number(existingChat?.count || 0) === 0) {
  db.prepare(`
    INSERT INTO chat_messages (sender, message, role)
    VALUES
      ('System', 'Welcome to the TeamPulse Workspace! You can coordinate work and ask the AI Assistant for contribution analysis here.', 'system'),
      ('Arun Kumar', 'I have updated the authentication module and created pull request #14.', 'user'),
      ('Sanjay P', 'Code review looks good. All unit tests are passing.', 'user')
  `).run()
}

// Settings helper
function getSetting(key: string): string | null {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    return row?.value ?? null
  } catch {
    return null
  }
}


type GitHubRepositoryPayload = {
  id: number
  name: string
  fullName: string
  owner: string
  url: string
  description: string | null
  visibility: 'Private' | 'Public'
  defaultBranch: string
  stars: number
  forks: number
  openIssues: number
  language: string | null
  lastUpdated: string
}

function readGitHubRepositoryCache(
  fullName: string
): { repository: GitHubRepositoryPayload; fresh: boolean } | null {
  try {
    const row = db.prepare(`
      SELECT response_json,
             (strftime('%s', 'now') - strftime('%s', cached_at)) AS age_seconds
      FROM github_repository_cache
      WHERE full_name = ?
    `).get(fullName) as {
      response_json: string
      age_seconds: number | null
    } | undefined

    if (!row) return null

    const repository = JSON.parse(row.response_json) as GitHubRepositoryPayload

    if (
      !repository ||
      typeof repository.id !== 'number' ||
      repository.fullName !== fullName ||
      typeof repository.name !== 'string'
    ) {
      return null
    }

    return {
      repository,
      fresh: row.age_seconds !== null && row.age_seconds <= 900
    }
  } catch (error) {
    console.warn('[GitHub Cache] Read failed:', error)
    return null
  }
}

function writeGitHubRepositoryCache(
  fullName: string,
  repository: GitHubRepositoryPayload
) {
  try {
    db.prepare(`
      INSERT INTO github_repository_cache (full_name, response_json, cached_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(full_name) DO UPDATE SET
        response_json = excluded.response_json,
        cached_at = CURRENT_TIMESTAMP
    `).run(fullName, JSON.stringify(repository))
  } catch (error) {
    console.warn('[GitHub Cache] Write failed:', error)
  }
}

function setSetting(key: string, value: string) {
  db.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(key, value)
}

function getOctokit() {
  const token = getSetting('github_token') || process.env.GITHUB_TOKEN
  return new Octokit(token ? { auth: token } : {})
}

app.use(cors({
  origin: process.env.WEB_ORIGIN
    ? process.env.WEB_ORIGIN.split(',').map(origin => origin.trim())
    : ['http://localhost:5173', 'http://localhost:5174']
}))

app.use(express.json())

const CONTRIBUTION_TYPES = [
  'Code',
  'Bug Fix',
  'Documentation',
  'Testing',
  'Code Review',
  'Research'
] as const

// Repository response format
const repositorySelect = `
  SELECT
    id AS dbId,
    github_id AS id,
    name,
    full_name AS fullName,
    owner,
    url,
    description,
    visibility,
    default_branch AS defaultBranch,
    stars,
    forks,
    open_issues AS openIssues,
    language,
    last_updated AS lastUpdated,
    last_synced_at AS lastSyncedAt,
    COALESCE(sync_status, 'idle') AS syncStatus,
    sync_error AS syncError,
    created_at AS createdAt
  FROM repositories
`

// Contribution response format
const contributionSelect = `
  SELECT
    id,
    member,
    type,
    description,
    date,
    repository,
    COALESCE(hours, 0) AS hours,
    COALESCE(source, 'manual') AS source,
    COALESCE(status, 'approved') AS status,
    reviewer,
    evidence_url AS evidenceUrl,
    verified_at AS verifiedAt,
    created_at AS createdAt
  FROM contributions
`

// Backend health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'TeamPulse API is running'
  })
})

// Fetch GitHub repository information with a 15-minute cache
app.get('/api/github/repository', async (req, res) => {
  let fullName = ''

  try {
    const url = String(req.query.url || '')
    const parsedUrl = new URL(url)

    if (
      parsedUrl.hostname !== 'github.com' &&
      parsedUrl.hostname !== 'www.github.com'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid GitHub repository URL'
      })
    }

    const parts = parsedUrl.pathname.split('/').filter(Boolean)

    if (parts.length !== 2) {
      return res.status(400).json({
        success: false,
        message: 'URL must contain owner and repository name'
      })
    }

    const owner = parts[0]
    const repo = parts[1].replace(/\.git$/, '')

    if (!owner || !repo) {
      return res.status(400).json({
        success: false,
        message: 'Invalid repository URL'
      })
    }

    fullName = `${owner}/${repo}`

    const cached = readGitHubRepositoryCache(fullName)

    if (cached?.fresh) {
      return res.json({
        success: true,
        repository: cached.repository,
        cache: { hit: true, stale: false }
      })
    }

    const octokitClient = getOctokit()
    const { data } = await octokitClient.rest.repos.get({ owner, repo })

    const repository: GitHubRepositoryPayload = {
      id: data.id,
      name: data.name,
      fullName: data.full_name,
      owner: data.owner.login,
      url: data.html_url,
      description: data.description,
      visibility: data.private ? 'Private' : 'Public',
      defaultBranch: data.default_branch,
      stars: data.stargazers_count,
      forks: data.forks_count,
      openIssues: data.open_issues_count,
      language: data.language,
      lastUpdated: data.updated_at
    }

    writeGitHubRepositoryCache(fullName, repository)

    return res.json({
      success: true,
      repository,
      cache: { hit: false, stale: false }
    })
  } catch (error: unknown) {
    const status =
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      typeof error.status === 'number'
        ? error.status
        : 500

    const cached = fullName ? readGitHubRepositoryCache(fullName) : null
    const canUseStaleCache =
      status === 403 || status === 429 ||
      status === 500 || status === 502 ||
      status === 503 || status === 504

    if (cached && !cached.fresh && canUseStaleCache) {
      return res.json({
        success: true,
        repository: cached.repository,
        cache: { hit: true, stale: true },
        notice: 'GitHub is temporarily unavailable or rate-limited. Showing previously cached repository details.'
      })
    }

    return res.status(status).json({
      success: false,
      message:
        status === 404
          ? 'Repository not found. If this repository is private, configure a GitHub Personal Access Token in Settings.'
          : status === 403 || status === 429
            ? (error instanceof Error
                ? error.message
                : 'GitHub API rate limit exceeded or access restricted. Add a GitHub Token in Settings for a higher quota.')
            : 'Unable to fetch repository details'
    })
  }
})

// Get GitHub repository contributors
app.get('/api/github/contributors', async (req, res) => {
  try {
    const owner = String(req.query.owner || '').trim()
    const repo = String(req.query.repo || '').trim()

    if (!owner || !repo) {
      return res.status(400).json({
        success: false,
        message: 'Repository owner and name are required'
      })
    }

    const octokitClient = getOctokit()
    const contributors = await octokitClient.paginate(
      octokitClient.rest.repos.listContributors,
      {
        owner,
        repo,
        per_page: 100
      }
    )

    const formattedContributors = contributors.map((contributor, index) => ({
      id: contributor.id,
      username: contributor.login,
      profileUrl: contributor.html_url,
      avatarUrl: contributor.avatar_url,
      contributions: contributor.contributions,
      rank: index + 1,
      type: contributor.type
    }))

    return res.json({
      success: true,
      repository: `${owner}/${repo}`,
      totalContributors: formattedContributors.length,
      contributors: formattedContributors
    })
  } catch (error: unknown) {
    const status =
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      typeof error.status === 'number'
        ? error.status
        : 500

    console.error('Contributor fetching error:', error)

    return res.status(status).json({
      success: false,
      message:
        status === 404
          ? 'Repository not found or contributors are unavailable'
          : status === 403
            ? 'GitHub API rate limit or access restriction'
            : 'Unable to fetch repository contributors'
    })
  }
})

// Get all saved repositories
app.get('/api/repositories', (_req, res) => {
  try {
    const repositories = db.prepare(`
      ${repositorySelect}
      ORDER BY created_at DESC
    `).all()

    return res.json({
      success: true,
      repositories
    })
  } catch (error) {
    console.error('Repository loading error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to load saved repositories'
    })
  }
})

// Save a repository
app.post('/api/repositories', (req, res) => {
  try {
    const repository = req.body
    const githubId = Number(repository?.id)

    if (
      !Number.isSafeInteger(githubId) ||
      githubId <= 0 ||
      typeof repository?.name !== 'string' ||
      typeof repository?.fullName !== 'string' ||
      typeof repository?.owner !== 'string' ||
      typeof repository?.url !== 'string' ||
      typeof repository?.visibility !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid repository information'
      })
    }

    const existing = db.prepare(`
      SELECT github_id
      FROM repositories
      WHERE github_id = ?
    `).get(githubId)

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'This repository is already saved'
      })
    }

    db.prepare(`
      INSERT INTO repositories (
        github_id,
        name,
        full_name,
        owner,
        url,
        description,
        visibility,
        default_branch,
        stars,
        forks,
        open_issues,
        language,
        last_updated
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      githubId,
      repository.name,
      repository.fullName,
      repository.owner,
      repository.url,
      repository.description ?? null,
      repository.visibility,
      repository.defaultBranch ?? null,
      Number(repository.stars) || 0,
      Number(repository.forks) || 0,
      Number(repository.openIssues) || 0,
      repository.language ?? null,
      repository.lastUpdated ?? null
    )

    const savedRepository = db.prepare(`
      ${repositorySelect}
      WHERE github_id = ?
    `).get(githubId)

    // Trigger background sync for this repository
    syncRepository(repository.fullName).catch(err => {
      console.warn(`Background sync failed for ${repository.fullName}:`, err instanceof Error ? err.message : String(err))
    })

    return res.status(201).json({
      success: true,
      message: 'Repository saved successfully',
      repository: savedRepository
    })
  } catch (error) {
    console.error('Repository save error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to save repository'
    })
  }
})

// Delete a saved repository
app.delete('/api/repositories/:githubId', (req, res) => {
  try {
    const githubId = Number(req.params.githubId)

    if (!Number.isSafeInteger(githubId) || githubId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid repository ID'
      })
    }

    const result = db.prepare(`
      DELETE FROM repositories
      WHERE github_id = ?
    `).run(githubId)

    if (Number(result.changes) === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repository not found'
      })
    }

    return res.json({
      success: true,
      message: 'Repository deleted successfully'
    })
  } catch (error) {
    console.error('Repository delete error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to delete repository'
    })
  }
})

// =====================================
// CONTRIBUTIONS API
// =====================================

// Get all contributions
app.get('/api/contributions', (_req, res) => {
  try {
    const contributions = db.prepare(`
      ${contributionSelect}
      ORDER BY date DESC, id DESC
    `).all()

    return res.json({
      success: true,
      total: contributions.length,
      contributions
    })
  } catch (error) {
    console.error('Contribution loading error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to load contributions'
    })
  }
})

// Add a contribution
app.post('/api/contributions', (req, res) => {
  try {
    const { member, type, description, date, repository, hours, status, reviewer, evidenceUrl } = req.body ?? {}

    if (
      typeof member !== 'string' ||
      !member.trim() ||
      typeof description !== 'string' ||
      !description.trim() ||
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof type !== 'string' ||
      !CONTRIBUTION_TYPES.includes(
        type as typeof CONTRIBUTION_TYPES[number]
      ) ||
      (repository !== undefined &&
        repository !== null &&
        typeof repository !== 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid contribution information'
      })
    }

    const validStatus = typeof status === 'string' && ['approved', 'pending', 'rejected'].includes(status) ? status : 'approved'
    const validReviewer = typeof reviewer === 'string' && reviewer.trim() ? reviewer.trim() : null
    const validEvidence = typeof evidenceUrl === 'string' && evidenceUrl.trim() ? evidenceUrl.trim() : null

    const result = db.prepare(`
      INSERT INTO contributions (
        member,
        type,
        description,
        date,
        repository,
        hours,
        source,
        status,
        reviewer,
        evidence_url
      )
      VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?)
    `).run(
      member.trim(),
      type,
      description.trim(),
      date,
      repository?.trim() || null,
      Number(hours) || 0,
      validStatus,
      validReviewer,
      validEvidence
    )

    const contribution = db.prepare(`
      ${contributionSelect}
      WHERE id = ?
    `).get(Number(result.lastInsertRowid))

    return res.status(201).json({
      success: true,
      message: 'Contribution added successfully',
      contribution
    })
  } catch (error) {
    console.error('Contribution save error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to save contribution'
    })
  }
})

// Update a contribution
app.put('/api/contributions/:id', (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid contribution ID'
      })
    }

    const { member, type, description, date, repository, hours, status, reviewer, evidenceUrl } = req.body ?? {}

    if (
      typeof member !== 'string' ||
      !member.trim() ||
      typeof description !== 'string' ||
      !description.trim() ||
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof type !== 'string' ||
      !CONTRIBUTION_TYPES.includes(
        type as typeof CONTRIBUTION_TYPES[number]
      ) ||
      (repository !== undefined &&
        repository !== null &&
        typeof repository !== 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid contribution information'
      })
    }

    const result = db.prepare(`
      UPDATE contributions
      SET member = ?, 
          type = ?, 
          description = ?, 
          date = ?, 
          repository = ?, 
          hours = ?,
          status = CASE WHEN ? IS NOT NULL THEN ? ELSE status END,
          reviewer = CASE WHEN ? IS NOT NULL THEN ? ELSE reviewer END,
          evidence_url = CASE WHEN ? IS NOT NULL THEN ? ELSE evidence_url END
      WHERE id = ?
    `).run(
      member.trim(),
      type,
      description.trim(),
      date,
      repository?.trim() || null,
      Number(hours) || 0,
      status ?? null,
      status ?? null,
      reviewer ?? null,
      reviewer ?? null,
      evidenceUrl ?? null,
      evidenceUrl ?? null,
      id
    )

    if (Number(result.changes) === 0) {
      return res.status(404).json({
        success: false,
        message: 'Contribution not found'
      })
    }

    const contribution = db.prepare(`
      ${contributionSelect}
      WHERE id = ?
    `).get(id)

    return res.json({
      success: true,
      message: 'Contribution updated successfully',
      contribution
    })
  } catch (error) {
    console.error('Contribution update error:', error)
    return res.status(500).json({
      success: false,
      message: 'Unable to update contribution'
    })
  }
})

// Delete a contribution
app.delete('/api/contributions/:id', (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid contribution ID'
      })
    }

    const result = db.prepare(`
      DELETE FROM contributions
      WHERE id = ?
    `).run(id)

    if (Number(result.changes) === 0) {
      return res.status(404).json({
        success: false,
        message: 'Contribution not found'
      })
    }

    return res.json({
      success: true,
      message: 'Contribution deleted successfully'
    })
  } catch (error) {
    console.error('Contribution delete error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to delete contribution'
    })
  }
})

// =====================================
// REPOSITORY SYNC ENGINE
// =====================================
// Helper functions (syncWithRetry, fetchAllPages, parseRateLimitHeaders)
// are imported from ./sync-helpers.js for pure decoupled execution.

// Prevent duplicate concurrent syncs for the same repository.
// All callers share the same in-flight promise.
const activeRepositorySyncs = new Map<string, Promise<unknown>>()

function syncRepository(repoFullName: string): Promise<unknown> {
  const existingSync = activeRepositorySyncs.get(repoFullName)
  if (existingSync) {
    console.log(`[Sync] Reusing active sync for ${repoFullName}`)
    return existingSync
  }

  const syncPromise = performRepositorySync(repoFullName).finally(() => {
    if (activeRepositorySyncs.get(repoFullName) === syncPromise) {
      activeRepositorySyncs.delete(repoFullName)
    }
  })

  activeRepositorySyncs.set(repoFullName, syncPromise)
  return syncPromise
}

async function performRepositorySync(repoFullName: string) {
  const [owner, repo] = repoFullName.split('/')
  if (!owner || !repo) {
    throw new Error('Invalid repository full name format (owner/repo required)')
  }

  const octokitClient = getOctokit()
  const syncStart = Date.now()

  // Telemetry state for this sync run
  const telemetry: SyncTelemetry = {
    pagesFetched: 0,
    recordsFetched: 0,
    recordsUpserted: 0,
    rateLimitRemaining: null,
    rateLimitReset: null,
    truncatedEndpoints: [],
  }

  // Partial-sync flag: set true if any section fails or is truncated mid-way
  let isPartial = false
  let partialReason = ''

  // Mark repository as syncing
  db.prepare(`
    UPDATE repositories
    SET sync_status = 'syncing', sync_error = NULL
    WHERE full_name = ?
  `).run(repoFullName)

  try {
    // ------------------------------------------------------------------
    // 1. Repository metadata
    // ------------------------------------------------------------------
    const { data: repoData } = await syncWithRetry(
      () => octokitClient.rest.repos.get({ owner, repo }),
      telemetry
    )
    db.prepare(`
      UPDATE repositories
      SET name = ?, owner = ?, url = ?, description = ?, visibility = ?,
          default_branch = ?, stars = ?, forks = ?, open_issues = ?, language = ?,
          last_updated = ?
      WHERE full_name = ?
    `).run(
      repoData.name,
      repoData.owner.login,
      repoData.html_url,
      repoData.description ?? null,
      repoData.private ? 'Private' : 'Public',
      repoData.default_branch,
      repoData.stargazers_count,
      repoData.forks_count,
      repoData.open_issues_count,
      repoData.language ?? null,
      repoData.updated_at,
      repoFullName
    )

    // Get DB repo id for FK references
    const repoRow = db.prepare('SELECT id FROM repositories WHERE full_name = ?').get(repoFullName) as { id: number } | undefined
    const repoDbId = repoRow?.id ?? null

    // ------------------------------------------------------------------
    // 2. Contributors — FULLY PAGINATED with rate-limit and retry tracking
    // ------------------------------------------------------------------
    interface GhContributorItem {
      login?: string
      avatar_url?: string
      html_url?: string
      contributions?: number
    }
    const pagesContribStart = telemetry.pagesFetched
    let contributors: GhContributorItem[] = []
    try {
      const contribResult = await fetchAllPages<GhContributorItem>(
        (p: Record<string, unknown>) => octokitClient.rest.repos.listContributors({ owner, repo, ...p }),
        {},
        telemetry,
        50,
        'contributors'
      )
      contributors = contribResult.items
      if (contribResult.isTruncated) {
        isPartial = true
        partialReason += `${contribResult.truncationReason}; `
      }
      console.log(`[Sync] ${repoFullName}: fetched ${contributors.length} contributors across ${telemetry.pagesFetched - pagesContribStart} pages`)
    } catch (contribErr) {
      console.warn(`[Sync] Could not paginate contributors for ${repoFullName}:`, contribErr)
      isPartial = true
      partialReason += 'contributors-fetch-failed; '
    }

    const insertContributorStmt = db.prepare(`
      INSERT INTO github_contributors (
        repository_id, repository_full_name, username, avatar_url, profile_url, contributions_count, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(repository_full_name, username) DO UPDATE SET
        repository_id = excluded.repository_id,
        avatar_url = excluded.avatar_url,
        profile_url = excluded.profile_url,
        contributions_count = excluded.contributions_count,
        synced_at = CURRENT_TIMESTAMP
    `)

    for (const c of contributors) {
      if (!c.login) continue
      insertContributorStmt.run(
        repoDbId,
        repoFullName,
        c.login,
        c.avatar_url || null,
        c.html_url || `https://github.com/${c.login}`,
        Number(c.contributions) || 0
      )
      telemetry.recordsUpserted++
    }

    // ------------------------------------------------------------------
    // 3. Commits — FULLY PAGINATED (was: single page of 100)
    // ------------------------------------------------------------------
    interface GhCommitItem {
      sha: string
      commit: {
        message: string
        author?: { name?: string; email?: string; date?: string } | null
      }
      author?: { login?: string; avatar_url?: string } | null
      html_url?: string
    }

    let commits: GhCommitItem[] = []
    try {
      const commitResult = await fetchAllPages<GhCommitItem>(
        (p: Record<string, unknown>) => octokitClient.rest.repos.listCommits({ owner, repo, ...p }),
        {},
        telemetry,
        50,
        'commits'
      )
      commits = commitResult.items
      if (commitResult.isTruncated) {
        isPartial = true
        partialReason += `${commitResult.truncationReason}; `
      }
      console.log(`[Sync] ${repoFullName}: fetched ${commits.length} commits across ${telemetry.pagesFetched} pages`)
    } catch (commitErr) {
      console.warn(`[Sync] Could not paginate commits for ${repoFullName}:`, commitErr)
      isPartial = true
      partialReason += 'commits-fetch-failed; '
    }

    const insertCommitStmt = db.prepare(`
      INSERT INTO github_commits (
        repository_full_name, sha, message, author_name, author_username, author_email, author_avatar_url, committed_at, url, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(sha) DO UPDATE SET
        message = excluded.message,
        author_name = excluded.author_name,
        author_username = excluded.author_username,
        author_email = excluded.author_email,
        author_avatar_url = excluded.author_avatar_url,
        committed_at = excluded.committed_at,
        url = excluded.url,
        synced_at = CURRENT_TIMESTAMP
    `)

    let commitsUpserted = 0
    for (const cm of commits) {
      insertCommitStmt.run(
        repoFullName,
        cm.sha,
        cm.commit.message || 'No commit message',
        cm.commit.author?.name || cm.author?.login || 'Unknown',
        cm.author?.login || cm.commit.author?.name || null,
        cm.commit.author?.email || null,
        cm.author?.avatar_url || null,
        cm.commit.author?.date || new Date().toISOString(),
        cm.html_url || null
      )
      commitsUpserted++
    }
    telemetry.recordsUpserted += commitsUpserted

    // ------------------------------------------------------------------
    // 4. Pull Requests — FULLY PAGINATED (was: single page of 50)
    // ------------------------------------------------------------------
    interface GhPullItem {
      id: number
      number: number
      title: string
      state: string
      user?: { login?: string; avatar_url?: string } | null
      created_at: string
      merged_at?: string | null
      closed_at?: string | null
      html_url?: string
    }

    const pagesPrStart = telemetry.pagesFetched
    let pullRequests: GhPullItem[] = []
    try {
      const prResult = await fetchAllPages<GhPullItem>(
        (p: Record<string, unknown>) => octokitClient.rest.pulls.list({ owner, repo, state: 'all', ...p }),
        {},
        telemetry,
        50,
        'pull-requests'
      )
      pullRequests = prResult.items
      if (prResult.isTruncated) {
        isPartial = true
        partialReason += `${prResult.truncationReason}; `
      }
      console.log(`[Sync] ${repoFullName}: fetched ${pullRequests.length} PRs across ${telemetry.pagesFetched - pagesPrStart} pages`)
    } catch (prErr) {
      console.warn(`[Sync] Could not paginate pulls for ${repoFullName}:`, prErr)
      isPartial = true
      partialReason += 'prs-fetch-failed; '
    }

    const insertPrStmt = db.prepare(`
      INSERT INTO github_pull_requests (
        repository_full_name, github_id, number, title, state, is_merged, author_username, author_avatar_url, created_at, merged_at, closed_at, url, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(github_id) DO UPDATE SET
        title = excluded.title,
        state = excluded.state,
        is_merged = excluded.is_merged,
        author_username = excluded.author_username,
        author_avatar_url = excluded.author_avatar_url,
        merged_at = excluded.merged_at,
        closed_at = excluded.closed_at,
        synced_at = CURRENT_TIMESTAMP
    `)

    let prsUpserted = 0
    for (const pr of pullRequests) {
      insertPrStmt.run(
        repoFullName,
        pr.id,
        pr.number,
        pr.title,
        pr.state,
        pr.merged_at ? 1 : 0,
        pr.user?.login || 'Unknown',
        pr.user?.avatar_url || null,
        pr.created_at,
        pr.merged_at || null,
        pr.closed_at || null,
        pr.html_url || null
      )
      prsUpserted++
    }
    telemetry.recordsUpserted += prsUpserted

    // ------------------------------------------------------------------
    // 5. Issues — FULLY PAGINATED (was: single page of 50)
    //    GitHub issues endpoint returns both issues and PRs; filter PRs out.
    // ------------------------------------------------------------------
    interface GhIssueItem {
      id: number
      number: number
      title: string
      state: string
      pull_request?: unknown
      user?: { login?: string; avatar_url?: string } | null
      comments?: number
      created_at: string
      closed_at?: string | null
      html_url?: string
    }

    const pagesIssueStart = telemetry.pagesFetched
    let allIssueItems: GhIssueItem[] = []
    try {
      const issueResult = await fetchAllPages<GhIssueItem>(
        (p: Record<string, unknown>) => octokitClient.rest.issues.listForRepo({ owner, repo, state: 'all', ...p }),
        {},
        telemetry,
        50,
        'issues'
      )
      allIssueItems = issueResult.items
      if (issueResult.isTruncated) {
        isPartial = true
        partialReason += `${issueResult.truncationReason}; `
      }
    } catch (issueErr) {
      console.warn(`[Sync] Could not paginate issues for ${repoFullName}:`, issueErr)
      isPartial = true
      partialReason += 'issues-fetch-failed; '
    }

    // Filter out items that are actually pull requests (GitHub API quirk)
    const issues = allIssueItems.filter(i => !i.pull_request)
    console.log(
      `[Sync] ${repoFullName}: fetched ${allIssueItems.length} issue items (${issues.length} real issues) ` +
      `across ${telemetry.pagesFetched - pagesIssueStart} pages`
    )

    const insertIssueStmt = db.prepare(`
      INSERT INTO github_issues (
        repository_full_name, github_id, number, title, state, author_username, author_avatar_url, comments_count, created_at, closed_at, url, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(github_id) DO UPDATE SET
        title = excluded.title,
        state = excluded.state,
        comments_count = excluded.comments_count,
        closed_at = excluded.closed_at,
        synced_at = CURRENT_TIMESTAMP
    `)

    let issuesUpserted = 0
    for (const iss of issues) {
      insertIssueStmt.run(
        repoFullName,
        iss.id,
        iss.number,
        iss.title,
        iss.state,
        iss.user?.login || 'Unknown',
        iss.user?.avatar_url || null,
        iss.comments || 0,
        iss.created_at,
        iss.closed_at || null,
        iss.html_url || null
      )
      issuesUpserted++
    }
    telemetry.recordsUpserted += issuesUpserted

    // ------------------------------------------------------------------
    // 6. PR Reviews — NEW: fetch reviews for every pull request
    //    Uses per-PR list endpoint; fully paginated with link traversal.
    //    Each review upserted on github_id.
    // ------------------------------------------------------------------
    interface GhReviewItem {
      id: number
      user?: { login?: string } | null
      state: string
      submitted_at?: string | null
      html_url?: string
    }

    const insertReviewStmt = db.prepare(`
      INSERT INTO github_reviews (
        repository_full_name, pull_number, github_id, reviewer_username, state, submitted_at, html_url, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(github_id) DO UPDATE SET
        reviewer_username = excluded.reviewer_username,
        state = excluded.state,
        submitted_at = excluded.submitted_at,
        html_url = excluded.html_url,
        synced_at = CURRENT_TIMESTAMP
    `)

    const updateReviewsCountStmt = db.prepare(`
      UPDATE github_contributors
      SET reviews_count = (
        SELECT COUNT(*) FROM github_reviews
        WHERE repository_full_name = ? AND reviewer_username = ?
      )
      WHERE repository_full_name = ? AND username = ?
    `)

    let reviewsUpserted = 0
    let reviewsFailed = 0
    const reviewsTruncatedPrs: number[] = []

    // Only fetch reviews for PRs that actually exist (bounded by PR list)
    // Reviews themselves are fully paginated with link traversal & retry
    for (const pr of pullRequests) {
      try {
        const reviewResult = await fetchAllPages<GhReviewItem>(
          (p: Record<string, unknown>) => octokitClient.rest.pulls.listReviews({
            owner,
            repo,
            pull_number: pr.number,
            ...p,
          }),
          {},
          telemetry,
          10,
          `reviews-pr-${pr.number}`
        )

        if (reviewResult.isTruncated) {
          reviewsTruncatedPrs.push(pr.number)
        }

        for (const rv of reviewResult.items) {
          if (!rv.id) continue
          insertReviewStmt.run(
            repoFullName,
            pr.number,
            rv.id,
            rv.user?.login || 'unknown',
            rv.state,
            rv.submitted_at || null,
            rv.html_url || null
          )
          reviewsUpserted++
        }
      } catch (reviewErr) {
        reviewsFailed++
        // Non-fatal: some PRs may not be accessible
        console.warn(`[Sync] Could not fetch reviews for PR #${pr.number} in ${repoFullName}:`, reviewErr)
      }
    }

    if (reviewsFailed > 0) {
      isPartial = true
      partialReason += `reviews-fetch-failed-for-${reviewsFailed}-prs; `
    }

    if (reviewsTruncatedPrs.length > 0) {
      isPartial = true
      partialReason += `reviews-truncated-at-10-pages-for-prs-[${reviewsTruncatedPrs.join(',')}]; `
    }

    telemetry.recordsUpserted += reviewsUpserted
    console.log(`[Sync] ${repoFullName}: upserted ${reviewsUpserted} reviews (${reviewsFailed} PRs had review fetch errors)`)

    // Update reviews_count for each contributor
    const reviewerRows = db.prepare(
      'SELECT DISTINCT reviewer_username FROM github_reviews WHERE repository_full_name = ?'
    ).all(repoFullName) as Array<{ reviewer_username: string }>
    for (const { reviewer_username } of reviewerRows) {
      updateReviewsCountStmt.run(repoFullName, reviewer_username, repoFullName, reviewer_username)
    }

    // ------------------------------------------------------------------
    // 7. Update per-contributor aggregate counts (commits, PRs, issues)
    // ------------------------------------------------------------------
    const repoContribs = db.prepare(
      'SELECT id, username FROM github_contributors WHERE repository_full_name = ?'
    ).all(repoFullName) as Array<{ id: number, username: string }>

    const updateContribCounts = db.prepare(`
      UPDATE github_contributors
      SET commits_count = (
            SELECT COUNT(*) FROM github_commits
            WHERE repository_full_name = ? AND (author_username = ? OR author_name = ?)
          ),
          pulls_count = (
            SELECT COUNT(*) FROM github_pull_requests
            WHERE repository_full_name = ? AND author_username = ?
          ),
          issues_count = (
            SELECT COUNT(*) FROM github_issues
            WHERE repository_full_name = ? AND author_username = ?
          )
      WHERE id = ?
    `)

    for (const rc of repoContribs) {
      updateContribCounts.run(
        repoFullName, rc.username, rc.username,
        repoFullName, rc.username,
        repoFullName, rc.username,
        rc.id
      )
    }

    // ------------------------------------------------------------------
    // 8. Mark repository as synced / partial
    // ------------------------------------------------------------------
    const finalSyncStatus = isPartial ? 'partial' : 'synced'
    db.prepare(`
      UPDATE repositories
      SET last_synced_at = CURRENT_TIMESTAMP,
          sync_status = ?,
          sync_error = ?
      WHERE full_name = ?
    `).run(
      finalSyncStatus,
      isPartial ? partialReason.trim() : null,
      repoFullName
    )

    // ------------------------------------------------------------------
    // 9. Write enriched sync_history row with full telemetry
    // ------------------------------------------------------------------
    const durationMs = Date.now() - syncStart
    db.prepare(`
      INSERT INTO sync_history (
        repository_full_name, status,
        contributors_count, commits_count, pulls_count, issues_count,
        pages_fetched, records_fetched,
        rate_limit_remaining, rate_limit_reset,
        duration_ms,
        error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      repoFullName,
      finalSyncStatus,
      contributors.length,
      commits.length,
      pullRequests.length,
      issues.length,
      telemetry.pagesFetched,
      telemetry.recordsFetched,
      telemetry.rateLimitRemaining,
      telemetry.rateLimitReset,
      durationMs,
      isPartial ? partialReason.trim() : null
    )

    return {
      success: true,
      repository: repoFullName,
      syncStatus: finalSyncStatus,
      contributorsCount: contributors.length,
      commitsCount: commits.length,
      pullsCount: pullRequests.length,
      issuesCount: issues.length,
      reviewsUpserted,
      telemetry: {
        pagesFetched: telemetry.pagesFetched,
        recordsFetched: telemetry.recordsFetched,
        recordsUpserted: telemetry.recordsUpserted,
        rateLimitRemaining: telemetry.rateLimitRemaining,
        rateLimitReset: telemetry.rateLimitReset,
        durationMs,
        truncatedEndpoints: telemetry.truncatedEndpoints,
      },
      ...(isPartial ? { partialReason: partialReason.trim() } : {}),
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    console.error(`[Sync] Fatal error for ${repoFullName}:`, errorMsg)

    const durationMs = Date.now() - syncStart

    db.prepare(`
      UPDATE repositories
      SET sync_status = 'error', sync_error = ?
      WHERE full_name = ?
    `).run(errorMsg, repoFullName)

    db.prepare(`
      INSERT INTO sync_history (
        repository_full_name, status,
        pages_fetched, records_fetched,
        rate_limit_remaining, rate_limit_reset,
        duration_ms,
        error_message
      ) VALUES (?, 'error', ?, ?, ?, ?, ?, ?)
    `).run(
      repoFullName,
      telemetry.pagesFetched,
      telemetry.recordsFetched,
      telemetry.rateLimitRemaining,
      telemetry.rateLimitReset,
      durationMs,
      errorMsg
    )

    throw err
  }
}

// Sync a single repository
app.post('/api/repositories/:id/sync', async (req, res) => {
  try {
    const rawId = req.params.id
    const numId = Number(rawId)

    let repo: { full_name: string } | undefined
    if (Number.isSafeInteger(numId) && numId > 0) {
      repo = db.prepare('SELECT full_name FROM repositories WHERE id = ? OR github_id = ?').get(numId, numId) as { full_name: string } | undefined
    }
    if (!repo) {
      repo = db.prepare('SELECT full_name FROM repositories WHERE full_name = ?').get(rawId) as { full_name: string } | undefined
    }

    if (!repo) {
      return res.status(404).json({ success: false, message: 'Repository not found' })
    }

    const syncResult = await syncRepository(repo.full_name)
    return res.json({
      success: true,
      message: `Repository ${repo.full_name} synced successfully`,
      syncResult
    })
  } catch (error) {
    const errorStatus = (error as { status?: unknown })?.status
    const statusCode =
      typeof errorStatus === 'number' &&
      Number.isInteger(errorStatus) &&
      errorStatus >= 400 &&
      errorStatus <= 599
        ? errorStatus
        : 500

    return res.status(statusCode).json({
      success: false,
      message: error instanceof Error ? error.message : 'Unable to sync repository'
    })
  }
})

// Sync all repositories
app.post('/api/repositories/sync-all', async (_req, res) => {
  try {
    const repos = db.prepare('SELECT full_name FROM repositories').all() as Array<{ full_name: string }>
    const results: Array<{ repository: string; success: boolean; details?: unknown; error?: string; status?: number }> = []

    for (const r of repos) {
      try {
        const details = await syncRepository(r.full_name)
        results.push({ repository: r.full_name, success: true, details })
      } catch (err: unknown) {
        const errorStatus = (err as { status?: unknown })?.status
        const status =
          typeof errorStatus === 'number' &&
          Number.isInteger(errorStatus) &&
          errorStatus >= 400 &&
          errorStatus <= 599
            ? errorStatus
            : 500

        results.push({
          repository: r.full_name,
          success: false,
          status,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }

    const succeededCount = results.filter(r => r.success).length
    return res.json({
      success: true,
      message: `Synced ${succeededCount} of ${repos.length} repositories`,
      results
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Unable to sync all repositories'
    })
  }
})

// Unified contributors endpoint (Combines GitHub and Manual)
app.get('/api/contributors/all', (req, res) => {
  try {
    const repository = typeof req.query.repository === 'string'
      ? req.query.repository
      : undefined
    const metrics = calculateMetrics(repository)
    return res.json({
      success: true,
      total: metrics.members.length,
      contributors: metrics.members
    })
  } catch (error) {
    console.error('Unified contributors load error:', error)
    return res.status(500).json({ success: false, message: 'Unable to load unified contributors' })
  }
})

// Detailed individual contributor endpoint
app.get('/api/contributors/:username', (req, res) => {
  try {
    const username = req.params.username.trim()
    const metrics = calculateMetrics()
    const member = metrics.members.find(
      m => m.name.toLowerCase() === username.toLowerCase() || m.username.toLowerCase() === username.toLowerCase()
    )

    if (!member) {
      return res.status(404).json({ success: false, message: 'Contributor not found' })
    }

    // Get specific commits
    const commits = db.prepare(`
      SELECT id, repository_full_name AS repository, sha, message, author_name AS authorName, author_username AS authorUsername, author_avatar_url AS authorAvatarUrl, committed_at AS committedAt, url
      FROM github_commits
      WHERE LOWER(author_username) = LOWER(?) OR LOWER(author_name) = LOWER(?)
      ORDER BY committed_at DESC
      LIMIT 50
    `).all(username, username)

    // Get specific PRs
    const pulls = db.prepare(`
      SELECT id, repository_full_name AS repository, github_id AS githubId, number, title, state, is_merged AS isMerged, author_username AS user, author_avatar_url AS avatarUrl, created_at AS createdAt, merged_at AS mergedAt, closed_at AS closedAt, url
      FROM github_pull_requests
      WHERE LOWER(author_username) = LOWER(?)
      ORDER BY created_at DESC
      LIMIT 50
    `).all(username)

    // Get specific issues
    const issues = db.prepare(`
      SELECT id, repository_full_name AS repository, github_id AS githubId, number, title, state, author_username AS user, author_avatar_url AS avatarUrl, comments_count AS comments, created_at AS createdAt, closed_at AS closedAt, url
      FROM github_issues
      WHERE LOWER(author_username) = LOWER(?)
      ORDER BY created_at DESC
      LIMIT 50
    `).all(username)

    // Get specific manual contributions
    const manual = db.prepare(`
      ${contributionSelect}
      WHERE LOWER(member) = LOWER(?)
      ORDER BY date DESC, id DESC
    `).all(username)

    return res.json({
      success: true,
      contributor: member,
      commits,
      pulls,
      issues,
      manualContributions: manual
    })
  } catch (error) {
    console.error('Contributor details error:', error)
    return res.status(500).json({ success: false, message: 'Unable to load contributor details' })
  }
})

// Persisted commits from SQLite
app.get('/api/commits', (req, res) => {
  try {
    const repo = typeof req.query.repository === 'string' ? req.query.repository.trim() : ''
    let query = `
      SELECT id, repository_full_name AS repository, sha, message, author_name AS authorName, author_username AS authorUsername, author_avatar_url AS authorAvatarUrl, committed_at AS committedAt, url
      FROM github_commits
    `
    const params: string[] = []
    if (repo) {
      query += ' WHERE repository_full_name = ?'
      params.push(repo)
    }
    query += ' ORDER BY committed_at DESC LIMIT 100'
    const commits = db.prepare(query).all(...params)
    return res.json({ success: true, total: commits.length, commits })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load commits' })
  }
})

// Persisted pull requests from SQLite
app.get('/api/pulls', (req, res) => {
  try {
    const repo = typeof req.query.repository === 'string' ? req.query.repository.trim() : ''
    let query = `
      SELECT id, repository_full_name AS repository, github_id AS githubId, number, title, state, is_merged AS isMerged, author_username AS user, author_avatar_url AS avatarUrl, created_at AS createdAt, merged_at AS mergedAt, closed_at AS closedAt, url
      FROM github_pull_requests
    `
    const params: string[] = []
    if (repo) {
      query += ' WHERE repository_full_name = ?'
      params.push(repo)
    }
    query += ' ORDER BY created_at DESC LIMIT 100'
    const pulls = db.prepare(query).all(...params)
    return res.json({ success: true, total: pulls.length, pulls })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load pull requests' })
  }
})

// Persisted issues from SQLite
app.get('/api/issues', (req, res) => {
  try {
    const repo = typeof req.query.repository === 'string' ? req.query.repository.trim() : ''
    let query = `
      SELECT id, repository_full_name AS repository, github_id AS githubId, number, title, state, author_username AS user, author_avatar_url AS avatarUrl, comments_count AS comments, created_at AS createdAt, closed_at AS closedAt, url
      FROM github_issues
    `
    const params: string[] = []
    if (repo) {
      query += ' WHERE repository_full_name = ?'
      params.push(repo)
    }
    query += ' ORDER BY created_at DESC LIMIT 100'
    const issues = db.prepare(query).all(...params)
    return res.json({ success: true, total: issues.length, issues })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load issues' })
  }
})

// =====================================
// GITHUB COMMITS & PULL REQUESTS API
// =====================================

// Fetch GitHub repository commits
app.get('/api/github/commits', async (req, res) => {
  try {
    const owner = String(req.query.owner || '').trim()
    const repo = String(req.query.repo || '').trim()

    if (!owner || !repo) {
      return res.status(400).json({
        success: false,
        message: 'Repository owner and name are required'
      })
    }

    const octokitClient = getOctokit()
    const { data: commits } = await octokitClient.rest.repos.listCommits({
      owner,
      repo,
      per_page: 30
    })

    const formatted = commits.map(c => ({
      sha: c.sha.slice(0, 7),
      message: c.commit.message,
      author: c.commit.author?.name || c.author?.login || 'Unknown',
      date: c.commit.author?.date || '',
      url: c.html_url
    }))

    return res.json({
      success: true,
      repository: `${owner}/${repo}`,
      total: formatted.length,
      commits: formatted
    })
  } catch (error: unknown) {
    const status = (typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number') ? error.status : 500
    return res.status(status).json({
      success: false,
      message: status === 404 ? 'Repository commits unavailable' : 'Unable to fetch GitHub commits'
    })
  }
})

// Fetch GitHub pull requests
app.get('/api/github/pulls', async (req, res) => {
  try {
    const owner = String(req.query.owner || '').trim()
    const repo = String(req.query.repo || '').trim()

    if (!owner || !repo) {
      return res.status(400).json({
        success: false,
        message: 'Repository owner and name are required'
      })
    }

    const octokitClient = getOctokit()
    const { data: pulls } = await octokitClient.rest.pulls.list({
      owner,
      repo,
      state: 'all',
      per_page: 25
    })

    const formatted = pulls.map(p => ({
      id: p.id,
      number: p.number,
      title: p.title,
      state: p.state,
      user: p.user?.login || 'Unknown',
      createdAt: p.created_at,
      mergedAt: p.merged_at,
      url: p.html_url,
      draft: p.draft
    }))

    return res.json({
      success: true,
      repository: `${owner}/${repo}`,
      total: formatted.length,
      pulls: formatted
    })
  } catch (error: unknown) {
    const status = (typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number') ? error.status : 500
    return res.status(status).json({
      success: false,
      message: status === 404 ? 'Pull requests unavailable' : 'Unable to fetch pull requests'
    })
  }
})

// Fetch GitHub repository issues
app.get('/api/github/issues', async (req, res) => {
  try {
    const owner = String(req.query.owner || '').trim()
    const repo = String(req.query.repo || '').trim()

    if (!owner || !repo) {
      return res.status(400).json({
        success: false,
        message: 'Repository owner and name are required'
      })
    }

    const octokitClient = getOctokit()
    const { data: issues } = await octokitClient.rest.issues.listForRepo({
      owner,
      repo,
      state: 'all',
      per_page: 30
    })

    const formatted = issues.filter(i => !i.pull_request).map(i => ({
      id: i.id,
      number: i.number,
      title: i.title,
      state: i.state,
      user: i.user?.login || 'Unknown',
      createdAt: i.created_at,
      closedAt: i.closed_at,
      url: i.html_url,
      comments: i.comments
    }))

    return res.json({
      success: true,
      repository: `${owner}/${repo}`,
      total: formatted.length,
      issues: formatted
    })
  } catch (error: unknown) {
    const status = (typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number') ? error.status : 500
    return res.status(status).json({
      success: false,
      message: status === 404 ? 'Repository issues unavailable' : 'Unable to fetch GitHub issues'
    })
  }
})

// =====================================
// PROJECTS API
// =====================================

app.get('/api/projects', (_req, res) => {
  try {
    const projects = db.prepare('SELECT id, name, description, members, progress, created_at AS createdAt FROM projects ORDER BY id DESC').all()
    return res.json({ success: true, projects })
  } catch (error) {
    console.error('Projects loading error:', error)
    return res.status(500).json({ success: false, message: 'Unable to load projects' })
  }
})

app.post('/api/projects', (req, res) => {
  try {
    const { name, description, members, progress } = req.body ?? {}
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Project name is required' })
    }

    const result = db.prepare(`
      INSERT INTO projects (name, description, members, progress)
      VALUES (?, ?, ?, ?)
    `).run(
      name.trim(),
      typeof description === 'string' ? description.trim() : '',
      Number(members) || 1,
      Number(progress) || 0
    )

    const project = db.prepare('SELECT id, name, description, members, progress, created_at AS createdAt FROM projects WHERE id = ?').get(Number(result.lastInsertRowid))
    return res.status(201).json({ success: true, message: 'Project created successfully', project })
  } catch (error) {
    console.error('Project creation error:', error)
    return res.status(500).json({ success: false, message: 'Unable to create project' })
  }
})

app.delete('/api/projects/:id', (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid project ID' })
    }

    const result = db.prepare('DELETE FROM projects WHERE id = ?').run(id)
    if (Number(result.changes) === 0) {
      return res.status(404).json({ success: false, message: 'Project not found' })
    }

    return res.json({ success: true, message: 'Project deleted successfully' })
  } catch (error) {
    console.error('Project delete error:', error)
    return res.status(500).json({ success: false, message: 'Unable to delete project' })
  }
})

// =====================================
// SETTINGS API
// =====================================

app.get('/api/settings', (_req, res) => {
  try {
    const geminiKey = getSetting('gemini_api_key') || process.env.GEMINI_API_KEY || ''
    const githubToken = getSetting('github_token') || process.env.GITHUB_TOKEN || ''

    return res.json({
      success: true,
      hasGeminiKey: Boolean(geminiKey),
      maskedGeminiKey: geminiKey ? `${geminiKey.slice(0, 4)}...${geminiKey.slice(-4)}` : '',
      hasGithubToken: Boolean(githubToken),
      maskedGithubToken: githubToken ? `${githubToken.slice(0, 4)}...${githubToken.slice(-4)}` : ''
    })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load settings' })
  }
})

app.post('/api/settings', (req, res) => {
  try {
    const { geminiApiKey, githubToken } = req.body ?? {}

    if (typeof geminiApiKey === 'string') {
      setSetting('gemini_api_key', geminiApiKey.trim())
    }
    if (typeof githubToken === 'string') {
      setSetting('github_token', githubToken.trim())
    }

    return res.json({
      success: true,
      message: 'Settings updated successfully'
    })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to save settings' })
  }
})

// =====================================
// TEAM CHAT API
// =====================================

app.get('/api/chat/messages', (_req, res) => {
  try {
    const messages = db.prepare('SELECT id, sender, message, role, created_at AS createdAt FROM chat_messages ORDER BY id ASC').all()
    return res.json({ success: true, messages })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load chat messages' })
  }
})

app.post('/api/chat/messages', async (req, res) => {
  try {
    const { sender, message } = req.body ?? {}
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message content is required' })
    }

    const result = db.prepare('INSERT INTO chat_messages (sender, message, role) VALUES (?, ?, ?)').run(
      typeof sender === 'string' && sender.trim() ? sender.trim() : 'Team Member',
      message.trim(),
      'user'
    )

    const userMsg = db.prepare('SELECT id, sender, message, role, created_at AS createdAt FROM chat_messages WHERE id = ?').get(Number(result.lastInsertRowid))

    // Optional AI Assistant response if question asks AI
    let aiReply = null
    const lower = message.toLowerCase()
    if (lower.includes('ai') || lower.includes('analyzer') || lower.includes('summary') || lower.includes('status') || lower.includes('help')) {
      const metrics = calculateMetrics()
      const geminiKey = getSetting('gemini_api_key') || process.env.GEMINI_API_KEY
      let replyText = ''

      if (geminiKey) {
        try {
          const prompt = `You are the TeamPulse AI Assistant for an academic group project. Respond briefly in 2-3 sentences to this student query: "${message}". Project stats: ${metrics.totalContributions} contributions by ${metrics.contributorsCount} members across ${metrics.repositoriesCount} repositories.`
          replyText = await callGeminiApi(geminiKey, prompt)
        } catch {
          replyText = `Status: There are currently ${metrics.totalContributions} recorded contributions by ${metrics.contributorsCount} members across ${metrics.repositoriesCount} repositories. Workload balance and collaboration are not assessed because a validated model is not available.`
        }
      } else {
        replyText = `TeamPulse Assistant (Algorithmic): There are ${metrics.totalContributions} recorded contributions across ${metrics.repositoriesCount} repositories by ${metrics.contributorsCount} members. Workload balance and collaboration are not assessed. Add a Gemini API key in Settings to activate natural language conversation.`
      }

      const aiResult = db.prepare('INSERT INTO chat_messages (sender, message, role) VALUES (?, ?, ?)').run('AI Assistant', replyText, 'assistant')
      aiReply = db.prepare('SELECT id, sender, message, role, created_at AS createdAt FROM chat_messages WHERE id = ?').get(Number(aiResult.lastInsertRowid))
    }

    return res.status(201).json({
      success: true,
      message: userMsg,
      aiReply
    })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to send message' })
  }
})

// =====================================
// AI & METRICS ANALYSIS ENGINE
// =====================================

async function callGeminiApi(apiKey: string, prompt: string): Promise<string> {
  const models = ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-2.0-flash']
  let lastError: Error | null = null

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2000
          }
        })
      })

      if (response.ok) {
        const result = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
        }
        const candidate = result.candidates?.[0]?.content?.parts?.[0]?.text
        if (candidate) return candidate
      } else {
        const errText = await response.text()
        lastError = new Error(`${model} failed (${response.status}): ${errText}`)
      }
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err))
    }
  }

  throw lastError || new Error('Gemini API call failed')
}

function calculateMetrics(repoFilter?: string) {
  // 1. Fetch manual contributions
  let manualQuery = 'SELECT * FROM contributions'
  const manualParams: string[] = []
  if (repoFilter && repoFilter.trim()) {
    manualQuery += ' WHERE repository = ? OR repository LIKE ?'
    manualParams.push(repoFilter.trim(), `%${repoFilter.trim()}%`)
  }
  manualQuery += ' ORDER BY date DESC, id DESC'
  const manualContribs = db.prepare(manualQuery).all(...manualParams) as Array<{
    id: number
    member: string
    type: string
    description: string
    date: string
    repository: string | null
    hours?: number
    source?: string
  }>

  // 2. Fetch GitHub commits
  let commitQuery = 'SELECT c.* FROM github_commits c INNER JOIN repositories r ON r.full_name = c.repository_full_name'
  const commitParams: string[] = []
  if (repoFilter && repoFilter.trim()) {
    commitQuery += ' WHERE c.repository_full_name = ?'
    commitParams.push(repoFilter.trim())
  }
  commitQuery += ' ORDER BY c.committed_at DESC'
  const commits = db.prepare(commitQuery).all(...commitParams) as Array<{
    id: number
    repository_full_name: string
    sha: string
    message: string
    author_name: string
    author_username: string | null
    author_avatar_url: string | null
    committed_at: string
    url: string | null
  }>

  // 3. Fetch GitHub pull requests
  let prQuery = 'SELECT p.* FROM github_pull_requests p INNER JOIN repositories r ON r.full_name = p.repository_full_name'
  const prParams: string[] = []
  if (repoFilter && repoFilter.trim()) {
    prQuery += ' WHERE p.repository_full_name = ?'
    prParams.push(repoFilter.trim())
  }
  prQuery += ' ORDER BY p.created_at DESC'
  const pulls = db.prepare(prQuery).all(...prParams) as Array<{
    id: number
    repository_full_name: string
    github_id: number
    number: number
    title: string
    state: string
    is_merged: number
    author_username: string
    author_avatar_url: string | null
    created_at: string
    merged_at: string | null
    url: string | null
  }>

  // 4. Fetch GitHub issues
  let issueQuery = 'SELECT i.* FROM github_issues i INNER JOIN repositories r ON r.full_name = i.repository_full_name'
  const issueParams: string[] = []
  if (repoFilter && repoFilter.trim()) {
    issueQuery += ' WHERE i.repository_full_name = ?'
    issueParams.push(repoFilter.trim())
  }
  issueQuery += ' ORDER BY i.created_at DESC'
  const issues = db.prepare(issueQuery).all(...issueParams) as Array<{
    id: number
    repository_full_name: string
    github_id: number
    number: number
    title: string
    state: string
    author_username: string
    author_avatar_url: string | null
    comments_count: number
    created_at: string
    url: string | null
  }>

  // 5. Fetch verified GitHub review events and their PR authors
  let reviewQuery = [
    'SELECT rv.repository_full_name, rv.pull_number, rv.reviewer_username,',
    'rv.state, rv.submitted_at, p.author_username',
    'FROM github_reviews rv',
    'INNER JOIN repositories r ON r.full_name = rv.repository_full_name',
    'INNER JOIN github_pull_requests p',
    'ON p.repository_full_name = rv.repository_full_name',
    'AND p.number = rv.pull_number'
  ].join(' ')

  const reviewParams: string[] = []
  if (repoFilter && repoFilter.trim()) {
    reviewQuery += ' WHERE rv.repository_full_name = ?'
    reviewParams.push(repoFilter.trim())
  }
  reviewQuery += ' ORDER BY rv.submitted_at DESC'

  const reviews = db.prepare(reviewQuery).all(...reviewParams) as Array<{
    repository_full_name: string
    pull_number: number
    reviewer_username: string
    state: string
    submitted_at: string
    author_username: string
  }>

  // 6. Fetch GitHub contributors
  let ghContribQuery = 'SELECT g.* FROM github_contributors g INNER JOIN repositories r ON r.full_name = g.repository_full_name'
  const ghContribParams: string[] = []
  if (repoFilter && repoFilter.trim()) {
    ghContribQuery += ' WHERE g.repository_full_name = ?'
    ghContribParams.push(repoFilter.trim())
  }
  const ghContributors = db.prepare(ghContribQuery).all(...ghContribParams) as Array<{
    id: number
    repository_full_name: string
    username: string
    avatar_url: string | null
    profile_url: string | null
    contributions_count: number
    commits_count: number
    pulls_count: number
    issues_count: number
  }>

  // Repositories
  const reposQuery = repoFilter && repoFilter.trim()
    ? db.prepare('SELECT id, name, full_name, stars, forks, open_issues FROM repositories WHERE full_name = ?').all(repoFilter.trim())
    : db.prepare('SELECT id, name, full_name, stars, forks, open_issues FROM repositories').all()
  const repos = reposQuery as Array<{
    id: number
    name: string
    full_name: string
    stars: number
    forks: number
    open_issues: number
  }>

  const typeCounts: Record<string, number> = {
    Code: 0,
    'Bug Fix': 0,
    Documentation: 0,
    Testing: 0,
    'Code Review': 0,
    'Pull Request': 0,
    'Issue Report': 0,
    Research: 0
  }

  interface MemberAgg {
    name: string
    username: string
    avatarUrl: string | null
    profileUrl: string | null
    total: number
    types: Record<string, number>
    commitsCount: number
    pullsCount: number
    issuesCount: number
    manualCount: number
    manualHours: number
    lastDate: string
    descriptions: string[]
    repositories: Set<string>
    source: 'github' | 'manual' | 'both'
  }

  const memberMap = new Map<string, MemberAgg>()

  const getOrCreateMember = (keyName: string, defaults?: Partial<MemberAgg>): MemberAgg => {
    const key = keyName.trim().toLowerCase()
    if (!memberMap.has(key)) {
      memberMap.set(key, {
        name: keyName.trim(),
        username: keyName.trim(),
        avatarUrl: null,
        profileUrl: null,
        total: 0,
        types: { Code: 0, 'Bug Fix': 0, Documentation: 0, Testing: 0, 'Code Review': 0, 'Pull Request': 0, 'Issue Report': 0, Research: 0 },
        commitsCount: 0,
        pullsCount: 0,
        issuesCount: 0,
        manualCount: 0,
        manualHours: 0,
        lastDate: '',
        descriptions: [],
        repositories: new Set(),
        source: 'manual',
        ...defaults
      })
    }
    const existing = memberMap.get(key)!
    if (defaults) {
      if (defaults.avatarUrl && !existing.avatarUrl) existing.avatarUrl = defaults.avatarUrl
      if (defaults.profileUrl && !existing.profileUrl) existing.profileUrl = defaults.profileUrl
    }
    return existing
  }

  // A. Seed GitHub Contributors
  for (const gc of ghContributors) {
    const m = getOrCreateMember(gc.username, {
      avatarUrl: gc.avatar_url,
      profileUrl: gc.profile_url,
      source: 'github'
    })
    m.repositories.add(gc.repository_full_name)
    m.commitsCount += gc.commits_count
    m.pullsCount += gc.pulls_count
    m.issuesCount += gc.issues_count
  }

  // B. Aggregate Commits
  for (const cm of commits) {
    const authorKey = cm.author_username || cm.author_name || 'Unknown'
    const m = getOrCreateMember(authorKey, {
      avatarUrl: cm.author_avatar_url,
      source: 'github'
    })
    m.total++
    m.repositories.add(cm.repository_full_name)
    if (!m.lastDate || cm.committed_at > m.lastDate) m.lastDate = cm.committed_at
    if (cm.message) m.descriptions.push(cm.message)

    const lowerMsg = (cm.message || '').toLowerCase()
    if (lowerMsg.includes('fix') || lowerMsg.includes('bug') || lowerMsg.includes('patch') || lowerMsg.includes('resolve')) {
      typeCounts['Bug Fix']++
      m.types['Bug Fix']++
    } else if (lowerMsg.includes('test') || lowerMsg.includes('spec')) {
      typeCounts.Testing++
      m.types.Testing++
    } else if (lowerMsg.includes('doc') || lowerMsg.includes('readme') || lowerMsg.includes('guide')) {
      typeCounts.Documentation++
      m.types.Documentation++
    } else {
      typeCounts.Code++
      m.types.Code++
    }
  }

  // C. Aggregate Pull Requests
  for (const pr of pulls) {
    const authorKey = pr.author_username || 'Unknown'
    const m = getOrCreateMember(authorKey, {
      avatarUrl: pr.author_avatar_url,
      source: 'github'
    })
    m.total++
    m.repositories.add(pr.repository_full_name)
    if (!m.lastDate || pr.created_at > m.lastDate) m.lastDate = pr.created_at
    if (pr.title) m.descriptions.push(`PR #${pr.number}: ${pr.title}`)

    typeCounts['Pull Request']++
    m.types['Pull Request']++
  }

  // D. Aggregate Issues
  for (const is of issues) {
    const authorKey = is.author_username || 'Unknown'
    const m = getOrCreateMember(authorKey, {
      avatarUrl: is.author_avatar_url,
      source: 'github'
    })
    m.total++
    m.repositories.add(is.repository_full_name)
    if (!m.lastDate || is.created_at > m.lastDate) m.lastDate = is.created_at
    if (is.title) m.descriptions.push(`Issue #${is.number}: ${is.title}`)

    typeCounts['Issue Report']++
    m.types['Issue Report']++
  }

  // E. Aggregate verified peer reviews (exclude self-reviews)
  for (const review of reviews) {
    const reviewer = review.reviewer_username.trim()
    const author = review.author_username.trim()

    if (!reviewer || !author || reviewer.toLowerCase() === author.toLowerCase()) {
      continue
    }

    const m = getOrCreateMember(reviewer, { source: 'github' })
    m.total++
    m.repositories.add(review.repository_full_name)
    if (!m.lastDate || review.submitted_at > m.lastDate) {
      m.lastDate = review.submitted_at
    }

    typeCounts['Code Review']++
    m.types['Code Review']++
  }

  // F. Aggregate Manual Contributions
  for (const mc of manualContribs) {
    const key = mc.member.trim()
    const isExisting = memberMap.has(key.toLowerCase())
    const m = getOrCreateMember(key)
    if (isExisting && m.source === 'github') {
      m.source = 'both'
    }
    m.total++
    m.manualCount++
    m.manualHours += Number(mc.hours) || 0
    if (typeCounts[mc.type] !== undefined) typeCounts[mc.type]++
    if (m.types[mc.type] !== undefined) m.types[mc.type]++
    m.descriptions.push(mc.description)
    if (mc.repository) m.repositories.add(mc.repository)
    if (!m.lastDate || mc.date > m.lastDate) m.lastDate = mc.date
  }

  // If commits were not synced or empty but ghContributors has contributions_count, reconcile
  for (const m of memberMap.values()) {
    if (m.total === 0 && (m.commitsCount > 0 || m.pullsCount > 0 || m.issuesCount > 0)) {
      m.total = m.commitsCount + m.pullsCount + m.issuesCount
      m.types.Code = m.commitsCount
      m.types['Pull Request'] = m.pullsCount
      m.types['Issue Report'] = m.issuesCount
      typeCounts.Code += m.commitsCount
      typeCounts['Pull Request'] += m.pullsCount
      typeCounts['Issue Report'] += m.issuesCount
    }
  }

  const totalContributions = Array.from(memberMap.values()).reduce((sum, m) => sum + m.total, 0)

  // Build members list with score, role, strengths, improvements
  const members = Array.from(memberMap.values()).map(m => {
    // No validated individual performance scoring model is available.
    const normalizedScore: number | null = null
    const distinctTypes = Object.values(m.types).filter(v => v > 0).length

    // Role assignment
    let role = 'Software Contributor'
    if (m.types['Code Review'] >= 5) {
      role = 'Lead Code Reviewer'
    } else if (m.types.Testing >= 3) {
      role = 'QA & Test Engineer'
    } else if (m.types.Documentation >= 3) {
      role = 'Technical Documentation Specialist'
    } else if (m.types['Bug Fix'] >= 3) {
      role = 'Systems Debugger & Stability'
    } else if (m.types.Research >= 3) {
      role = 'Research & Systems Analyst'
    } else if (m.commitsCount >= 10 || m.types.Code >= 5) {
      role = 'Core Systems Developer'
    } else if (m.source === 'both') {
      role = 'Full-Stack Contributor'
    }

    // Strengths
    const strengths: string[] = []
    if (m.commitsCount > 0) strengths.push(`Pushed ${m.commitsCount} verified code commits to repository`)
    if (m.pullsCount > 0) strengths.push(`Authored ${m.pullsCount} pull requests for feature integration`)
    if (m.manualHours > 0) strengths.push(`Dedicated ${m.manualHours} hours to non-code project tasks`)
    if (distinctTypes >= 3) strengths.push(`Demonstrated role diversity across ${distinctTypes} technical domains`)
    if (strengths.length === 0) strengths.push('Consistent project participation and activity')

    // Improvements
    const improvements: string[] = []
    if (m.types.Testing === 0) improvements.push('Add automated unit test suites to verify feature reliability')
    if (m.types.Documentation === 0) improvements.push('Author architectural documentation and user guides')
    if (m.types['Code Review'] === 0 && m.commitsCount > 0) improvements.push('Participate in peer code reviews on pull requests')
    if (m.manualCount === 0) improvements.push('Log manual non-code project contributions (research, design, testing)')
    if (improvements.length === 0) improvements.push('Continue maintaining high delivery tempo')

    return {
      name: m.name,
      username: m.username,
      avatarUrl: m.avatarUrl,
      profileUrl: m.profileUrl,
      source: m.source,
      totalContributions: m.total,
      commitsCount: m.commitsCount,
      pullsCount: m.pullsCount,
      issuesCount: m.issuesCount,
      manualCount: m.manualCount,
      manualHours: m.manualHours,
      percentage: totalContributions > 0 ? Math.round((m.total / totalContributions) * 100) : 0,
      score: normalizedScore,
      role,
      types: m.types,
      repositories: Array.from(m.repositories),
      repositoriesCount: m.repositories.size,
      recentDescription: m.descriptions[0] || 'Work completed',
      ...(m.lastDate ? { lastActive: m.lastDate } : {}),
      strengths,
      improvements
    }
  }).sort((a, b) => b.totalContributions - a.totalContributions)

  // Workload balance is not assessed without a validated,
  // repository-aware model that accounts for actual task ownership.
  const balanceScore: number | null = null

  // Collaboration score is withheld until a validated scoring model exists.
  const collaborationScore: number | null = null

  // Recommendations
  const recommendations: string[] = []
  if (typeCounts.Testing === 0) {
    recommendations.push('Implement automated test suites and validation scripts to verify code stability.')
  }
  if (typeCounts.Documentation === 0) {
    recommendations.push('Create architectural documentation and README guides for the project demonstration.')
  }
  if (typeCounts['Code Review'] === 0) {
    recommendations.push('Initiate peer code reviews on pull requests to enhance collaborative feedback.')
  }
  if (balanceScore !== null && balanceScore < 60 && members.length > 1) {
    recommendations.push(`Workload is heavily concentrated on ${members[0]?.name}. Redistribute pending tasks among team members.`)
  }
  if (recommendations.length < 3) {
    recommendations.push('Maintain regular commit frequency and document sprint milestones for the final evaluation.')
  }

  // Recent activity stream
  const commitActivities = commits.slice(0, 6).map(c => ({
    id: `c-${c.sha.slice(0, 7)}`,
    name: c.author_username || c.author_name || 'Developer',
    action: 'committed code:',
    detail: c.message,
    time: c.committed_at,
    type: 'Code',
    repository: c.repository_full_name,
    source: 'github',
    url: c.url
  }))

  const prActivities = pulls.slice(0, 4).map(p => ({
    id: `pr-${p.id}`,
    name: p.author_username,
    action: p.is_merged ? 'merged pull request:' : 'opened pull request:',
    detail: `#${p.number} ${p.title}`,
    time: p.created_at,
    type: 'Pull Request',
    repository: p.repository_full_name,
    source: 'github',
    url: p.url
  }))

  const reviewActivities = reviews
    .filter(r => r.reviewer_username.trim().toLowerCase() !== r.author_username.trim().toLowerCase())
    .slice(0, 4)
    .map(r => ({
      id: `review-${r.repository_full_name}-${r.pull_number}-${r.reviewer_username}-${r.submitted_at}`,
      name: r.reviewer_username,
      action: 'reviewed pull request:',
      detail: `#${r.pull_number} by ${r.author_username}`,
      time: r.submitted_at,
      type: 'Code Review',
      repository: r.repository_full_name,
      source: 'github'
    }))

  const manualActivities = manualContribs.slice(0, 4).map(m => ({
    id: `m-${m.id}`,
    name: m.member,
    action: `completed ${m.type.toLowerCase()}:`,
    detail: m.description,
    time: m.date,
    type: m.type,
    repository: m.repository,
    source: 'manual'
  }))

  const recentActivity = [...commitActivities, ...prActivities, ...reviewActivities, ...manualActivities]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 10)

  return {
    totalContributions,
    contributorsCount: members.length,
    repositoriesCount: repos.length,
    typeBreakdown: typeCounts,
    members,
    balanceScore,
    collaborationScore,
    recommendations,
    recentActivity
  }
}

app.get('/api/analysis/metrics', (req, res) => {
  try {
    const repoFilter = typeof req.query.repository === 'string' ? req.query.repository : undefined
    const metrics = calculateMetrics(repoFilter)
    return res.json({ success: true, metrics })
  } catch (error) {
    console.error('Metrics calculation error:', error)
    return res.status(500).json({ success: false, message: 'Unable to calculate metrics' })
  }
})

app.get('/api/ai/insights', (_req, res) => {
  try {
    const insights = db.prepare('SELECT id, repository, summary, score, metrics_json, recommendations_json, evaluations_json, provider, created_at AS createdAt FROM ai_insights ORDER BY id DESC LIMIT 10').all()
    return res.json({ success: true, insights })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load insights' })
  }
})

app.post('/api/ai/analyze', async (req, res) => {
  try {
    const { repository, geminiKey: bodyKey } = req.body ?? {}
    const metrics = calculateMetrics(repository)

    const apiKey = (typeof bodyKey === 'string' && bodyKey.trim())
      ? bodyKey.trim()
      : (getSetting('gemini_api_key') || process.env.GEMINI_API_KEY || '')

    if (apiKey) {
      try {
        const prompt = `
You are an expert academic project evaluator and software engineering contribution analyzer.
Analyze the following student group project contribution dataset:

Repositories (${metrics.repositoriesCount}): ${repository || 'All repositories'}
Total logged contributions: ${metrics.totalContributions}
Unique contributors (${metrics.contributorsCount}): ${metrics.members.map(m => `${m.name} (${m.role}, ${m.totalContributions} contributions - ${m.percentage}%, types: ${JSON.stringify(m.types)})`).join('; ')}
Contribution Types: ${JSON.stringify(metrics.typeBreakdown)}
Workload Balance Assessment: ${metrics.balanceScore == null ? 'Not assessed — no validated model' : metrics.balanceScore + '%'}
Collaboration Assessment: ${metrics.collaborationScore == null ? 'Not assessed — insufficient verified collaboration evidence' : metrics.collaborationScore + '/100'}

Generate an objective, highly professional analysis in JSON format with exactly this schema:
{
  "summary": "3-4 concise sentences summarizing project velocity, division of labor, and technical momentum.",
  "strengths": ["Key strength 1", "Key strength 2"],
  "risks": ["Potential risk 1", "Potential risk 2"],
  "memberEvaluations": [
    {
      "name": "Member Name",
      "summary": "Specific impact of this member based on their types of work",
      "rating": "Not assessed — no validated scoring model",
      "focusArea": "Specific technical area this member should tackle next"
    }
  ],
  "recommendations": [
    "Academic recommendation 1 for grading presentation",
    "Technical recommendation 2 for code quality",
    "Collaboration recommendation 3 for team workflow"
  ]
}
Return only valid JSON.
`
        const rawResponse = await callGeminiApi(apiKey, prompt)
        const cleaned = rawResponse.replace(/```json/g, '').replace(/```/g, '').trim()
        const parsed = JSON.parse(cleaned)

        db.prepare(`
          INSERT INTO ai_insights (repository, summary, score, metrics_json, recommendations_json, evaluations_json, provider)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          repository || 'Workspace',
          parsed.summary || 'AI Contribution Analysis Completed',
          metrics.collaborationScore,
          JSON.stringify(metrics),
          JSON.stringify(parsed.recommendations || []),
          JSON.stringify(parsed.memberEvaluations || []),
          'gemini'
        )

        return res.json({
          success: true,
          aiConfigured: true,
          provider: 'gemini',
          metrics,
          summary: parsed.summary,
          strengths: parsed.strengths || [],
          risks: parsed.risks || [],
          memberEvaluations: parsed.memberEvaluations || [],
          recommendations: parsed.recommendations || metrics.recommendations
        })
      } catch (geminiError: unknown) {
        console.error('Gemini invocation error:', geminiError)
      }
    }

    // Factual Algorithmic Analysis (no fake LLM generated output)
    const algorithmicSummary = metrics.contributorsCount > 0
      ? `Project activity reflects ${metrics.totalContributions} recorded contributions across ${metrics.repositoriesCount} repositories. The largest recorded contribution share belongs to ${metrics.members[0]?.name || 'the team'} at ${metrics.members[0]?.percentage || 0}%. Workload parity and collaboration scores are not assessed because the available data does not establish comparable workloads or verified cross-member collaboration.`
      : 'No contributions recorded yet. Add repository links or contribution logs to generate activity metrics.'

    const algorithmicEvaluations = metrics.members.map(m => ({
      name: m.name,
      summary: `Contributed ${m.totalContributions} entries primarily focusing on ${m.role} tasks (${m.percentage}% of project volume).`,
      rating: 'Not assessed — no validated scoring model',
      focusArea: m.types.Testing === 0 ? 'Testing & Quality Assurance' : m.types.Documentation === 0 ? 'Documentation & Architecture' : 'Feature Integration'
    }))

    db.prepare(`
      INSERT INTO ai_insights (repository, summary, score, metrics_json, recommendations_json, evaluations_json, provider)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      repository || 'Workspace',
      algorithmicSummary,
      metrics.collaborationScore,
      JSON.stringify(metrics),
      JSON.stringify(metrics.recommendations),
      JSON.stringify(algorithmicEvaluations),
      'algorithmic'
    )

    return res.json({
      success: true,
      aiConfigured: false,
      provider: 'algorithmic',
      metrics,
      summary: algorithmicSummary,
      strengths: [
        `${metrics.totalContributions} verified contribution entries tracked across the project`,
        metrics.balanceScore === null ? 'Insufficient data to assess contribution distribution' : metrics.balanceScore >= 70 ? 'Recorded contributions are relatively evenly distributed' : 'Recorded contributions are concentrated among fewer members'
      ],
      risks: [
        metrics.typeBreakdown.Testing === 0 ? 'Zero automated or unit testing records currently logged' : 'Monitor pull request review turnaround times',
        metrics.balanceScore === null ? 'Insufficient data to assess contribution distribution risk' : metrics.balanceScore < 60 ? `Contribution concentration detected around ${metrics.members[0]?.name}` : 'Continue monitoring contribution distribution'
      ],
      memberEvaluations: algorithmicEvaluations,
      recommendations: metrics.recommendations,
      message: 'AI API key not configured. Displaying factual algorithmic metrics. Add GEMINI_API_KEY in Settings to enable neural LLM narrative insights.'
    })
  } catch (error) {
    console.error('AI Analysis error:', error)
    return res.status(500).json({ success: false, message: 'Unable to complete contribution analysis' })
  }
})

// Start server
app.listen(PORT, async () => {
  // Recover syncs left unfinished by a previous API process.
  const recoveredSyncs = db.prepare(`
    UPDATE repositories
    SET sync_status = 'error',
        sync_error = 'Previous sync was interrupted by an API shutdown. Run sync again.'
    WHERE sync_status = 'syncing'
  `).run()

  if (recoveredSyncs.changes > 0) {
    console.warn(`[Sync] Recovered ${recoveredSyncs.changes} interrupted sync(s).`)
  }

  console.log(`TeamPulse API running at http://localhost:${PORT}`)
  console.log('SQLite database connected successfully')

  // Auto-sync repositories on startup if needed
  try {
    const repos = db.prepare('SELECT full_name, last_synced_at FROM repositories').all() as Array<{ full_name: string; last_synced_at: string | null }>
    for (const r of repos) {
      if (!r.last_synced_at) {
        console.log(`Initial sync starting for ${r.full_name}...`)
        syncRepository(r.full_name).catch(err => {
          console.warn(`Initial sync failed for ${r.full_name}:`, err instanceof Error ? err.message : String(err))
        })
      }
    }
  } catch (startupErr) {
    console.error('Startup auto-sync check error:', startupErr)
  }
})
