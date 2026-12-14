import { useEffect, useState, type FormEvent } from 'react'
import {
  LayoutDashboard, GitBranch, Users, ChartNoAxesCombined,
  Network, GitPullRequest, MessageCircle, Sparkles, FileText,
  Settings, Search, Bell, ChevronDown, Plus, ArrowUpRight,
  MoreHorizontal, CalendarDays, Clock3, CheckCircle2, Menu,
  Sun, Moon, X, Activity, Zap, Command, FolderGit2,
  Check, CheckCheck, ExternalLink, Trash2, Lock,
  Globe, RefreshCw, UserCheck
} from 'lucide-react'

import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, BarChart, Bar
} from 'recharts'

import { ContributorsModule } from './components/ContributorsModule.tsx'
import { IndividualAnalyticsModule } from './components/IndividualAnalyticsModule.tsx'
import { AIInsightsModule } from './components/AIInsightsModule.tsx'
import { AnalyticsModule } from './components/AnalyticsModule.tsx'
import { CollaborationModule } from './components/CollaborationModule.tsx'
import { PullRequestsModule } from './components/PullRequestsModule.tsx'
import { ReportsModule } from './components/ReportsModule.tsx'
import { TeamChatModule } from './components/TeamChatModule.tsx'
import { SettingsModule } from './components/SettingsModule.tsx'
import type { AnalysisMetrics } from './types.ts'

type Project = {
  id: number
  name: string
  description: string
  members: number
  progress: number
}

type NotificationItem = {
  id: number
  title: string
  message: string
  time: string
  type: 'project' | 'team' | 'pull' | 'system'
  read: boolean
}

type Repository = {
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

type GitHubRepositoryResponse = {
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

type ApiRepository = Omit<Repository, 'status'>






type RepositoryApiResponse = {
  success: boolean
  message?: string
  repository?: ApiRepository
  repositories?: ApiRepository[]
}

const API_BASE_URL = 'http://localhost:4000'

const navigation = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Repository', icon: GitBranch },
  { label: 'Contributors', icon: Users },
  { label: 'Individual Analytics', icon: UserCheck },
  { label: 'Analytics', icon: ChartNoAxesCombined },
  { label: 'Collaboration', icon: Network },
  { label: 'Pull Requests', icon: GitPullRequest },
]

const workspace = [
  { label: 'Team Chat', icon: MessageCircle },
  { label: 'AI Insights', icon: Sparkles },
  { label: 'Reports', icon: FileText },
]

const activity = [
  { initials: 'AK', name: 'Arun Kumar', action: 'merged a pull request', detail: 'Authentication module', time: '12 min ago', color: 'lavender', type: 'Merged' },
  { initials: 'SP', name: 'Sanjay P', action: 'pushed 4 commits to', detail: 'main branch', time: '38 min ago', color: 'mint', type: 'Commit' },
  { initials: 'RK', name: 'Rahul K', action: 'opened a new issue', detail: 'API response optimization', time: '1 hour ago', color: 'peach', type: 'Issue' },
  { initials: 'VM', name: 'Vishnu M', action: 'updated project', detail: 'Documentation & README', time: '2 hours ago', color: 'blue', type: 'Update' },
]

const chartData = [
  { day: 'Mon', commits: 18, reviews: 8 },
  { day: 'Tue', commits: 26, reviews: 12 },
  { day: 'Wed', commits: 21, reviews: 10 },
  { day: 'Thu', commits: 35, reviews: 17 },
  { day: 'Fri', commits: 29, reviews: 14 },
  { day: 'Sat', commits: 42, reviews: 21 },
  { day: 'Sun', commits: 34, reviews: 16 },
]

const initialNotifications: NotificationItem[] = [
  {
    id: 1,
    title: 'Pull request update',
    message: 'Your team has 4 open pull requests waiting for review.',
    time: '12 minutes ago',
    type: 'pull',
    read: false,
  },
  {
    id: 2,
    title: 'New team activity',
    message: 'Sanjay pushed 4 commits to the main branch.',
    time: '38 minutes ago',
    type: 'team',
    read: false,
  },
  {
    id: 3,
    title: 'Project update',
    message: 'Contribution Analyzer project activity was updated.',
    time: '1 hour ago',
    type: 'project',
    read: false,
  },
  {
    id: 4,
    title: 'Welcome to TeamPulse',
    message: 'Your workspace is ready. Start collaborating with your team.',
    time: 'Yesterday',
    type: 'system',
    read: true,
  },
]

function Avatar({
  initials,
  color,
  size = 'normal',
}: {
  initials: string
  color: string
  size?: string
}) {
  return <div className={`avatar ${color} ${size}`}>{initials}</div>
}

/* REPOSITORY MODULE */

function RepositoryModule({
  repositories,
  onConnect,
  onRemove,
}: {
  repositories: Repository[]
  onConnect: (
    url: string,
    visibility: 'Public' | 'Private'
  ) => Promise<string | null>
  onRemove: (id: number) => Promise<void>
}) {
  const [repoUrl, setRepoUrl] = useState('')
  const [visibility, setVisibility] =
    useState<'Public' | 'Private'>('Public')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isConnecting, setIsConnecting] = useState(false)
  const [removingId, setRemovingId] = useState<number | null>(null)

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
  }

  const inputStyle = {
    width: '100%',
    padding: '13px 14px',
    borderRadius: 10,
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text)',
    outline: 'none',
    fontSize: 13,
  } as const

  const handleConnect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setError('')
    setSuccess('')
    setIsConnecting(true)

    try {
      const result = await onConnect(repoUrl.trim(), visibility)

      if (result) {
        setError(result)
        return
      }

      setSuccess('Repository connected and saved successfully.')
      setRepoUrl('')
    } catch {
      setError('Unable to connect. Please try again.')
    } finally {
      setIsConnecting(false)
    }
  }

  const handleRemove = async (repo: Repository) => {
    const confirmed = window.confirm(
      `Remove ${repo.name} from TeamPulse?`
    )

    if (!confirmed) return

    setRemovingId(repo.id)
    setError('')
    setSuccess('')

    try {
      await onRemove(repo.id)
      setSuccess(`${repo.name} was removed successfully.`)
    } catch {
      setError(`Unable to remove ${repo.name}. Please try again.`)
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div style={{
      padding: '30px',
      maxWidth: 1250,
      margin: '0 auto',
      color: 'var(--text)',
    }}>
      <section style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 18,
        marginBottom: 28,
      }}>
        <div>
          <div className="eyebrow">
            <span className="live-dot" />
            GITHUB INTEGRATION
          </div>
          <h1 style={{ margin: '12px 0 7px', fontSize: 30 }}>
            Repositories
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>
            Connect and manage your team's GitHub repositories.
          </p>
        </div>

        <div style={{
          ...cardStyle,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '13px 18px',
        }}>
          <GitBranch size={25} />
          <div>
            <strong style={{ display: 'block', fontSize: 13 }}>
              GitHub workspace
            </strong>
            <span style={{ color: 'var(--muted)', fontSize: 11 }}>
              Repository management
            </span>
          </div>
        </div>
      </section>

      <section style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: 16,
        marginBottom: 25,
      }}>
        <div style={cardStyle}>
          <GitBranch size={20} color="#8879e9" />
          <h2 style={{ fontSize: 27, margin: '14px 0 4px' }}>
            {repositories.length}
          </h2>
          <span style={{ color: 'var(--muted)', fontSize: 12 }}>
            Connected repositories
          </span>
        </div>

        <div style={cardStyle}>
          <Globe size={20} color="#65b99c" />
          <h2 style={{ fontSize: 27, margin: '14px 0 4px' }}>
            {repositories.filter(r => r.visibility === 'Public').length}
          </h2>
          <span style={{ color: 'var(--muted)', fontSize: 12 }}>
            Public repositories
          </span>
        </div>

        <div style={cardStyle}>
          <Lock size={20} color="#e6a36f" />
          <h2 style={{ fontSize: 27, margin: '14px 0 4px' }}>
            {repositories.filter(r => r.visibility === 'Private').length}
          </h2>
          <span style={{ color: 'var(--muted)', fontSize: 12 }}>
            Private repositories
          </span>
        </div>
      </section>

      <section style={{ ...cardStyle, marginBottom: 25 }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          marginBottom: 20,
        }}>
          <div className="metric-icon purple-icon">
            <Plus size={19} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>
              Connect a repository
            </h3>
            <p style={{
              color: 'var(--muted)',
              fontSize: 12,
              marginTop: 5,
            }}>
              Add a GitHub repository to your TeamPulse workspace.
            </p>
          </div>
        </div>

        <form onSubmit={handleConnect}>
          <label style={{
            display: 'block',
            fontSize: 12,
            marginBottom: 8,
            fontWeight: 600,
          }}>
            GitHub repository URL
          </label>

          <div style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
          }}>
            <input
              required
              type="url"
              value={repoUrl}
              disabled={isConnecting}
              onChange={event => {
                setRepoUrl(event.target.value)
                setError('')
                setSuccess('')
              }}
              placeholder="https://github.com/username/repository"
              style={{ ...inputStyle, flex: '1 1 300px' }}
            />

            <button
              className="primary-button"
              type="submit"
              disabled={isConnecting}
            >
              {isConnecting ? (
                <RefreshCw size={17} />
              ) : (
                <GitBranch size={17} />
              )}
              {isConnecting ? 'Connecting...' : 'Connect repository'}
            </button>
          </div>

          <div style={{ marginTop: 20 }}>
            <label style={{
              display: 'block',
              fontSize: 12,
              marginBottom: 10,
              fontWeight: 600,
            }}>
              Repository visibility
            </label>

            <div style={{
              display: 'flex',
              gap: 12,
              flexWrap: 'wrap',
            }}>
              <button
                type="button"
                disabled={isConnecting}
                onClick={() => setVisibility('Public')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '12px 17px',
                  borderRadius: 11,
                  border: `1px solid ${visibility === 'Public' ? '#8879e9' : 'var(--border)'}`,
                  background: visibility === 'Public'
                    ? 'rgba(135,121,233,0.10)'
                    : 'transparent',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
              >
                <Globe size={17} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  Public
                </span>
                {visibility === 'Public' && <Check size={15} />}
              </button>

              <button
                type="button"
                disabled={isConnecting}
                onClick={() => setVisibility('Private')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '12px 17px',
                  borderRadius: 11,
                  border: `1px solid ${visibility === 'Private' ? '#8879e9' : 'var(--border)'}`,
                  background: visibility === 'Private'
                    ? 'rgba(135,121,233,0.10)'
                    : 'transparent',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
              >
                <Lock size={17} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  Private
                </span>
                {visibility === 'Private' && <Check size={15} />}
              </button>
            </div>
          </div>

          {error && (
            <p style={{
              color: '#e66b78',
              fontSize: 12,
              marginTop: 15,
            }}>
              {error}
            </p>
          )}

          {success && (
            <p style={{
              color: '#65b99c',
              fontSize: 12,
              marginTop: 15,
            }}>
              <CheckCircle2
                size={14}
                style={{ display: 'inline', verticalAlign: 'middle' }}
              />{' '}
              {success}
            </p>
          )}
        </form>

        <div style={{
          marginTop: 20,
          padding: 13,
          borderRadius: 10,
          background: 'rgba(135,121,233,0.07)',
          color: 'var(--muted)',
          fontSize: 11,
          lineHeight: 1.6,
        }}>
          <strong style={{ color: 'var(--text)' }}>
            GitHub integration:
          </strong>{' '}
          Public repository details are fetched from GitHub and saved in
          the TeamPulse database. Private repository authorization requires
          GitHub OAuth, which is not enabled yet.
        </div>
      </section>

      <section>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 17,
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18 }}>
              Connected repositories
            </h3>
            <p style={{
              color: 'var(--muted)',
              fontSize: 12,
              marginTop: 5,
            }}>
              Repositories added to this workspace.
            </p>
          </div>

          <span style={{
            fontSize: 11,
            color: 'var(--muted)',
          }}>
            {repositories.length} total
          </span>
        </div>

        {repositories.length > 0 ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
            gap: 16,
          }}>
            {repositories.map(repo => (
              <article key={repo.id} style={cardStyle}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 10,
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 11,
                  }}>
                    <div className="metric-icon purple-icon">
                      <GitBranch size={20} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{
                        display: 'block',
                        fontSize: 14,
                        overflowWrap: 'anywhere',
                      }}>
                        {repo.name}
                      </strong>
                      <span style={{
                        color: 'var(--muted)',
                        fontSize: 11,
                      }}>
                        {repo.owner}
                      </span>
                    </div>
                  </div>

                  <button
                    className="plain-icon"
                    title="Remove repository"
                    disabled={removingId === repo.id}
                    onClick={() => handleRemove(repo)}
                  >
                    {removingId === repo.id
                      ? <RefreshCw size={16} />
                      : <Trash2 size={16} />}
                  </button>
                </div>

                {repo.description && (
                  <p style={{
                    color: 'var(--muted)',
                    fontSize: 11,
                    lineHeight: 1.6,
                    marginTop: 14,
                  }}>
                    {repo.description}
                  </p>
                )}

                <div style={{
                  display: 'flex',
                  gap: 14,
                  flexWrap: 'wrap',
                  marginTop: 14,
                  fontSize: 11,
                  color: 'var(--muted)',
                }}>
                  <span>⭐ {repo.stars.toLocaleString()} Stars</span>
                  <span>⑂ {repo.forks.toLocaleString()} Forks</span>
                  <span>Issues: {repo.openIssues}</span>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 12,
                  fontSize: 11,
                  color: 'var(--muted)',
                  gap: 8,
                  flexWrap: 'wrap',
                }}>
                  <span>Language: {repo.language || 'Not specified'}</span>
                  <span>Branch: {repo.defaultBranch}</span>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 22,
                  flexWrap: 'wrap',
                }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 9px',
                    borderRadius: 20,
                    background: 'rgba(101,185,156,0.12)',
                    color: '#65b99c',
                    fontSize: 10,
                    fontWeight: 700,
                  }}>
                    <CheckCircle2 size={12} />
                    {repo.status}
                  </span>

                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 9px',
                    borderRadius: 20,
                    background: 'var(--chart-grid)',
                    color: 'var(--muted)',
                    fontSize: 10,
                  }}>
                    {repo.visibility === 'Public'
                      ? <Globe size={11} />
                      : <Lock size={11} />}
                    {repo.visibility}
                  </span>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 20,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border)',
                  gap: 8,
                  flexWrap: 'wrap',
                }}>
                  <span style={{
                    color: 'var(--muted)',
                    fontSize: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                  }}>
                    <RefreshCw size={11} />
                    {new Date(repo.lastUpdated).toLocaleDateString()}
                  </span>

                  <a
                    href={repo.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      color: '#8879e9',
                      textDecoration: 'none',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    Open GitHub <ExternalLink size={12} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div style={{
            ...cardStyle,
            textAlign: 'center',
            padding: '48px 20px',
          }}>
            <GitBranch
              size={38}
              color="var(--muted)"
              style={{ margin: '0 auto 14px' }}
            />
            <h3 style={{ fontSize: 16, margin: '0 0 8px' }}>
              No repositories connected
            </h3>
            <p style={{
              color: 'var(--muted)',
              fontSize: 12,
              maxWidth: 370,
              margin: '0 auto',
              lineHeight: 1.6,
            }}>
              Add your first GitHub repository using the form above.
              Your repository workspace will appear here.
            </p>
          </div>
        )}
      </section>
    </div>
  )
}



/* MAIN APP */

function App() {
  const [dark, setDark] = useState(false)
  const [active, setActive] = useState('Overview')
  const [selectedContributor, setSelectedContributor] = useState('')
  const [range, setRange] = useState('7 days')
  const [search, setSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showProjectMenu, setShowProjectMenu] = useState(false)

  const [selectedWorkspace, setSelectedWorkspace] = useState('Team Alpha')

  const [showNewProjectDialog, setShowNewProjectDialog] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectDescription, setNewProjectDescription] = useState('')

  const [projects, setProjects] = useState<Project[]>([
    {
      id: 1,
      name: 'Contribution Analyzer',
      description: 'GitHub team contribution analysis',
      members: 6,
      progress: 78,
    },
    {
      id: 2,
      name: 'Team Workspace UI',
      description: 'Team collaboration workspace',
      members: 4,
      progress: 52,
    },
  ])

  // REPOSITORIES
  const [repositories, setRepositories] = useState<Repository[]>([])
  const [, setIsLoadingRepositories] = useState(true)
  const [metrics, setMetrics] = useState<AnalysisMetrics | null>(null)

  // LOAD SAVED REPOSITORIES FROM DATABASE
  useEffect(() => {
    let isMounted = true

    const loadRepositories = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/repositories`
        )

        const result: RepositoryApiResponse = await response.json()

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || 'Unable to load repositories'
          )
        }

        if (!Array.isArray(result.repositories)) {
          throw new Error('Invalid repository list received from backend.')
        }

        const savedRepositories: Repository[] = result.repositories.map(repo => ({
          ...repo,
          visibility: repo.visibility === 'Private' ? 'Private' : 'Public',
          status: 'Connected',
        }))

        if (isMounted) {
          setRepositories(savedRepositories)
        }
      } catch (error) {
        console.error('Repository loading error:', error)
      } finally {
        if (isMounted) {
          setIsLoadingRepositories(false)
        }
      }
    }

    loadRepositories()

    const loadProjects = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects`)
        const data = await res.json()
        if (isMounted && data.success && Array.isArray(data.projects)) {
          setProjects(data.projects)
        }
      } catch (err) {
        console.error('Projects load error:', err)
      }
    }

    const loadMetrics = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/analysis/metrics`)
        const data = await res.json()
        if (isMounted && data.success && data.metrics) {
          setMetrics(data.metrics)
        }
      } catch (err) {
        console.error('Metrics load error:', err)
      }
    }

    loadProjects()
    loadMetrics()

    return () => {
      isMounted = false
    }
  }, [])

  // NOTIFICATIONS
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications)

  // CONNECT AND SAVE REAL GITHUB REPOSITORY
  const handleConnectRepository = async (
    url: string,
    visibility: 'Public' | 'Private'
  ): Promise<string | null> => {
    try {
      const parsed = new URL(url)

      if (
        parsed.hostname.toLowerCase() !== 'github.com' &&
        parsed.hostname.toLowerCase() !== 'www.github.com'
      ) {
        return 'Please enter a valid GitHub repository URL.'
      }

      const parts = parsed.pathname.split('/').filter(Boolean)

      if (parts.length !== 2) {
        return 'URL format should be https://github.com/owner/repository'
      }

      const owner = parts[0]
      const name = parts[1].replace(/\.git$/i, '')

      if (!owner || !name) {
        return 'Repository owner and name are required.'
      }

      // Private repositories require GitHub OAuth.
      if (visibility === 'Private') {
        return 'Private repository access requires GitHub OAuth. We will enable it in the next step.'
      }

      const normalizedUrl = `https://github.com/${owner}/${name}`

      // Duplicate check before API request.
      if (
        repositories.some(repo =>
          repo.url.toLowerCase() === normalizedUrl.toLowerCase()
        )
      ) {
        return 'This repository has already been added.'
      }

      // STEP 1: Fetch repository details from GitHub through TeamPulse API.
      const githubResponse = await fetch(
        `${API_BASE_URL}/api/github/repository?url=${encodeURIComponent(normalizedUrl)}`
      )

      let githubResult: {
        success?: boolean
        message?: string
        repository?: GitHubRepositoryResponse
      }

      try {
        githubResult = await githubResponse.json()
      } catch {
        return 'Invalid response received from TeamPulse API.'
      }

      if (!githubResponse.ok || !githubResult.success) {
        return githubResult.message || 'Unable to fetch GitHub repository.'
      }

      const data = githubResult.repository

      if (!data) {
        return 'GitHub returned invalid repository information.'
      }

      // STEP 2: Check duplicate using the real GitHub repository ID.
      if (
        repositories.some(repo =>
          repo.id === data.id ||
          repo.url.toLowerCase() === data.url.toLowerCase()
        )
      ) {
        return 'This repository has already been added.'
      }

      // STEP 3: Save repository permanently in SQLite database.
      const saveResponse = await fetch(
        `${API_BASE_URL}/api/repositories`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(data),
        }
      )

      let saveResult: RepositoryApiResponse

      try {
        saveResult = await saveResponse.json()
      } catch {
        return 'Invalid response received while saving the repository.'
      }

      if (!saveResponse.ok || !saveResult.success) {
        if (saveResponse.status === 409) {
          return 'This repository is already saved in TeamPulse.'
        }

        return saveResult.message || 'Unable to save repository in database.'
      }

      if (!saveResult.repository) {
        return 'Repository was saved, but the backend returned invalid data.'
      }

      // STEP 4: Update the frontend using the saved database response.
      const savedRepository: Repository = {
        ...saveResult.repository,
        visibility:
          saveResult.repository.visibility === 'Private' ? 'Private' : 'Public',
        status: 'Connected',
      }

      setRepositories(current => {
        const alreadyExists = current.some(
          repo => repo.id === savedRepository.id
        )

        if (alreadyExists) return current

        return [...current, savedRepository]
      })

      // STEP 5: Add notification.
      setNotifications(current => [
        {
          id: Date.now() + 2,
          title: 'Repository connected',
          message: `${data.fullName} was successfully connected and saved.`,
          time: 'Just now',
          type: 'system',
          read: false,
        },
        ...current,
      ])

      return null
    } catch (error) {
      console.error('Repository connection error:', error)

      return 'Cannot connect to TeamPulse API. Make sure the backend is running on port 4000.'
    }
  }

  // REMOVE REPOSITORY FROM DATABASE
  const handleRemoveRepository = async (id: number): Promise<void> => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/repositories/${id}`,
        {
          method: 'DELETE',
        }
      )

      let result: { success?: boolean; message?: string }

      try {
        result = await response.json()
      } catch {
        throw new Error('Invalid response received from backend.')
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to remove repository from database.'
        )
      }

      // Update UI only after database deletion succeeds.
      const removedRepository = repositories.find(repo => repo.id === id)

      setRepositories(current =>
        current.filter(repo => repo.id !== id)
      )

      if (removedRepository) {
        setNotifications(current => [
          {
            id: Date.now(),
            title: 'Repository removed',
            message: `${removedRepository.name} was removed from TeamPulse.`,
            time: 'Just now',
            type: 'system',
            read: false,
          },
          ...current,
        ])
      }
    } catch (error) {
      console.error('Repository removal error:', error)
      throw error
    }
  }

  const unreadCount = notifications.filter(item => !item.read).length

  const markNotificationAsRead = (id: number) => {
    setNotifications(current =>
      current.map(item =>
        item.id === id ? { ...item, read: true } : item
      )
    )
  }

  const markAllAsRead = () => {
    setNotifications(current =>
      current.map(item => ({ ...item, read: true }))
    )
  }

  const clearNotifications = () => {
    setNotifications([])
  }

  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [commandQuery, setCommandQuery] = useState('')
  const [showGlobalSearch, setShowGlobalSearch] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setShowCommandPalette(true)
        setCommandQuery('')
        setShowGlobalSearch(false)
        setShowNotifications(false)
      }

      if (event.key === 'Escape') {
        setShowCommandPalette(false)
        setShowGlobalSearch(false)
        setShowNewProjectDialog(false)
        setShowNotifications(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const displayActivities = (metrics?.recentActivity && metrics.recentActivity.length > 0)
    ? metrics.recentActivity.map(item => ({
        initials: item.name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'TP',
        name: item.name,
        action: item.action,
        detail: item.detail,
        time: item.time ? (item.time.includes('T') ? new Date(item.time).toLocaleDateString() : item.time) : 'Recent',
        color: item.type === 'Code Review' ? 'mint' : item.type === 'Code' ? 'lavender' : item.type === 'Bug Fix' ? 'peach' : 'blue',
        type: item.type,
      }))
    : activity

  const filteredActivity = displayActivities.filter(item =>
    `${item.name} ${item.action} ${item.detail}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const globalSearchItems = [
    ...navigation.map(item => ({
      label: item.label,
      detail: 'Workspace page',
      category: 'Page',
      target: item.label,
    })),
    ...workspace.map(item => ({
      label: item.label,
      detail: 'Collaboration workspace',
      category: 'Workspace',
      target: item.label,
    })),
    ...projects.map(project => ({
      label: project.name,
      detail: `Project · ${project.members} members`,
      category: 'Project',
      target: 'Repository',
    })),
    ...repositories.map(repo => ({
      label: repo.name,
      detail: `GitHub repository · ${repo.owner}`,
      category: 'Repository',
      target: 'Repository',
    })),
    ...activity.map(item => ({
      label: item.name,
      detail: `${item.action} ${item.detail}`,
      category: 'Contributor',
      target: 'Contributors',
    })),
  ]

  const filteredGlobalSearch = globalSearchItems.filter(item =>
    `${item.label} ${item.detail} ${item.category}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const filteredCommands = [
    ...navigation,
    ...workspace,
    { label: 'Settings', icon: Settings },
  ].filter(item =>
    item.label.toLowerCase().includes(commandQuery.toLowerCase())
  )

  const handleCreateProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const name = newProjectName.trim()
    if (!name) return

    try {
      const response = await fetch(`${API_BASE_URL}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: newProjectDescription.trim() || 'No description added',
          members: 1,
          progress: 0,
        }),
      })
      const data = await response.json()
      if (data.success && data.project) {
        setProjects(current => [data.project, ...current])
      } else {
        const fallbackProject: Project = {
          id: Date.now(),
          name,
          description: newProjectDescription.trim() || 'No description added',
          members: 1,
          progress: 0,
        }
        setProjects(current => [...current, fallbackProject])
      }
    } catch {
      const fallbackProject: Project = {
        id: Date.now(),
        name,
        description: newProjectDescription.trim() || 'No description added',
        members: 1,
        progress: 0,
      }
      setProjects(current => [...current, fallbackProject])
    }

    setNotifications(current => [
      {
        id: Date.now() + 1,
        title: 'New project created',
        message: `${name} has been added to your workspace.`,
        time: 'Just now',
        type: 'project',
        read: false,
      },
      ...current,
    ])

    setNewProjectName('')
    setNewProjectDescription('')
    setShowNewProjectDialog(false)
  }

  return (
    <div className={`app-shell ${dark ? 'dark-theme' : ''}`}>

      {/* SIDEBAR */}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-symbol">
            <Activity size={21} strokeWidth={2.5} />
          </div>

          <div className="brand-name">
            team<span>pulse</span><sup>®</sup>
          </div>

          <button
            className="mobile-close icon-button"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <button
          className="project-selector"
          onClick={() => setShowProjectMenu(!showProjectMenu)}
        >
          <div className="project-icon">
            <FolderGit2 size={18} />
          </div>

          <div className="project-info">
            <strong>{selectedWorkspace}</strong>
            <span>Development workspace</span>
          </div>

          <ChevronDown size={16} />
        </button>

        {showProjectMenu && (
          <div className="project-dropdown">
            <strong>Workspaces</strong>

            {['Team Alpha', 'Team Beta'].map(item => (
              <button
                key={item}
                onClick={() => {
                  setSelectedWorkspace(item)
                  setShowProjectMenu(false)
                }}
              >
                {item}
                {selectedWorkspace === item && <CheckCircle2 size={15} />}
              </button>
            ))}

            <button onClick={() => setShowProjectMenu(false)}>
              Create workspace <Plus size={15} />
            </button>
          </div>
        )}

        <div className="nav-section">
          <div className="nav-heading">WORKSPACE</div>

          {navigation.map(item => {
            const Icon = item.icon

            return (
              <button
                key={item.label}
                className={`nav-link ${active === item.label ? 'active' : ''}`}
                onClick={() => {
                  setActive(item.label)
                  setSidebarOpen(false)
                }}
              >
                <Icon size={18} />
                <span>{item.label}</span>

                {item.label === 'Pull Requests' && (
                  <span className="nav-count">4</span>
                )}
              </button>
            )
          })}
        </div>

        <div className="nav-section">
          <div className="nav-heading">COLLABORATION</div>

          {workspace.map(item => {
            const Icon = item.icon

            return (
              <button
                key={item.label}
                className={`nav-link ${active === item.label ? 'active' : ''}`}
                onClick={() => {
                  setActive(item.label)
                  setSidebarOpen(false)
                }}
              >
                <Icon size={18} />
                <span>{item.label}</span>

                {item.label === 'Team Chat' && (
                                    <span className="unread-dot" />
                )}
              </button>
            )
          })}
        </div>

        <div className="sidebar-bottom">
          <div className="usage-card">
            <div className="usage-top">
              <Zap size={16} />
              <strong>Workspace activity</strong>
            </div>

            <p>Your team is making great progress.</p>

            <div className="usage-progress">
              <span />
            </div>

            <span className="usage-caption">
              Weekly activity · 78%
            </span>
          </div>

          <button
            className={`nav-link ${active === 'Settings' ? 'active' : ''}`}
            onClick={() => setActive('Settings')}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>

          <div className="sidebar-profile">
            <Avatar initials="AK" color="lavender" />

            <div className="profile-info">
              <strong>Asai Kumaran</strong>
              <span>Workspace Admin</span>
            </div>

            <MoreHorizontal size={19} />
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* MAIN AREA */}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu icon-button"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={21} />
            </button>

            <div className="breadcrumb">
              Workspace <span>/</span> <strong>{active}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            {/* GLOBAL SEARCH */}
            <div className="search-box" style={{ position: 'relative' }}>
              <Search size={17} />

              <input
                placeholder="Search anything..."
                value={search}
                onFocus={() => setShowGlobalSearch(true)}
                onChange={event => {
                  setSearch(event.target.value)
                  setShowGlobalSearch(true)
                }}
              />

              <kbd><Command size={11} /> K</kbd>

              {showGlobalSearch && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 12px)',
                    left: 0,
                    right: 0,
                    minWidth: 300,
                    maxHeight: 380,
                    overflowY: 'auto',
                    zIndex: 999,
                    padding: 12,
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 16,
                    boxShadow: '0 18px 45px rgba(0,0,0,0.15)',
                  }}
                >
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}>
                    <strong style={{ fontSize: 12 }}>SEARCH RESULTS</strong>

                    <button
                      className="plain-icon"
                      onClick={() => {
                        setShowGlobalSearch(false)
                        setSearch('')
                      }}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {filteredGlobalSearch.length > 0 ? (
                    filteredGlobalSearch.map((item, index) => (
                      <button
                        key={`${item.category}-${item.label}-${index}`}
                        onClick={() => {
                          setActive(item.target)
                          setShowGlobalSearch(false)
                          setSearch('')
                          setSidebarOpen(false)
                        }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 4,
                          padding: '11px 10px',
                          border: 'none',
                          borderRadius: 10,
                          background: 'transparent',
                          color: 'var(--text)',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          width: '100%',
                          gap: 8,
                        }}>
                          <strong style={{ fontSize: 13 }}>
                            {item.label}
                          </strong>
                          <span style={{
                            fontSize: 10,
                            color: 'var(--muted)',
                          }}>
                            {item.category}
                          </span>
                        </div>

                        <span style={{
                          fontSize: 11,
                          color: 'var(--muted)',
                        }}>
                          {item.detail}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p style={{
                      textAlign: 'center',
                      color: 'var(--muted)',
                      padding: 20,
                      fontSize: 13,
                    }}>
                      No results found.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* THEME */}
            <button
              className="icon-button theme-button"
              aria-label="Toggle theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            {/* NOTIFICATIONS */}
            <div className="notification-wrap" style={{ position: 'relative' }}>
              <button
                className="icon-button notification-button"
                aria-label="Notifications"
                onClick={() => {
                  setShowNotifications(!showNotifications)
                  setShowGlobalSearch(false)
                }}
              >
                <Bell size={19} />
                {unreadCount > 0 && (
                  <span className="notification-dot" />
                )}
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute',
                    top: -5,
                    right: -6,
                    minWidth: 17,
                    height: 17,
                    padding: '0 4px',
                    borderRadius: 20,
                    background: '#e66b78',
                    color: '#fff',
                    fontSize: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                  }}>
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div
                  className="notification-popover"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 14px)',
                    right: 0,
                    width: 350,
                    maxWidth: 'calc(100vw - 30px)',
                    maxHeight: 460,
                    overflowY: 'auto',
                    zIndex: 1000,
                    padding: 16,
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                    borderRadius: 16,
                    boxShadow: '0 18px 45px rgba(0,0,0,0.16)',
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 14,
                  }}>
                    <div>
                      <strong style={{ fontSize: 16 }}>Notifications</strong>
                      <p style={{
                        margin: '4px 0 0',
                        fontSize: 11,
                        color: 'var(--muted)',
                      }}>
                        {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
                      </p>
                    </div>

                    <button
                      className="plain-icon"
                      aria-label="Close notifications"
                      onClick={() => setShowNotifications(false)}
                    >
                      <X size={17} />
                    </button>
                  </div>

                  {notifications.length > 0 ? (
                    <>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllAsRead}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            border: 'none',
                            background: 'transparent',
                            color: '#8879e9',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: '5px 0 12px',
                          }}
                        >
                          <CheckCheck size={15} />
                          Mark all as read
                        </button>
                      )}

                      {notifications.map(item => (
                        <button
                          key={item.id}
                          onClick={() => markNotificationAsRead(item.id)}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 10,
                            padding: 12,
                            marginBottom: 7,
                            textAlign: 'left',
                            border: '1px solid var(--border)',
                            borderRadius: 12,
                            background: item.read
                              ? 'transparent'
                              : 'rgba(135, 120, 236, 0.09)',
                            color: 'var(--text)',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{
                            width: 9,
                            height: 9,
                            flexShrink: 0,
                            borderRadius: '50%',
                            marginTop: 5,
                            background: item.read ? 'var(--border)' : '#8879e9',
                          }} />

                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}>
                              <strong style={{ fontSize: 12 }}>
                                {item.title}
                              </strong>
                              {!item.read && (
                                <span style={{
                                  color: '#8879e9',
                                  fontSize: 10,
                                  fontWeight: 700,
                                }}>
                                  NEW
                                </span>
                              )}
                            </span>

                            <span style={{
                              display: 'block',
                              marginTop: 5,
                              fontSize: 11,
                              lineHeight: 1.5,
                              color: 'var(--muted)',
                            }}>
                              {item.message}
                            </span>

                            <span style={{
                              display: 'block',
                              marginTop: 7,
                              fontSize: 10,
                              color: 'var(--muted)',
                            }}>
                              {item.time}
                            </span>
                          </span>

                          {item.read && (
                            <Check size={14} color="#83cdb5" />
                          )}
                        </button>
                      ))}

                      <button
                        onClick={clearNotifications}
                        style={{
                          width: '100%',
                          marginTop: 8,
                          padding: 9,
                          border: '1px solid var(--border)',
                          borderRadius: 9,
                          background: 'transparent',
                          color: 'var(--muted)',
                          fontSize: 11,
                          cursor: 'pointer',
                        }}
                      >
                        Clear all notifications
                      </button>
                    </>
                  ) : (
                    <div style={{
                      padding: '30px 12px',
                      textAlign: 'center',
                    }}>
                      <CheckCircle2
                        size={30}
                        color="#83cdb5"
                        style={{ margin: '0 auto 10px' }}
                      />
                      <strong style={{ display: 'block', fontSize: 13 }}>
                        You're all caught up!
                      </strong>
                      <p style={{
                        color: 'var(--muted)',
                        fontSize: 11,
                        marginTop: 6,
                      }}>
                        No notifications to show.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
                        <div className="topbar-avatar">
              <Avatar initials="AK" color="lavender" />
            </div>
          </div>
        </header>

        {/* DASHBOARD */}
        {active === 'Overview' ? (
          <div className="dashboard-content">
            <section className="welcome-section">
              <div>
                <div className="eyebrow">
                  <span className="live-dot" />
                  YOUR WORKSPACE AT A GLANCE
                </div>

                <h1>
                  Good evening, Asai <span className="wave">✦</span>
                </h1>

                <p>Here's what's happening with your team today.</p>
              </div>

              <div className="welcome-actions">
                <button
                  className="secondary-button"
                  onClick={() => setRange('30 days')}
                >
                  <CalendarDays size={16} />
                  Last 30 days
                  <ChevronDown size={15} />
                </button>

                <button
                  className="primary-button"
                  onClick={() => setShowNewProjectDialog(true)}
                >
                  <Plus size={17} />
                  New project
                </button>
              </div>
            </section>

            <section className="hero-banner">
              <div className="hero-copy">
                <div className="hero-label">
                  <Sparkles size={15} />
                  TEAM INTELLIGENCE
                </div>

                <h2>
                  Run your work with<br />
                  <span>AI clarity.</span>
                </h2>

                <p>
                  See the bigger picture. Understand every contribution.
                  <br className="desktop-break" />
                  Help your team do its best work.
                </p>

                <button
                  className="hero-button"
                  onClick={() => setActive('AI Insights')}
                >
                  Explore team insights <ArrowUpRight size={16} />
                </button>
              </div>

              <div className="hero-art" aria-hidden="true">
                <div className="orbit orbit-one" />
                <div className="orbit orbit-two" />

                <div className="hero-orb">
                  <Activity size={54} />
                </div>

                <div className="floating-stat floating-stat-one">
                  <span className="float-icon"><GitBranch size={15} /></span>
                  <strong>{metrics ? metrics.totalContributions : 0}</strong>
                  <small>Contributions</small>
                </div>

                <div className="floating-stat floating-stat-two">
                  <span className="float-icon mint-float"><Users size={15} /></span>
                  <strong>{metrics ? String(metrics.contributorsCount).padStart(2, '0') : '00'}</strong>
                  <small>Team members</small>
                </div>

                <div className="floating-stat floating-stat-three">
                  <span className="float-icon peach-float"><Zap size={15} /></span>
                  <strong>{metrics?.balanceScore == null ? 'N/A' : `${metrics.balanceScore}%`}</strong>
                  <small>Contribution distribution</small>
                </div>
              </div>

              <div className="hero-decoration" />
            </section>

            <section className="metrics-grid">
              <article className="metric-card">
                <div className="metric-top">
                  <span>Total contributions</span>
                  <div className="metric-icon purple-icon"><GitBranch size={18} /></div>
                </div>
                <div className="metric-value">
                  {metrics ? metrics.totalContributions.toLocaleString() : '0'}
                  <span className="metric-change positive"><ArrowUpRight size={14} /> Synced</span>
                </div>
                <div className="metric-foot">Verified team contributions</div>
                <div className="mini-bars">
                  {[35, 55, 42, 75, 50, 85, 65, 95, 70, 82, 60, 100].map((v, i) => (
                    <i key={i} style={{ height: `${v}%` }} />
                  ))}
                </div>
              </article>

              <article className="metric-card">
                <div className="metric-top">
                  <span>Active contributors</span>
                  <div className="metric-icon mint-icon"><Users size={18} /></div>
                </div>
                <div className="metric-value">
                  {metrics ? String(metrics.contributorsCount).padStart(2, '0') : '00'}
                  <span className="metric-change positive"><ArrowUpRight size={14} /> Active</span>
                </div>
                <div className="metric-foot">Across all active projects</div>
                <div className="avatar-stack">
                  {metrics && metrics.members.length > 0 ? (
                    metrics.members.slice(0, 4).map((m, i) => (
                      <Avatar
                        key={m.name}
                        initials={m.name.slice(0, 2).toUpperCase()}
                        color={i % 4 === 0 ? 'lavender' : i % 4 === 1 ? 'mint' : i % 4 === 2 ? 'peach' : 'blue'}
                        size="small"
                      />
                    ))
                  ) : (
                    <>
                      <Avatar initials="TP" color="lavender" size="small" />
                    </>
                  )}
                  {metrics && metrics.members.length > 4 ? <span>+{metrics.members.length - 4}</span> : null}
                </div>
              </article>

              <article className="metric-card">
                <div className="metric-top">
                  <span>Code reviews & PRs</span>
                  <div className="metric-icon peach-icon"><GitPullRequest size={18} /></div>
                </div>
                <div className="metric-value">
                  {metrics ? (metrics.typeBreakdown['Code Review'] || 0) : 0}
                  <span className="metric-change positive"><ArrowUpRight size={14} /> Review</span>
                </div>
                <div className="metric-foot">{metrics ? `${metrics.typeBreakdown['Code Review'] || 0} reviews & PRs tracked` : 'Pull requests in repo'}</div>
                <div className="status-track"><span /><span /><span /></div>
              </article>

              <article className="metric-card">
                <div className="metric-top">
                  <span>Collaboration score</span>
                  <div className="metric-icon blue-icon"><Network size={18} /></div>
                </div>
                <div className="metric-value">
                  {metrics?.collaborationScore ?? 'N/A'}
                  {metrics?.collaborationScore != null && <span className="metric-unit">/100</span>}
                </div>
                <div className="metric-foot">Unavailable until collaboration can be reliably assessed</div>
              </article>
            </section>

            <section className="analytics-grid">
              <article className="panel contribution-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Contribution activity</h3>
                    <p>Track your team's development momentum.</p>
                  </div>

                  <div className="range-tabs">
                    {['7 days', '30 days', '90 days'].map(v => (
                      <button
                        key={v}
                        className={range === v ? 'selected' : ''}
                        onClick={() => setRange(v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="chart-legend">
                  <span><i className="legend-commit" /> Contributions</span>
                  <span><i className="legend-review" /> Reviews</span>
                </div>

                <div className="activity-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
                      <defs>
                        <linearGradient id="contributionGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#8778ec" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#8778ec" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="reviewGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#83cdb5" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#83cdb5" stopOpacity={0} />
                        </linearGradient>
                      </defs>

                      <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--chart-grid)" />
                      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                      <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }} />
                      <Area type="monotone" dataKey="commits" name="Contributions" stroke="#8778ec" strokeWidth={2.5} fill="url(#contributionGradient)" />
                      <Area type="monotone" dataKey="reviews" name="Reviews" stroke="#83cdb5" strokeWidth={2.2} fill="url(#reviewGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="chart-footer">
                  <span><Activity size={14} /> Updated just now</span>
                  <span>Showing {range} activity</span>
                </div>
              </article>

              <article className="panel project-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Project overview</h3>
                    <p>Your workspace projects.</p>
                  </div>
                  <button className="plain-icon"><MoreHorizontal size={20} /></button>
                </div>

                {projects.length > 0 ? (
                  projects.map((project, index) => (
                    <div key={project.id}>
                      <div className={`project-item ${index > 0 ? 'second-project' : ''}`}>
                        <div className={`project-mark ${index % 2 === 0 ? 'purple-mark' : 'mint-mark'}`}>
                          <FolderGit2 size={19} />
                        </div>

                        <div className="project-details">
                          <strong title={project.description}>{project.name}</strong>
                          <span>
                            <span className="project-status" />
                            Active · {project.members} members
                          </span>
                        </div>

                        <strong className="project-percent">{project.progress}%</strong>
                      </div>

                      <div className={`project-progress ${index % 2 === 1 ? 'mint-progress' : ''}`}>
                        <span style={{ width: `${project.progress}%` }} />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="empty-search">
                    No projects yet. Create your first project.
                  </p>
                )}

                <button
                  className="view-projects"
                  onClick={() => setActive('Repository')}
                >
                  View all projects <ArrowUpRight size={15} />
                </button>
              </article>
            </section>

            <section className="lower-grid">
              <article className="panel activity-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Recent activity</h3>
                    <p>Latest updates from your team.</p>
                  </div>
                  <button
                    className="text-action"
                    onClick={() => setActive('Repository')}
                  >
                    View all <ArrowUpRight size={14} />
                  </button>
                </div>

                <div className="activity-list">
                  {filteredActivity.length ? (
                    filteredActivity.map(item => (
                      <div className="activity-row" key={item.name}>
                        <Avatar initials={item.initials} color={item.color} />
                        <div className="activity-description">
                          <strong>{item.name}</strong>
                          <p>{item.action} <b>{item.detail}</b></p>
                        </div>
                        <div className="activity-time">
                          <span>{item.time}</span>
                          <small><Clock3 size={11} /> {item.type}</small>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty-search">
                      No matching activity found.
                    </div>
                  )}
                </div>
              </article>

              <article className="panel contributors-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Top contributors</h3>
                    <p>Team contribution leaderboard.</p>
                  </div>
                  <button className="plain-icon">
                    <MoreHorizontal size={20} />
                  </button>
                </div>

                <div className="contributors-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={metrics?.members?.length
                        ? metrics.members.slice(0, 4).map(m => ({
                            name: m.name.split(' ')[0],
                            contributions: m.totalContributions
                          }))
                        : []
                      }
                      layout="vertical"
                      margin={{ top: 0, right: 15, left: 0, bottom: 0 }}
                    >
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} width={53} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                      <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                      <Bar dataKey="contributions" fill="#8a7bea" radius={[0, 6, 6, 0]} barSize={13} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <button
                  className="view-projects"
                  onClick={() => setActive('Contributors')}
                >
                  Explore contributors <ArrowUpRight size={15} />
                </button>
              </article>
            </section>

            <footer className="dashboard-footer">
              <span>© 2026 TeamPulse. Built for better teamwork.</span>
              <span><span className="footer-status" /> All systems operational</span>
            </footer>
          </div>
        ) : active === 'Repository' ? (
          <RepositoryModule
            repositories={repositories}
            onConnect={handleConnectRepository}
            onRemove={handleRemoveRepository}
          />
        ) : active === 'Contributors' ? (
          <ContributorsModule
            repositories={repositories}
            onNavigateToIndividual={(username) => { setSelectedContributor(username); setActive('Individual Analytics') }}
          />
        ) : active === 'Individual Analytics' ? (
          <IndividualAnalyticsModule initialUsername={selectedContributor} />
        ) : active === 'AI Insights' ? (
          <AIInsightsModule
            repositories={repositories}
            onNavigateToSettings={() => setActive('Settings')}
          />
        ) : active === 'Analytics' ? (
          <AnalyticsModule repositories={repositories} />
        ) : active === 'Collaboration' ? (
          <CollaborationModule repositories={repositories} />
        ) : active === 'Pull Requests' ? (
          <PullRequestsModule repositories={repositories} />
        ) : active === 'Reports' ? (
          <ReportsModule repositories={repositories} />
        ) : active === 'Team Chat' ? (
          <TeamChatModule />
        ) : active === 'Settings' ? (
          <SettingsModule />
        ) : (
          <div className="module-placeholder">
            <div className="placeholder-icon"><Sparkles size={27} /></div>
            <span className="eyebrow">TEAM PULSE WORKSPACE</span>
            <h1>{active}</h1>
            <p>
              This module is part of the TeamPulse product roadmap.
              We'll connect its real functionality in the upcoming
              development milestones.
            </p>
            <button
              className="primary-button"
              onClick={() => setActive('Overview')}
            >
              Back to overview
            </button>
          </div>
        )}
      </main>

            {/* NEW PROJECT DIALOG */}
      {showNewProjectDialog && (
        <div
          onClick={() => setShowNewProjectDialog(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(15, 18, 30, 0.55)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <div
            onClick={event => event.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              padding: 26,
              borderRadius: 20,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              boxShadow: '0 24px 80px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 22,
            }}>
              <div>
                <h2 style={{ margin: 0, color: 'var(--text)' }}>
                  Create new project
                </h2>
                <p style={{
                  color: 'var(--muted)',
                  fontSize: 13,
                }}>
                  Start a new team project.
                </p>
              </div>

              <button
                className="icon-button"
                type="button"
                onClick={() => setShowNewProjectDialog(false)}
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleCreateProject}>
              <label style={{ color: 'var(--text)', fontSize: 13 }}>
                Project name *
              </label>
              <input
                required
                autoFocus
                value={newProjectName}
                onChange={event => setNewProjectName(event.target.value)}
                placeholder="Enter project name"
                style={{
                  width: '100%',
                  padding: 13,
                  marginTop: 8,
                  marginBottom: 18,
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  outline: 'none',
                }}
              />

              <label style={{ color: 'var(--text)', fontSize: 13 }}>
                About project
              </label>
              <textarea
                value={newProjectDescription}
                onChange={event => setNewProjectDescription(event.target.value)}
                placeholder="What is this project about?"
                rows={4}
                style={{
                  width: '100%',
                  padding: 13,
                  marginTop: 8,
                  marginBottom: 22,
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  outline: 'none',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                }}
              />

              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
              }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setShowNewProjectDialog(false)
                    setNewProjectName('')
                    setNewProjectDescription('')
                  }}
                >
                  Cancel
                </button>

                <button type="submit" className="primary-button">
                  <Plus size={16} />
                  Create project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMMAND PALETTE */}
      {showCommandPalette && (
        <div
          onClick={() => setShowCommandPalette(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 18, 30, 0.55)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            padding: '15vh 20px 20px',
          }}
        >
          <div
            onClick={event => event.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 520,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 18,
              padding: 18,
              boxShadow: '0 24px 80px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}>
              <Search size={19} />

              <input
                autoFocus
                value={commandQuery}
                onChange={event => setCommandQuery(event.target.value)}
                placeholder="Search pages..."
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: 'var(--text)',
                  fontSize: 15,
                  padding: 10,
                }}
              />

              <button
                className="icon-button"
                onClick={() => setShowCommandPalette(false)}
                aria-label="Close command palette"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{
              borderTop: '1px solid var(--border)',
              marginTop: 12,
              paddingTop: 12,
            }}>
              <p style={{
                fontSize: 11,
                color: 'var(--muted)',
                letterSpacing: 1,
                margin: '4px 8px 10px',
              }}>
                NAVIGATE TO
              </p>

              {filteredCommands.length > 0 ? (
                filteredCommands.map(item => {
                  const Icon = item.icon

                  return (
                    <button
                      key={item.label}
                      onClick={() => {
                        setActive(item.label)
                        setSidebarOpen(false)
                        setShowCommandPalette(false)
                      }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '12px 10px',
                        border: 'none',
                        borderRadius: 10,
                        background: 'transparent',
                        color: 'var(--text)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                      <span style={{
                        marginLeft: 'auto',
                        color: 'var(--muted)',
                        fontSize: 11,
                      }}>
                        Open
                      </span>
                    </button>
                  )
                })
              ) : (
                <p style={{
                  color: 'var(--muted)',
                  textAlign: 'center',
                  padding: 18,
                }}>
                  No matching pages found.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App