# TeamPulse — Confirmed Bugs, Risks & Technical Debt

> **System:** TeamPulse – AI Group Project Contribution Analyzer  
> **Date:** November 2026  
> **Version:** 1.0.0-audit  

---

## 1. Executive Summary of Findings

During Phase 0 audit of the codebase (`services/api/src/server.ts`, `apps/web/src/App.tsx`, and frontend modules) and direct examination of the SQLite database (`services/api/data/teampulse.db`), several critical data integrity bugs and architectural flaws were identified.

| Issue ID | Severity | Category | Title | Impact |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-01** | **CRITICAL** | Data Integrity | Orphaned Records from Disconnected Repositories | 206 commits and 125 PRs from deleted repos distort all stats |
| **BUG-02** | **CRITICAL** | Analytics Engine | Global Metrics Polllution via Unfiltered Queries | `/api/analytics/summary` calculates metrics across orphaned rows |
| **BUG-03** | **HIGH** | Data Sync | GitHub Pagination Incompletion & Truncation | Commits capped at 100, PRs at 50, Issues at 50; incomplete history |
| **BUG-04** | **HIGH** | Scoring Engine | Bot Accounts Distortion of Student Rankings | `dependabot[bot]` (1,364 contributions) ranks as top student |
| **BUG-05** | **HIGH** | Scoring Engine | Commits Double-Count & PR State Indifference | Commit raw points added twice; opened PRs scored equal to merged |
| **BUG-06** | **MEDIUM** | Reporting | Missing CSV Export & Incomplete Formats | User requirement for CSV download is missing from Reports module |
| **BUG-07** | **MEDIUM** | Feature Gap | Manual Contributions Lack Verification Lifecycle | No `status` (pending/approved/rejected), `reviewer`, or `evidence_url` |
| **BUG-08** | **MEDIUM** | UI / Filter | Missing Repository & Date-Range Scopes | Analytics and Reports lack per-project / per-repository filtering |
| **BUG-09** | **MEDIUM** | Security / Resilience| Unauthenticated GitHub API Rate Limiting | Rate limit of 60 req/hr quickly exhausted without GITHUB_TOKEN fallback |
| **BUG-10** | **LOW** | UI Polish | Truncation of Long Messages & Chart Overflow | Commit messages and edge lists overflow on smaller viewports |

---

## 2. Detailed Bug Reports

### BUG-01: Orphaned Records from Disconnected Repositories
- **Severity:** `CRITICAL`
- **Component:** Backend (`services/api/src/server.ts` line ~830) & Database Schema
- **Description:** When a user disconnects a repository via `DELETE /api/repositories/:githubId`, the endpoint executes:
  ```sql
  DELETE FROM repositories WHERE github_id = ?
  ```
  However, foreign key enforcement (`PRAGMA foreign_keys = ON;`) is not enabled on the SQLite connection. Furthermore, child tables (`github_commits`, `github_pull_requests`, `github_issues`, `github_contributors`, `ai_insights`, `sync_history`) lack `ON DELETE CASCADE` or programmatic clean-up.
- **Current Live Evidence:** In `teampulse.db`:
  - `repositories` table currently has only 2 rows (`morluto/rea`, `morluto/awesome-reverse-engineering`).
  - `github_commits` has 411 records, of which **206 commits** belong to deleted repos (`shankaraathi05/AI-Deepfake-Detection`, `asai-kumaran/asai-portfolio`, `streamlit/streamlit`).
  - `github_pull_requests` has 225 records, of which **125 PRs** belong to deleted `streamlit/streamlit`.
- **Consequence:** Deleted repository data persists indefinitely and contaminates global platform queries.
- **Resolution Plan:**
  1. Add non-destructive cleanup utility to remove records referencing non-existent `repository_id` values.
  2. Implement proper cascading transaction in `DELETE /api/repositories/:githubId`.
  3. Enforce `PRAGMA foreign_keys = ON;` in SQLite connection initialization.

---

### BUG-02: Global Analytics Pollution via Unfiltered SQL Queries
- **Severity:** `CRITICAL`
- **Component:** Backend (`services/api/src/server.ts` line ~1450)
- **Description:** Global analytics endpoints such as `/api/analytics/summary` execute raw queries:
  ```sql
  SELECT COUNT(*) as total_commits, SUM(additions) as total_additions, SUM(deletions) as total_deletions FROM github_commits;
  SELECT COUNT(*) as total_prs FROM github_pull_requests;
  ```
- **Consequence:** Because orphaned commits and PRs exist in the database (BUG-01), the Analytics Dashboard displays 411 commits instead of the true 205 commits for currently connected repositories. The total LOC churn is exaggerated by more than 100,000 lines.
- **Resolution Plan:**
  1. Scope all aggregation queries by `repository_id IN (SELECT github_id FROM repositories)` or an optional `?repository_id=` filter.
  2. Ensure total parity between Dashboard, Analytics, and individual Contributor counts.

---

### BUG-03: GitHub Pagination Incompletion & Truncation
- **Severity:** `HIGH`
- **Component:** Backend (`services/api/src/server.ts` line ~650)
- **Description:** During repository sync, GitHub API requests use hardcoded single-page limits:
  ```typescript
  const commits = await octokit.rest.repos.listCommits({ owner, repo, per_page: 100 });
  const pulls = await octokit.rest.pulls.list({ owner, repo, state: 'all', per_page: 50 });
  const issues = await octokit.rest.issues.listForRepo({ owner, repo, state: 'all', per_page: 50 });
  ```
  No pagination traversal (`octokit.paginate` or cursor-based `page++`) is executed.
- **Consequence:** Projects with >100 commits (common in academic group capstones) only ingest the most recent 100 commits. Earlier student contributions are completely erased from scoring and analytics.
- **Resolution Plan:** Implement safe multi-page fetching with configurable max-depth caps (e.g. up to 500-1000 items per entity) to avoid rate limits while capturing the complete project history.

---

### BUG-04: Bot Accounts Distorting Student Rankings
- **Severity:** `HIGH`
- **Component:** Backend Scoring Engine (`services/api/src/server.ts` line ~1100) & Contributor Filter
- **Description:** Automated bots (`dependabot[bot]`, `github-actions[bot]`, `snyk-bot`, `streamlitbot`) are ingested into `github_contributors` and included in the scoring algorithm.
- **Current Live Evidence:** In `teampulse.db`, `dependabot[bot]` has 1,364 contributions and is calculated as the #1 contributor with a contribution score of 98/100, displacing actual human students.
- **Resolution Plan:**
  1. Add an `is_bot` boolean column to `github_contributors`.
  2. Implement heuristic detection: usernames ending with `[bot]`, `bot`, or matching known bot registries (`dependabot`, `github-actions`, `greenkeeper`, `snyk`).
  3. Add a user toggle on the Contributors page: "Exclude Bots (Recommended)" with an active filter badge.

---

### BUG-05: Scoring Algorithm Double-Counting & PR State Indifference
- **Severity:** `HIGH`
- **Component:** Backend (`services/api/src/server.ts` line ~1200)
- **Description:** The contribution score calculation contains two math errors:
  1. Commits are added once via raw count and a second time inside total activity points without proper weighting normalization.
  2. Pull requests in `closed` or `open` state receive the exact same weight as `merged` pull requests ($P_{merged} == P_{open}$). In code evaluation, an unreviewed or abandoned open PR should not grant equivalent credit to merged, tested code.
- **Resolution Plan:**
  Implement the mathematically sound weighted scoring formula:
  $$\text{Score} = w_c \cdot C_{norm} + w_m \cdot PR_{merged} + w_o \cdot PR_{open} + w_r \cdot Reviews + w_i \cdot Issues + w_h \cdot Hours_{manual}$$
  Where weights $w_c, w_m, w_o, w_r, w_i, w_h$ are calibrated and configurable.

---

### BUG-06: Missing CSV Export & Report Inconsistencies
- **Severity:** `MEDIUM`
- **Component:** Frontend (`ReportsModule.tsx`) & Backend (`/api/reports/export`)
- **Description:** The system supports Markdown, JSON, and PDF export, but lacks CSV spreadsheet export which is essential for faculty grading and Excel rubric imports.
- **Resolution Plan:** Add `/api/reports/export?format=csv` streaming RFC 4180 compliant CSVs with columns for Student Name, GitHub Handle, Commits, Merged PRs, Lines Added, Lines Deleted, Manual Hours, and Total Score.

---

### BUG-07: Manual Contributions Lack Verification Lifecycle
- **Severity:** `MEDIUM`
- **Component:** Backend (`contributions` table) & Frontend (`ContributorsModule.tsx`)
- **Description:** Currently, manual contributions only store `member_name`, `category`, `hours_spent`, and `description`. There is no tracking for verification status (`pending`, `approved`, `rejected`), reviewing faculty/lead, or external artifact link (Google Docs link, Figma URL, test report link).
- **Resolution Plan:**
  Safely migrate the `contributions` table (via `ALTER TABLE ADD COLUMN`) to include:
  - `status TEXT DEFAULT 'approved'`
  - `reviewer TEXT`
  - `evidence_url TEXT`
  - `verified_at TEXT`

---

### BUG-08: Missing Repository & Date-Range Scopes in Analytics
- **Severity:** `MEDIUM`
- **Component:** Frontend (`AnalyticsModule.tsx`, `ReportsModule.tsx`) & Backend
- **Description:** When multiple repositories exist, Analytics and Reports only show an all-inclusive aggregate. Users cannot view analytics for Repository A vs Repository B, nor filter contributions by project milestone dates (e.g. Sprint 1 vs Sprint 2).
- **Resolution Plan:** Add `repositoryId` and date range (`startDate`, `endDate`) query parameters to analytics and report endpoints.

---

## 3. Potential Runtime Risks

1. **GitHub API Rate Limit Thresholds:**
   - Unauthenticated requests are throttled at 60 requests/hour.
   - If a user triggers consecutive multi-page syncs without a Personal Access Token (`GITHUB_TOKEN`), subsequent requests fail with HTTP 403.
   - *Mitigation:* Read PAT from `settings` table or environment variables, check `x-ratelimit-remaining`, and gracefully surface remaining quota in the UI.

2. **Gemini API Key Absence or Quota Exhaustion:**
   - If the user has not configured `GEMINI_API_KEY`, the AI Insight module must seamlessly fall back to deterministic algorithmic analysis without throwing uncaught exceptions.
   - *Mitigation:* Ensure `AIEngine` has a clean `try/catch` and explicit `source: "gemini-1.5-flash" | "algorithmic-fallback"` tagging.

3. **Database Write Concurrency:**
   - SQLite in default rollback journal mode can encounter `SQLITE_BUSY` under rapid parallel requests.
   - *Mitigation:* Enable WAL mode (`PRAGMA journal_mode = WAL;`) to allow concurrent reads alongside writes.
