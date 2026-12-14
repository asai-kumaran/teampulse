# TeamPulse — Implementation Roadmap & Execution Plan

> **System:** TeamPulse – AI Group Project Contribution Analyzer  
> **Status:** Architecture Approved / Pending User Execution Authorization  
> **Target Delivery:** Production & Academic Demonstration Ready  
> **Strict Operational Rule:** No application code modification or database migration begins until the user provides explicit authorization to proceed to Phase 1.

---

## 1. Safety Directives & Database Migration Protocol

### 1.1 Non-Destructive Database Guarantee
- **Rule 1 (Zero Deletions):** Under no circumstance will `teampulse.db` be dropped, deleted, or recreated.
- **Rule 2 (Mandatory Backup Before Migration):** Before executing any `ALTER TABLE` statement or cleanup script, a binary timestamped copy of `services/api/data/teampulse.db` must be saved to `services/api/data/backups/teampulse_backup_YYYYMMDD_HHMMSS.db`.
- **Rule 3 (Verification Before Proceeding):** The backup must be tested immediately via `better-sqlite3` to confirm row integrity and readability.
- **Rule 4 (Additive Migrations Only):** Schema updates must use `ALTER TABLE <table> ADD COLUMN <col> <type>` wrapped in runtime column-existence checks.
- **Rule 5 (Orphan Re-parenting or Safe Archive):** Existing orphaned records from deleted repositories will not be randomly erased; they will be safely reconciled or archived into a dedicated table `orphaned_archive_*` so no user work is ever lost.

---

## 2. Phased Implementation Roadmap

```mermaid
flowchart TD
    P0[Phase 0: Project Audit & Architecture Spec] -->|User Approval| P1[Phase 1: DB Backup, WAL Mode & Safe Schema]
    P1 --> P2[Phase 2: GitHub Pagination, Rate Limits & Sync Engine]
    P2 --> P3[Phase 3: Mathematical Scoring Engine & Bot Filter]
    P3 --> P4[Phase 4: Contributors Module & Manual Tracking Lifecycle]
    P4 --> P5[Phase 5: Individual Contributor Analytics & Radar Charts]
    P5 --> P6[Phase 6: Project Analytics & D3 Collaboration Network]
    P6 --> P7[Phase 7: Pull Requests & Code Review Quality Audit]
    P7 --> P8[Phase 8: AI Insights Engine - Gemini 1.5 + Fallback]
    P8 --> P9[Phase 9: Comprehensive Reports - PDF, CSV, JSON, MD]
    P9 --> P10[Phase 10: Team Chat, Settings & Security Vault]
    P10 --> P11[Phase 11: End-to-End Verification & Production Polish]
```

---

### Phase 1: Database Safety, Integrity & Non-Destructive Migrations
- **Objective:** Secure the persistent database, eliminate orphan record pollution, and prepare schema for advanced tracking.
- **Actions:**
  1. Create automated backup script: `services/api/data/backups/teampulse_backup_<timestamp>.db`.
  2. Enable `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
  3. Safely archive/reconcile orphaned commits (206) and PRs (125) referencing removed repositories.
  4. Perform additive migrations on `contributions` table:
     - `status TEXT DEFAULT 'approved'`
     - `reviewer TEXT`
     - `evidence_url TEXT`
     - `verified_at TEXT`
  5. Add `is_bot INTEGER DEFAULT 0` to `github_contributors`.
  6. Add scoring weights and token vault fields to `settings` table.
- **Validation Checkpoint:** Run `scratch/verify_db_health.mjs` to confirm all tables are readable and foreign keys are enforced.

---

### Phase 2: GitHub API Integration, Safe Multi-Page Pagination & Rate Limiting
- **Objective:** Ensure complete commit, PR, and issue ingestion without missing historical contributions.
- **Actions:**
  1. Replace single-page fetches in `server.ts` with pagination loop (fetching up to 500-1000 items with safety limits).
  2. Ingest commit stats (additions, deletions, files changed, commit messages).
  3. Ingest pull request review statuses and comments.
  4. Support optional authentication via stored `GITHUB_TOKEN` from `settings` table or `.env`.
  5. Add rate-limit tracker with real-time UI indicator.
- **Validation Checkpoint:** Test sync against public repository with >100 commits and verify full commit history in database.

---

### Phase 3: Mathematical Scoring Engine & Bot Account Filter
- **Objective:** Replace flawed scoring logic with mathematically sound, normalized contribution metrics.
- **Actions:**
  1. Implement configurable scoring formula:
     $$\text{Score} = w_c \cdot C_{norm} + w_m \cdot PR_{merged} + w_o \cdot PR_{open} + w_r \cdot Reviews + w_i \cdot Issues + w_h \cdot Hours_{manual}$$
  2. Normalize scores between 0 and 100 based on cohort velocity.
  3. Mark known bot accounts (`dependabot[bot]`, `github-actions[bot]`, etc.) with `is_bot = 1`.
  4. Exclude bots from class rankings while keeping raw commit audit trails intact.
  5. Provide dynamic weighting adjustments via Settings module.
- **Validation Checkpoint:** Unit test scoring algorithm against known contributor profiles and verify bot exclusion.

---

### Phase 4: Contributor Management & Manual Tracking Lifecycle
- **Objective:** Unify automated GitHub telemetry and manual non-code contributions in Aurora Glass UI.
- **Actions:**
  1. Update `ContributorsModule.tsx` to display unified roster with badges (`GitHub`, `Manual`, `Hybrid`).
  2. Enhance Add Contribution modal with verification fields:
     - Category (Documentation, Testing, Architecture, Presentation, Research).
     - Hours spent, date, detailed description.
     - Evidence URL (GitHub issue, Figma link, Google Docs link).
  3. Add status badges (`Pending`, `Approved`, `Flagged`).
  4. Add manual contribution delete/edit capabilities with confirmation dialogs.
  5. Add instant "Sync GitHub" button with spinner, progress bar, and error toast.
- **Validation Checkpoint:** Add manual contribution, verify immediate recalculation of parity score, and check persistence after page refresh.

---

### Phase 5: Individual Contributor Analytics & Visualizations
- **Objective:** Deep-dive student performance profiling.
- **Actions:**
  1. Update `IndividualAnalyticsModule.tsx` with multi-dimensional radar chart:
     - Code Velocity (Commits & LOC Churn)
     - Code Quality (PR merge ratio, review participation)
     - Problem Solving (Issues opened & closed)
     - Non-Code Impact (Manual hours in docs/testing)
     - Consistency (Weekly activity distribution)
  2. Add contribution timeline detailing both commits and manual tasks chronologically.
  3. Display individual AI summary highlighting student strengths and growth areas.
- **Validation Checkpoint:** Verify radar chart renders accurately with zero console errors across all contributors.

---

### Phase 6: Project-Wide Analytics & Collaboration Network
- **Objective:** Macro-level project insights and social collaboration graph.
- **Actions:**
  1. Scope all queries in `/api/analytics/summary` by active repositories and optional project filter.
  2. Render cumulative LOC churn and commit velocity over project timeline.
  3. Build D3 / HTML5 Canvas interactive co-authorship network in `CollaborationModule.tsx`:
     - Nodes = Contributors (sized by contribution score, colored by role).
     - Edges = Co-edited files or PR reviews (thickness = collaboration intensity).
     - Hover tooltips and node drag physics.
- **Validation Checkpoint:** Verify node and edge interaction with no layout thrashing or memory leaks.

---

### Phase 7: Pull Requests & Code Review Analytics
- **Objective:** Deep audit of pull request lifecycle and code review rigor.
- **Actions:**
  1. Update `PullRequestsModule.tsx` with filter tabs (`All`, `Merged`, `Open`, `Closed`).
  2. Display PR size badges: XS (<10 LOC), S (10-50), M (50-250), L (250-1000), XL (>1000).
  3. Calculate Time-to-Merge and Review Velocity metrics.
  4. Surface unreviewed pull requests to identify bottlenecks.
- **Validation Checkpoint:** Verify PR cards display exact addition/deletion counts and author avatars.

---

### Phase 8: AI Insights Engine (Gemini 1.5 Flash + Fallback)
- **Objective:** AI-assisted project evaluation and recommendations.
- **Actions:**
  1. Connect backend to `@google/genai` (Gemini 1.5 Flash).
  2. Structure comprehensive prompt containing:
     - Project summary, commit frequency, LOC churn.
     - Contributor breakdown (code + manual hours).
     - PR merge velocity and collaboration bottlenecks.
  3. Store generated insight in `ai_insights` table with `source = "gemini-1.5-flash"`.
  4. Implement deterministic algorithmic fallback when API key is missing or quota exceeded:
     - Workload imbalance detection (e.g. 1 student doing >70% of work).
     - Ghost member detection (0 commits and 0 manual hours).
     - Bottleneck detection (unmerged PRs > 7 days old).
     - Mark fallback insights with `source = "algorithmic-fallback"`.
  5. UI displays distinct visual badge in `AIInsightsModule.tsx` indicating analysis origin.
- **Validation Checkpoint:** Test insight generation both with and without `GEMINI_API_KEY`.

---

### Phase 9: Report Generation & Export (PDF, CSV, JSON, Markdown)
- **Objective:** Academic grading reports and evaluation exports.
- **Actions:**
  1. Add RFC 4180 compliant CSV export in `/api/reports/export?format=csv`.
  2. Format PDF export with professional Aurora styling, student breakdown, and rubric summary.
  3. Support Markdown and JSON raw data dumps.
  4. Add repository selector and date-range filter to the Reports module.
- **Validation Checkpoint:** Download all 4 formats (PDF, CSV, JSON, MD) and verify data consistency across all four files.

---

### Phase 10: Team Chat, Settings & Security Vault
- **Objective:** Team communication and administrative controls.
- **Actions:**
  1. Ensure `TeamChatModule.tsx` posts and fetches messages from `chat_messages` table with real-time polling.
  2. In `SettingsModule.tsx`:
     - Allow saving GitHub PAT and Gemini API key securely in `settings` table.
     - Allow tuning scoring weights ($w_c, w_m, w_o, w_r, w_i, w_h$).
     - Allow toggling bot accounts exclusion.
- **Validation Checkpoint:** Save custom weights, reload page, and verify settings persist and adjust contributor scores dynamically.

---

### Phase 11: Production Polish, Cross-Module Parity & Final Verification
- **Objective:** Flawless academic demonstration readiness.
- **Actions:**
  1. Cross-verify metrics parity: Dashboard total commits == Analytics total commits == sum of individual commits.
  2. Full responsive design audit on Bento Grid cards.
  3. End-to-end regression test suite execution.
  4. Produce final documentation in `docs/DEMO_GUIDE.md`.
- **Validation Checkpoint:** Complete dry run of demonstration scenario.

---

## 3. Files Targeted for Modification (Post-Approval)

| File | Purpose of Change |
| :--- | :--- |
| `services/api/src/server.ts` | Multi-page pagination, bot filter, scoring formula, cascade deletes, CSV export, safe migrations |
| `services/api/src/types.ts` | Updated TypeScript interfaces for contributions, scoring weights, and sync options |
| `apps/web/src/App.tsx` | Global project filter state propagation, sync triggers |
| `apps/web/src/modules/ContributorsModule.tsx` | Bot filter toggle, manual contribution approval status & evidence URL |
| `apps/web/src/modules/ReportsModule.tsx` | CSV export button, repo & date range filters |
| `apps/web/src/modules/AnalyticsModule.tsx` | Filter scoping, accurate aggregated stats without orphan records |
| `apps/web/src/modules/CollaborationModule.tsx` | Enhanced D3/Canvas co-authorship network with bot exclusion |
| `apps/web/src/modules/AIInsightsModule.tsx` | Visual source badge (Gemini vs Algorithmic Fallback) and retry actions |
| `apps/web/src/modules/SettingsModule.tsx` | Configurable scoring weights, bot exclusion toggle, token management |
| `apps/web/src/modules/PullRequestsModule.tsx` | Size categorization, review status badges |
| `apps/web/src/types/index.ts` | Frontend type definitions matching backend models |
