# TeamPulse — Current Architecture Document

> **System:** TeamPulse – AI Group Project Contribution Analyzer  
> **Status:** Phase 0 Architecture Blueprint  
> **Date:** November 2026  
> **Monorepo Engine:** Turborepo / npm workspaces  
> **Primary Technology Stack:** TypeScript, React 18, Tailwind CSS, Node.js / Express, SQLite (better-sqlite3), Google Gemini API, Octokit REST  

---

## 1. Monorepo & Directory Structure

TeamPulse is organized as a clean TypeScript monorepo with strict separation between client applications, backend services, and shared libraries:

```
TeamPulse/
├── apps/
│   └── web/                                 # Single Page Application (SPA)
│       ├── src/
│       │   ├── components/                  # Reusable UI primitives (Aurora Glass & Bento Grid)
│       │   │   ├── AuroraBackground.tsx     # Animated glassmorphism background canvas
│       │   │   ├── BentoGrid.tsx            # Responsive Bento Grid card system
│       │   │   ├── GlassCard.tsx            # Frosted glass styling with backdrop-blur
│       │   │   ├── Navbar.tsx               # Primary header navigation & sync status
│       │   │   ├── ProjectSelector.tsx      # Repository / Project switcher
│       │   │   └── Toast.tsx                # Contextual alert notifications
│       │   ├── modules/                     # Core Business Feature Modules (10 modules)
│       │   │   ├── DashboardModule.tsx      # Executive high-level contribution dashboard
│       │   │   ├── ContributorsModule.tsx   # Contributor roster, sync, and manual entry modal
│       │   │   ├── IndividualAnalyticsModule.tsx # Deep-dive per-contributor radar & timeline
│       │   │   ├── AnalyticsModule.tsx      # Project-wide metrics, velocity, distribution
│       │   │   ├── CollaborationModule.tsx  # D3/Canvas interactive collaboration network
│       │   │   ├── PullRequestsModule.tsx   # GitHub PR lifecycle & code review audit
│       │   │   ├── AIInsightsModule.tsx     # Gemini 1.5 Flash insights & recommendations
│       │   │   ├── ReportsModule.tsx        # PDF, Markdown, and JSON export generator
│       │   │   ├── TeamChatModule.tsx       # Real-time team message stream
│       │   │   └── SettingsModule.tsx       # System preferences, token & API key vault
│       │   ├── context/
│       │   │   └── ProjectContext.tsx       # Global state management for active project & repo
│       │   ├── hooks/
│       │   │   └── useGitHubSync.ts         # Hook handling real-time sync polling & progress
│       │   ├── types/
│       │   │   └── index.ts                 # Frontend TypeScript interfaces & schemas
│       │   ├── App.tsx                      # Top-level shell, routing & tab orchestrator
│       │   └── main.tsx                     # React 18 root mounting
│       ├── public/                          # Static assets and icons
│       ├── package.json                     # Frontend dependencies
│       ├── tailwind.config.js               # Aurora Glass gradients & blur definitions
│       ├── tsconfig.json                    # Strict React TypeScript configuration
│       └── vite.config.ts                   # Vite bundler config with API proxy
├── services/
│   └── api/                                 # REST API Backend Service
│       ├── src/
│       │   ├── server.ts                    # Express app, SQLite DB schema, API routes (2,298 lines)
│       │   └── types.ts                     # Backend data models & contract types
│       ├── data/
│       │   ├── teampulse.db                 # Primary SQLite persistent database
│       │   └── backups/                     # Pre-migration timestamped database backups
│       ├── package.json                     # Express, better-sqlite3, octokit, @google/genai
│       └── tsconfig.json                    # Node.js TypeScript configuration
├── docs/                                    # Architectural specifications & audits
├── package.json                             # Monorepo root workspace configuration
└── turbo.json                               # Turborepo task pipeline configuration
```

---

## 2. High-Level System Architecture Diagram

```mermaid
graph TB
    subgraph Client["Frontend Client (apps/web — React 18 + Tailwind)"]
        UI[Aurora Glass & Bento Grid Shell]
        Nav[Navbar & Project Selector]
        Mod1[Dashboard Module]
        Mod2[Contributors Module]
        Mod3[Individual Analytics Module]
        Mod4[Analytics Module]
        Mod5[Collaboration Network]
        Mod6[Pull Requests Module]
        Mod7[AI Insights Module]
        Mod8[Reports Module]
        Mod9[Team Chat Module]
        Mod10[Settings Module]
    end

    subgraph Server["Backend Service (services/api — Express + Node.js)"]
        Router[Express REST API Endpoints]
        SyncEngine[GitHub Synchronization Engine]
        ScoreEngine[Contribution Parity & Scoring Engine]
        AIEngine[AI Insight Engine (Gemini 1.5 Flash + Algorithmic Fallback)]
        ReportEngine[Report Serialization Engine]
        ChatEngine[Team Chat Store]
    end

    subgraph Storage["Persistent Database (services/api/data/teampulse.db)"]
        DB[(SQLite Engine — better-sqlite3)]
    end

    subgraph External["External APIs & Cloud Services"]
        GH[GitHub REST API v3 / Octokit]
        Gemini[Google Generative AI - Gemini 1.5 Flash]
    end

    UI --> Router
    Nav --> Router
    Mod1 & Mod2 & Mod3 & Mod4 & Mod5 & Mod6 & Mod7 & Mod8 & Mod9 & Mod10 --> Router

    Router --> SyncEngine
    Router --> ScoreEngine
    Router --> AIEngine
    Router --> ReportEngine
    Router --> ChatEngine

    SyncEngine --> GH
    AIEngine --> Gemini
    
    SyncEngine --> DB
    ScoreEngine --> DB
    AIEngine --> DB
    ReportEngine --> DB
    ChatEngine --> DB
```

---

## 3. Database Entity-Relationship (ER) Schema

The application operates on an embedded SQLite database (`services/api/data/teampulse.db`) managed via `better-sqlite3`.

```mermaid
erDiagram
    PROJECTS ||--o{ REPOSITORIES : "contains"
    PROJECTS ||--o{ CONTRIBUTIONS : "logs manual work"
    PROJECTS ||--o{ CHAT_MESSAGES : "hosts chat"
    REPOSITORIES ||--o{ GITHUB_CONTRIBUTORS : "has members"
    REPOSITORIES ||--o{ GITHUB_COMMITS : "tracks commits"
    REPOSITORIES ||--o{ GITHUB_PULL_REQUESTS : "tracks PRs"
    REPOSITORIES ||--o{ GITHUB_ISSUES : "tracks issues"
    REPOSITORIES ||--o{ AI_INSIGHTS : "generates analysis"
    REPOSITORIES ||--o{ SYNC_HISTORY : "records sync runs"

    PROJECTS {
        TEXT id PK
        TEXT name
        TEXT description
        TEXT created_at
        TEXT updated_at
    }

    REPOSITORIES {
        INTEGER github_id PK
        TEXT project_id FK
        TEXT name
        TEXT full_name
        TEXT owner
        TEXT description
        INTEGER is_private
        TEXT html_url
        TEXT default_branch
        INTEGER stars
        INTEGER forks
        INTEGER open_issues
        TEXT language
        TEXT topics
        TEXT created_at
        TEXT updated_at
        TEXT last_synced_at
    }

    GITHUB_CONTRIBUTORS {
        INTEGER id PK
        INTEGER repository_id FK
        TEXT username
        TEXT avatar_url
        INTEGER contributions
        INTEGER additions
        INTEGER deletions
        TEXT role
        TEXT synced_at
    }

    GITHUB_COMMITS {
        TEXT sha PK
        INTEGER repository_id FK
        TEXT author_name
        TEXT author_email
        TEXT author_username
        TEXT message
        TEXT date
        INTEGER additions
        INTEGER deletions
        INTEGER total_changes
        TEXT html_url
    }

    GITHUB_PULL_REQUESTS {
        INTEGER id PK
        INTEGER repository_id FK
        INTEGER number
        TEXT title
        TEXT author_username
        TEXT state
        TEXT created_at
        TEXT updated_at
        TEXT merged_at
        TEXT closed_at
        INTEGER additions
        INTEGER deletions
        INTEGER changed_files
        TEXT html_url
    }

    GITHUB_ISSUES {
        INTEGER id PK
        INTEGER repository_id FK
        INTEGER number
        TEXT title
        TEXT author_username
        TEXT state
        TEXT created_at
        TEXT updated_at
        TEXT closed_at
        TEXT html_url
        INTEGER comments_count
    }

    CONTRIBUTIONS {
        TEXT id PK
        TEXT project_id FK
        TEXT member_name
        TEXT member_email
        TEXT category
        TEXT description
        REAL hours_spent
        TEXT date
        TEXT created_at
    }

    AI_INSIGHTS {
        TEXT id PK
        INTEGER repository_id FK
        TEXT title
        TEXT summary
        TEXT recommendations
        TEXT metrics
        TEXT created_at
    }

    CHAT_MESSAGES {
        TEXT id PK
        TEXT project_id FK
        TEXT sender_name
        TEXT sender_role
        TEXT message
        TEXT created_at
    }

    SYNC_HISTORY {
        TEXT id PK
        INTEGER repository_id FK
        TEXT status
        TEXT details
        TEXT started_at
        TEXT completed_at
    }

    SETTINGS {
        TEXT key PK
        TEXT value
        TEXT updated_at
    }
```

---

## 4. Core Data Flow Pipelines

### 4.1 GitHub Sync Pipeline
```mermaid
sequenceDiagram
    autonumber
    participant UI as Frontend (Contributors/Nav)
    participant API as Backend (server.ts)
    participant GH as GitHub REST API
    participant DB as SQLite (teampulse.db)

    UI->>API: POST /api/repositories/:id/sync
    API->>DB: INSERT INTO sync_history (status="in_progress")
    API->>GH: GET /repos/{owner}/{repo} (Repo metadata)
    API->>DB: UPDATE repositories SET ...
    API->>GH: GET /repos/{owner}/{repo}/contributors (Roster)
    API->>DB: UPSERT INTO github_contributors
    API->>GH: GET /repos/{owner}/{repo}/commits (Per-page pagination)
    API->>DB: UPSERT INTO github_commits (Additions/deletions/dates)
    API->>GH: GET /repos/{owner}/{repo}/pulls?state=all
    API->>DB: UPSERT INTO github_pull_requests
    API->>GH: GET /repos/{owner}/{repo}/issues?state=all
    API->>DB: UPSERT INTO github_issues
    API->>DB: UPDATE sync_history (status="completed")
    API-->>UI: 200 OK { success: true, stats: {...} }
    UI->>UI: Refresh SWR/React state & recalculate UI scores
```

### 4.2 Manual Contribution Workflow
```mermaid
sequenceDiagram
    autonumber
    participant User as Contributor / Lead
    participant UI as Add Contribution Modal
    participant API as POST /api/contributions
    participant DB as SQLite (contributions table)
    participant Engine as Parity Engine

    User->>UI: Fills Category (Docs, Testing, Research), Hours, Date, Desc
    UI->>API: POST /api/contributions { project_id, member_name, category, hours_spent, ... }
    API->>DB: INSERT INTO contributions
    API-->>UI: 201 Created { id, ... }
    UI->>API: GET /api/contributors/enhanced (Trigger re-score)
    API->>Engine: Aggregate GitHub metrics + Manual hours
    Engine-->>API: Normalized Parity Scores
    API-->>UI: Updated Contributor Cards & Bento Charts
```

### 4.3 Contribution Scoring & Parity Engine
The system bridges GitHub code contributions with non-code project deliverables:
1. **GitHub Activity Metrics:** Commits count ($C$), PRs merged ($P_{merged}$), PRs opened ($P_{opened}$), Code reviews submitted ($R$), Issues resolved ($I$), Lines of code changed ($\Delta_{LOC}$).
2. **Manual Activity Metrics:** Document preparation hours, Unit/System test design hours, Architecture/Research hours, Meeting/Coordination hours ($H_{manual}$).
3. **Equivalence Normalization:** 1 manual hour is calibrated against code output via dynamic weighted thresholds.
4. **Impact Factor:** Differentiates bot automation from human students, scales complex refactoring over churn, and incorporates peer reviews.

### 4.4 AI Insight Engine
```mermaid
sequenceDiagram
    autonumber
    participant UI as AI Insights Module
    participant API as POST /api/repositories/:id/ai-insights
    participant DB as SQLite DB
    participant Gemini as Google Generative AI

    UI->>API: Request new AI analysis
    API->>DB: Query aggregated commits, LOC churn, PR velocity, manual contributions
    API->>API: Check GEMINI_API_KEY / Settings
    alt Key Present & Valid
        API->>Gemini: GenerateContent(prompt with project stats & contributor roster)
        Gemini-->>API: Structured Markdown & JSON Recommendations
        API->>DB: INSERT INTO ai_insights (source="gemini-1.5-flash")
    else Key Absent or Rate-limited
        API->>API: Run Deterministic Algorithmic Fallback
        API->>DB: INSERT INTO ai_insights (source="algorithmic-fallback")
    end
    API-->>UI: 200 OK { title, summary, recommendations, source }
    UI->>UI: Render Aurora Glass insight banner with badge (Gemini vs Fallback)
```

---

## 5. Backend REST API Inventory

| Method | Endpoint | Description | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health status and uptime | Implemented |
| `GET` | `/api/projects` | List all projects | Implemented |
| `POST` | `/api/projects` | Create a new project workspace | Implemented |
| `GET` | `/api/repositories` | List connected GitHub repositories | Implemented |
| `POST` | `/api/repositories` | Connect a new GitHub repository | Implemented |
| `DELETE` | `/api/repositories/:githubId` | Disconnect repository (needs cascade cleanup) | Needs Fix |
| `POST` | `/api/repositories/:githubId/sync` | Trigger full sync from GitHub | Implemented |
| `GET` | `/api/repositories/:githubId/contributors` | List GitHub contributors for repo | Implemented |
| `GET` | `/api/repositories/:githubId/commits` | List commits with stats | Implemented |
| `GET` | `/api/repositories/:githubId/pull-requests` | List PRs with status and LOC | Implemented |
| `GET` | `/api/repositories/:githubId/issues` | List issues | Implemented |
| `GET` | `/api/contributors/enhanced` | Unified GitHub + Manual scored contributors | Implemented |
| `GET` | `/api/contributions` | List manual contributions | Implemented |
| `POST` | `/api/contributions` | Create manual contribution entry | Implemented |
| `DELETE` | `/api/contributions/:id` | Delete manual contribution | Implemented |
| `GET` | `/api/analytics/summary` | Global aggregated metrics across repos | Implemented |
| `GET` | `/api/analytics/collaboration` | Contributor collaboration co-change matrix | Implemented |
| `GET` | `/api/repositories/:githubId/ai-insights` | Get latest AI insight | Implemented |
| `POST` | `/api/repositories/:githubId/ai-insights` | Trigger new Gemini / Fallback analysis | Implemented |
| `GET` | `/api/chat/messages` | Get team chat messages | Implemented |
| `POST` | `/api/chat/messages` | Post new team chat message | Implemented |
| `GET` | `/api/settings` | Retrieve user configuration | Implemented |
| `POST` | `/api/settings` | Save user configuration (tokens, keys, thresholds) | Implemented |
| `GET` | `/api/reports/export` | Download report (JSON / Markdown / PDF) | Incomplete (CSV missing) |
