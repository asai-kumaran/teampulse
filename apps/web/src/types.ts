export type Project = {
  id: number
  name: string
  description: string
  members: number
  progress: number
  createdAt?: string
}

export type NotificationItem = {
  id: number
  title: string
  message: string
  time: string
  type: 'project' | 'team' | 'pull' | 'system'
  read: boolean
}

export type Repository = {
  id: number
  url: string
  owner: string
  name: string
  visibility: 'Public' | 'Private'
  status: 'Connected'
  lastUpdated: string
  description: string | null
  language: string | null
  stars: number
  forks: number
  openIssues: number
  defaultBranch: string
}

export type GitHubRepositoryResponse = {
  id: number
  name: string
  fullName: string
  owner: string
  url: string
  description: string | null
  visibility: 'Public' | 'Private'
  defaultBranch: string
  stars: number
  forks: number
  openIssues: number
  language: string | null
  lastUpdated: string
}

export type ApiRepository = Omit<Repository, 'status'>

export type ContributionType =
  | 'Code'
  | 'Bug Fix'
  | 'Documentation'
  | 'Testing'
  | 'Code Review'
  | 'Pull Request'
  | 'Issue Report'
  | 'Research'

export const CONTRIBUTION_TYPES: ContributionType[] = [
  'Code',
  'Bug Fix',
  'Documentation',
  'Testing',
  'Code Review',
  'Pull Request',
  'Issue Report',
  'Research',
]

export type ContributionEntry = {
  id: number
  member: string
  type: ContributionType
  description: string
  date: string
  repository: string | null
  hours?: number
  source?: 'github' | 'manual' | 'both'
  status?: 'approved' | 'pending' | 'rejected'
  reviewer?: string | null
  evidenceUrl?: string | null
  verifiedAt?: string | null
  createdAt?: string
}

export type MemberMetric = {
  name: string
  username?: string
  avatarUrl?: string | null
  profileUrl?: string | null
  source?: 'github' | 'manual' | 'both'
  isBot?: boolean
  totalContributions: number
  commitsCount?: number
  pullsCount?: number
  issuesCount?: number
  manualCount?: number
  manualHours?: number
  percentage: number
  score: number | null
  role: string
  types: Record<string, number>
  repositories?: string[]
  repositoriesCount: number
  recentDescription?: string
  lastActive?: string
  strengths?: string[]
  improvements?: string[]
}

export type AnalysisMetrics = {
  totalContributions: number
  contributorsCount: number
  repositoriesCount: number
  typeBreakdown: Record<string, number>
  members: MemberMetric[]
  balanceScore: number | null
  collaborationScore: number | null
  recommendations: string[]
  recentActivity: Array<{
    id: string | number
    name: string
    action: string
    detail: string
    time: string
    type: string
    repository?: string | null
    source?: 'github' | 'manual'
    url?: string | null
  }>
}

export type MemberEvaluation = {
  name: string
  summary: string
  rating: string
  focusArea: string
}

export type AIAnalysisResult = {
  success: boolean
  aiConfigured: boolean
  provider: 'gemini' | 'algorithmic'
  metrics: AnalysisMetrics
  summary: string
  strengths: string[]
  risks: string[]
  memberEvaluations: MemberEvaluation[]
  recommendations: string[]
  message?: string
}

export type ChatMessage = {
  id: number
  sender: string
  message: string
  role: 'user' | 'assistant' | 'system'
  createdAt: string
}

export type WorkspaceSettings = {
  hasGeminiKey: boolean
  maskedGeminiKey: string
  hasGithubToken: boolean
  maskedGithubToken: string
}

export type GitHubPullRequest = {
  id: number
  number: number
  title: string
  state: string
  user: string
  avatarUrl?: string | null
  createdAt: string
  mergedAt?: string | null
  closedAt?: string | null
  url: string
  draft?: boolean
  additions?: number
  deletions?: number
  changedFiles?: number
}

export type GitHubIssue = {
  id: number
  number: number
  title: string
  state: string
  user: string
  avatarUrl?: string | null
  comments?: number
  createdAt: string
  closedAt?: string | null
  url: string
}

export type GitHubCommit = {
  id: number
  sha: string
  message: string
  authorName: string
  authorUsername?: string | null
  authorAvatarUrl?: string | null
  committedAt: string
  url?: string | null
}
