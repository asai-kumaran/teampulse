# TeamPulse – Project Audit Report
**AI Group Project Contribution Analyzer**
*Date: November 2026 | Version: 2.0-Audit | Environment: Windows / Node.js v26.13.0 / SQLite / React 19 / Express 5*

---

## 1. Executive Summary

TeamPulse is an academic software development analytics platform engineered to evaluate student contributions in group software engineering projects. Its core value proposition lies in **combining automatic GitHub repository data analysis with manual non-code contribution tracking (research, documentation, testing, meetings, architecture)** to prevent grading student contributions solely based on commit counts or lines of code.

This audit represents a comprehensive inspection of the entire codebase, database, API routes, algorithms, frontend modules, security controls, and deployment configuration. **No application code was altered during this audit phase.**

### Overall Health Assessment
- **Architecture Quality:** High. Clean separation between `apps/web` (Vite + React 19 + Tailwind CSS) and `services/api` (Express 5 + Node native `DatabaseSync` SQLite).
- **Core Functionality:** Operational. Real GitHub repository fetching and synchronization via Octokit works, and manual contributions are persisted in SQLite.
- **Critical Flaws Identified:**
  1. **Orphaned Historical Records:** When repositories are deleted via `DELETE /api/repositories/:id`, associated commits, PRs, issues, and contributors are not cascade-deleted or reconciled, remaining in the database and polluting global metrics.
  2. **Incomplete GitHub Pagination:** Commits, PRs, and issues are capped at fixed single-page limits (100 commits, 50 PRs, 50 issues) rather than paginating through all available repository history.
  3. **Bot / Human Contributor Conflation:** Automated bots (e.g. `dependabot[bot]`, `github-actions[bot]`) are treated as human contributors and assigned scores/roles alongside students.
  4. **Missing Peer Reviews & Discussions:** PR reviews, PR review comments, and issue comments are not fetched from GitHub, omitting vital collaboration evidence.
  5. **Repository-Filtering Disconnect:** Several API endpoints (`/api/contributors/all`, `/api/contributors/:username`) and frontend modules (`AnalyticsModule`, `ReportsModule`) do not filter data by individual repository.
  6. **Manual Contribution Workflow Incomplete:** Lacks formal approval/rejection workflows, instructor review status (`pending`, `approved`, `rejected`), evidence attachments, and audit trails.
  7. **Missing CSV Report Export:** Reports module exports Markdown and JSON, but lacks CSV export required for faculty grading spreadsheets.
  8. **Security & Access Control:** Endpoints lack authentication, authorization, rate limiting, and encryption for stored tokens.

---

## 2. Directory & Component Inventory

```
C:\TeamPulse\TeamPulse\
├── .gitignore
├── package.json                         # Root workspace package with npm scripts
├── apps\
│   ├── mobile\                          # Reserved workspace directory (empty)
│   └── web\                             # React 19 + Vite frontend
│       ├── index.html                   # HTML entry point with Aurora theme metadata
│       ├── package.json                 # Web dependencies: react 19, recharts, lucide-react
│       ├── tsconfig.json                # TypeScript composite configuration
│       ├── vite.config.ts               # Vite configuration (port 5173)
│       └── src\
│           ├── App.tsx                  # Main layout, router state, Overview & Repository views
│           ├── index.css                # Aurora Glass + Bento Grid design system variables
│           ├── types.ts                 # Shared TypeScript interfaces & types
│           └── components\
│               ├── AIInsightsModule.tsx           # Module 8: AI & Algorithmic Narrative
│               ├── AnalyticsModule.tsx            # Module 5: Quantitative Contribution Velocity
│               ├── CollaborationModule.tsx        # Module 6: Cross-Repo Synergy Matrix
│               ├── ContributorsModule.tsx         # Module 3: Dual GitHub & Manual Tracker
│               ├── IndividualAnalyticsModule.tsx  # Module 4: Contributor Deep Dive
│               ├── PullRequestsModule.tsx         # Module 7: PR & Issue Tracking
│               ├── ReportsModule.tsx              # Module 9: Academic Dossier & Exports
│               ├── SettingsModule.tsx             # Module 10: API Keys & Preferences
│               └── TeamChatModule.tsx             # Team Chat: Workspace AI Coordinator
├── packages\
│   └── shared\                          # Reserved workspace directory (empty)
├── services\
│   └── api\                             # Express 5 backend service
│       ├── .env                         # Environment variables (PORT=4000, WEB_ORIGIN)
│       ├── package.json                 # Backend dependencies: express 5, octokit, dotenv
│       ├── tsconfig.json                # TypeScript ES2022 configuration
│       ├── data\
│       │   └── teampulse.db             # Primary SQLite Database (Node DatabaseSync)
│       └── src\
│           └── server.ts                # Monolithic API server, database schema, sync engine
├── tests\
│   └── audit-verification.test.js       # Node test runner suite for DB schema & metrics
└── docs\                                # Project architecture & audit documentation
```

---

## 3. Database Schema & Data Integrity Audit

### 3.1 Database Engine
- **Engine:** Node.js native `DatabaseSync` from `node:sqlite` (SQLite 3.45+).
- **Location:** `services/api/data/teampulse.db`.
- **Mode:** Synchronous embedded database file with WAL/journaling.

### 3.2 Tables Audit & Row Counts (Verified November 10, 2026)

| Table Name | Row Count | Primary Key | Purpose | Integrity Assessment |
| :--- | :--- | :--- | :--- | :--- |
| `repositories` | 2 | `id` (AUTOINCREMENT) | Connected GitHub repositories | Active. Contains `morluto/rea` and `morluto/awesome-reverse-engineering`. |
| `contributions` | 0 | `id` (AUTOINCREMENT) | Manual non-code work logs | Clean. Has `hours` and `source` columns; missing `approval_status`, `evidence_url`. |
| `projects` | 3 | `id` (AUTOINCREMENT) | Workspace project groupings | Active. Seeded projects present. |
| `settings` | 0 | `key` (TEXT PK) | Configuration key-value store | Clean. Tokens stored in plain text. |
| `ai_insights` | 31 | `id` (AUTOINCREMENT) | Cached AI & algorithmic analyses | Active. Stores JSON metrics, recommendations, and evaluations. |
| `chat_messages` | 4 | `id` (AUTOINCREMENT) | Team coordination chat history | Active. Initial system and user messages present. |
| `github_contributors` | 718 | `id` (AUTOINCREMENT) | Cached repository contributors | **Risk:** Contains 6 bot accounts (`dependabot[bot]`, `github-actions[bot]`, etc.) and orphaned records from deleted repositories. |
| `github_commits` | 411 | `id` (AUTOINCREMENT) | Cached repository commits | **Risk:** Contains 206 commits belonging to repositories no longer in `repositories` table. |
| `github_pull_requests` | 225 | `id` (AUTOINCREMENT) | Cached repository pull requests | **Risk:** Contains 125 PRs from deleted repositories. |
| `github_issues` | 53 | `id` (AUTOINCREMENT) | Cached repository issues | Active. Contains open and closed issues. |
| `sync_history` | 26 | `id` (AUTOINCREMENT) | Sync execution audit log | Active. Logs repository, status, entity counts, timestamps, errors. |

### 3.3 Foreign Key & Cascade Constraints
- **Critical Finding:** SQLite foreign keys are **not explicitly enabled** (`PRAGMA foreign_keys = ON` is absent).
- **Consequence:** Deleting a row from `repositories` via `DELETE FROM repositories WHERE github_id = ?` leaves all corresponding records in `github_commits`, `github_pull_requests`, `github_issues`, and `github_contributors` intact as orphans.
- **Evidence from Database Audit Script:**
  - Orphaned commits detected for: `shankaraathi05/AI-Deepfake-Detection`, `asai-kumaran/asai-portfolio`, `streamlit/streamlit`.
  - Orphaned PRs detected for: `streamlit/streamlit`.
  - Orphaned contributors detected for: `shankaraathi05/AI-Deepfake-Detection`, `asai-kumaran/asai-portfolio`, `streamlit/streamlit`.

---

## 4. Backend API Endpoints Audit

| Endpoint | Method | Input Parameters | Output Format | Status | Identified Vulnerability / Gap |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/health` | GET | None | `{ success, message }` | Working | None. |
| `/api/github/repository` | GET | `?url=<github_url>` | `{ success, repository }` | Working | Live Octokit fetch. Rate limits apply if no token. |
| `/api/github/contributors` | GET | `?owner=&repo=` | `{ success, totalContributors, contributors }` | Working | Live Octokit fetch. per_page: 100. |
| `/api/github/commits` | GET | `?owner=&repo=` | `{ success, total, commits }` | Working | Live Octokit fetch. Capped at 30 commits. |
| `/api/github/pulls` | GET | `?owner=&repo=` | `{ success, total, pulls }` | Working | Live Octokit fetch. Capped at 25 PRs. |
| `/api/github/issues` | GET | `?owner=&repo=` | `{ success, total, issues }` | Working | Live Octokit fetch. Capped at 30 issues. |
| `/api/repositories` | GET | None | `{ success, repositories }` | Working | Returns saved repositories ordered by `created_at DESC`. |
| `/api/repositories` | POST | Body: `{ id, name, fullName, owner, url, ... }` | `{ success, message, repository }` | Working | Inserts repo and triggers background sync. |
| `/api/repositories/:githubId` | DELETE | Param: `githubId` | `{ success, message }` | **Broken** | Only deletes row from `repositories`; leaves orphans in 4 tables. |
| `/api/repositories/:id/sync` | POST | Param: `id` (dbId, github_id, or fullName) | `{ success, message, syncResult }` | Working | Runs `syncRepository(repo.full_name)`. |
| `/api/repositories/sync-all` | POST | None | `{ success, message, results }` | Working | Iterates all repositories sequentially. |
| `/api/contributors/all` | GET | None | `{ success, total, contributors }` | **Partial** | Does not accept `?repository=` filter; aggregates all DB records. |
| `/api/contributors/:username` | GET | Param: `username` | `{ success, contributor, commits, pulls, issues, manualContributions }` | **Partial** | Does not accept `?repository=` filter. |
| `/api/contributions` | GET | None | `{ success, total, contributions }` | Working | Returns manual contributions. |
| `/api/contributions` | POST | Body: `{ member, type, description, date, repository, hours }` | `{ success, message, contribution }` | **Partial** | Lacks `approval_status`, `evidence_url`. |
| `/api/contributions/:id` | PUT | Param: `id`, Body: `{ member, type, ... }` | `{ success, message, contribution }` | Working | Updates manual entry. |
| `/api/contributions/:id` | DELETE | Param: `id` | `{ success, message }` | Working | Deletes manual entry. |
| `/api/commits` | GET | `?repository=` | `{ success, total, commits }` | Working | Reads persisted commits from SQLite. |
| `/api/pulls` | GET | `?repository=` | `{ success, total, pulls }` | Working | Reads persisted PRs from SQLite. |
| `/api/issues` | GET | `?repository=` | `{ success, total, issues }` | Working | Reads persisted issues from SQLite. |
| `/api/analysis/metrics` | GET | `?repository=` | `{ success, metrics }` | **Partial** | Accepts `?repository=`, but lacks date range filtering (`?range=`). |
| `/api/ai/insights` | GET | None | `{ success, insights }` | Working | Returns last 10 cached insights. |
| `/api/ai/analyze` | POST | Body: `{ repository, geminiKey }` | `{ success, aiConfigured, provider, metrics, summary, strengths, risks, memberEvaluations, recommendations }` | Working | Supports Gemini LLM with algorithmic fallback. |
| `/api/projects` | GET, POST, DELETE | Various | Projects JSON | Working | CRUD for workspace projects. |
| `/api/settings` | GET, POST | Body: `{ geminiApiKey, githubToken }` | Masked settings JSON | Working | Stores tokens; tokens in plaintext in SQLite. |
| `/api/chat/messages` | GET, POST | Body: `{ sender, message }` | Chat JSON + optional AI reply | Working | AI assistant replies when keywords detected. |

---

## 5. GitHub API & Synchronization Engine Audit

### 5.1 Pagination Analysis
- **Contributors:** `octokitClient.paginate(octokitClient.rest.repos.listContributors, { owner, repo, per_page: 100 })` correctly paginates through all contributors.
- **Commits:** `octokitClient.rest.repos.listCommits({ owner, repo, per_page: 100 })` **does not paginate**. It retrieves only page 1 (maximum 100 commits). For active academic projects or real repositories with 500+ commits, 80%+ of history is omitted.
- **Pull Requests:** `octokitClient.rest.pulls.list({ owner, repo, state: 'all', per_page: 50 })` **does not paginate**. It retrieves only the first 50 PRs.
- **Issues:** `octokitClient.rest.issues.listForRepo({ owner, repo, state: 'all', per_page: 50 })` **does not paginate**.
- **Reviews & Comments:** Not called at all. PR reviews (`pulls.listReviews`), PR review comments (`pulls.listReviewComments`), and issue comments (`issues.listCommentsForRepo`) are completely missing from synchronization.

### 5.2 Rate-Limit & Backoff Handling
- When unauthenticated (no GitHub PAT in Settings), GitHub REST API enforces a strict quota of **60 requests per hour per IP address**.
- With a configured PAT, the limit increases to **5,000 requests per hour**.
- Current code does not inspect `x-ratelimit-remaining` or `x-ratelimit-reset` headers.
- If rate limits are exceeded, Octokit throws a 403 error. The sync function immediately aborts, marks the repository as `sync_status = 'error'`, and logs the failure without scheduling a retry at the reset window or attempting exponential backoff for transient errors.

### 5.3 Bot vs. Human Identification
- GitHub returns bot accounts (e.g., `dependabot[bot]`, `github-actions[bot]`, `codecov[bot]`, `snyk-bot`) alongside humans in `listContributors`, `listCommits`, and `pulls.list`.
- Currently, `server.ts` does not check `contributor.type === 'Bot'` or parse `[bot]` usernames.
- In the active database, `dependabot[bot]` has 1,364 contributions and is ranked as the #1 contributor on `streamlit/streamlit` with a high contribution score, skewing the workload parity quotient.

---

## 6. Contribution Scoring & Parity Evaluation Engine Audit

### 6.1 Current Formula (`calculateMetrics` in `services/api/src/server.ts`)
```typescript
const rawScore =
  (m.commitsCount * 12) +
  (m.pullsCount * 25) +
  (m.issuesCount * 8) +
  (m.types.Testing * 20) +
  (m.types['Bug Fix'] * 18) +
  (m.types['Code Review'] * 20) +
  (m.types.Documentation * 14) +
  (m.types.Research * 14) +
  (m.manualHours * 4)

const distinctTypes = Object.values(m.types).filter(v => v > 0).length
const diversityBonus = distinctTypes >= 4 ? 18 : distinctTypes >= 2 ? 10 : 0

const normalizedScore = totalContributions > 0
  ? Math.min(99, Math.round(55 + (rawScore / Math.max(1, totalContributions * 12)) * 40 + diversityBonus))
  : 70
```

### 6.2 Formula Critique & Shortcomings
1. **Double Counting Risk:** `commitsCount` is weighted at 12 points, but the commit's classified type (e.g. `m.types.Code` or `m.types['Bug Fix']`) is also factored into the raw score, essentially scoring the same commit twice.
2. **Pull Request Quality Differentiation:** An opened PR that is abandoned or rejected receives the same 25 points as a merged, peer-reviewed PR.
3. **Review Evidence Missing:** Because PR reviews are not fetched from GitHub, `m.types['Code Review']` for GitHub contributors relies purely on PR titles or commit classifications rather than actual code review submissions.
4. **Lines of Code (LOC) Ignored:** While LOC should never be the primary metric, additions and deletions (`github_commits.additions`, `github_commits.deletions`) are stored in the database but currently ignored by the scoring algorithm.
5. **Configurability:** Scoring weights (12, 25, 8, 20, 18, etc.) are hardcoded in `server.ts` and cannot be adjusted by professors or team leaders via Settings.

---

## 7. Frontend Modules Audit (10 Core Modules)

### Module 1: Overview / Dashboard ([`apps/web/src/App.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/App.tsx))
- **Status:** Operational.
- **Data Source:** Connected to `/api/analysis/metrics` and `/api/repositories`.
- **Gaps:** Weekly AreaChart (`chartData`) uses static weekday placeholder counts; needs dynamic calculation from real timestamped commit/PR history. Date range selector (`7 days`, `30 days`, `90 days`) does not filter API data.

### Module 2: Repository Analysis ([`apps/web/src/App.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/App.tsx))
- **Status:** Operational.
- **Data Source:** `/api/repositories` and `/api/github/repository`.
- **Gaps:** Deleting a repository calls `DELETE /api/repositories/:id`, leaving orphaned records in the backend.

### Module 3: Contributors ([`apps/web/src/components/ContributorsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/ContributorsModule.tsx))
- **Status:** Operational.
- **Data Source:** `/api/contributors/all` and `/api/contributions`.
- **Gaps:** Lacks repository filter dropdown. Does not filter out bots. Manual contribution form lacks file/link evidence attachment and approval status display.

### Module 4: Individual Contributor Analytics ([`apps/web/src/components/IndividualAnalyticsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/IndividualAnalyticsModule.tsx))
- **Status:** Operational.
- **Data Source:** `/api/contributors/:username`.
- **Gaps:** Displays commits, PRs, and issues for the selected contributor, but does not allow filtering by repository when a contributor worked across multiple repositories.

### Module 5: Contribution Analytics ([`apps/web/src/components/AnalyticsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/AnalyticsModule.tsx))
- **Status:** Partial.
- **Data Source:** `/api/analysis/metrics`.
- **Gaps:** `repositories` prop is unused. No repository dropdown. No date range filter.

### Module 6: Collaboration Graph ([`apps/web/src/components/CollaborationModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/CollaborationModule.tsx))
- **Status:** Partial.
- **Data Source:** `/api/analysis/metrics`.
- **Gaps:** Displays a static cross-repository table matrix, but does NOT construct an interactive node-link graph or calculate real edge weights based on who reviewed whose PRs.

### Module 7: Pull Requests & Issues ([`apps/web/src/components/PullRequestsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/PullRequestsModule.tsx))
- **Status:** Operational.
- **Data Source:** `/api/pulls` and `/api/issues`.
- **Gaps:** Lacks PR review comments, review status (approved/changes requested), and issue comment counts.

### Module 8: AI Insights ([`apps/web/src/components/AIInsightsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/AIInsightsModule.tsx))
- **Status:** Operational.
- **Data Source:** `/api/ai/analyze` (Gemini API + Algorithmic fallback).
- **Gaps:** Anomaly detection is rule-based and could provide more actionable diagnostics for workload imbalances.

### Module 9: Reports ([`apps/web/src/components/ReportsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/ReportsModule.tsx))
- **Status:** Partial.
- **Data Source:** `/api/analysis/metrics`.
- **Gaps:** Missing CSV export. PDF relies on browser `window.print()`; missing repository selector.

### Module 10: Settings ([`apps/web/src/components/SettingsModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/SettingsModule.tsx))
- **Status:** Operational.
- **Data Source:** `/api/settings`.
- **Gaps:** Lacks configuration for contribution scoring weights.

### Workspace Extra: Team Chat ([`apps/web/src/components/TeamChatModule.tsx`](file:///c:/TeamPulse/TeamPulse/apps/web/src/components/TeamChatModule.tsx))
- **Status:** Operational.
- **Data Source:** `/api/chat/messages`.

---

## 8. Security & Privacy Audit

1. **Token Exposure Check:** Verified. `github_token` and `gemini_api_key` are masked when returned to the frontend (`****...1234`). They are never leaked in API response payloads or client console logs.
2. **SQL Injection:** Safe. All SQLite queries use parameterized prepared statements (`db.prepare('... WHERE x = ?').run(...)`).
3. **Database Encryption:** Weak. SQLite database file `teampulse.db` is unencrypted on disk. Tokens in the `settings` table are stored as plain text strings.
4. **Authentication & Authorization:** None. The API currently has no user session management or JWT/cookie authentication. Anyone with network access to port 4000 can invoke destructive endpoints.
5. **CORS:** Configured to `process.env.WEB_ORIGIN || 'http://localhost:5173'`.

---

## 9. Testing & Build Status

- **Backend Build:** `npm.cmd run --prefix services/api build` (`tsc`) -> **PASS (0 errors)**.
- **Frontend Build:** `npm.cmd run --prefix apps/web build` (`tsc -b && vite build`) -> **PASS (0 errors)**.
- **Automated Tests:** `npm test` (`node --test tests/audit-verification.test.js`) -> **PASS (4/4 tests passed)**.
  - Test 1: Database tables exist and have valid schemas (PASS).
  - Test 2: Projects can be queried and persisted in SQLite (PASS).
  - Test 3: Settings key-value store functions properly (PASS).
  - Test 4: Contribution metrics calculation logic works accurately (PASS).
