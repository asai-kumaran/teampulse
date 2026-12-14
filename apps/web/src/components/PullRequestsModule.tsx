import { useEffect, useState } from 'react'
import {
  GitPullRequest, AlertCircle, ExternalLink, CheckCircle2, Clock,
  GitMerge, RefreshCw, MessageSquare
} from 'lucide-react'
import type { GitHubPullRequest, GitHubIssue, Repository } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function PullRequestsModule({
  repositories
}: {
  repositories: Repository[]
}) {
  const [selectedRepo, setSelectedRepo] = useState<string>(
    repositories[0] ? `${repositories[0].owner}/${repositories[0].name}` : ''
  )
  const [activeTab, setActiveTab] = useState<'pulls' | 'issues'>('pulls')
  const [pullFilter, setPullFilter] = useState<'all' | 'open' | 'merged' | 'closed'>('all')
  const [issueFilter, setIssueFilter] = useState<'all' | 'open' | 'closed'>('all')

  const [pulls, setPulls] = useState<GitHubPullRequest[]>([])
  const [issues, setIssues] = useState<GitHubIssue[]>([])
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
    boxShadow: 'var(--shadow)',
  } as const

  const loadData = async (repoKey: string) => {
    if (!repoKey) return
    setLoading(true)
    setError('')

    try {
      // First try local persisted database endpoint
      const [prRes, issRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/pulls?repository=${encodeURIComponent(repoKey)}`),
        fetch(`${API_BASE_URL}/api/issues?repository=${encodeURIComponent(repoKey)}`)
      ])

      const prData = await prRes.json()
      const issData = await issRes.json()

      let fetchedPulls = prData.success && Array.isArray(prData.pulls) ? prData.pulls : []
      let fetchedIssues = issData.success && Array.isArray(issData.issues) ? issData.issues : []

      // If local database had 0, try fetching live from GitHub endpoint
      if (fetchedPulls.length === 0 && fetchedIssues.length === 0) {
        const [owner, repo] = repoKey.split('/')
        if (owner && repo) {
          try {
            const [ghPrRes, ghIssRes] = await Promise.all([
              fetch(`${API_BASE_URL}/api/github/pulls?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`),
              fetch(`${API_BASE_URL}/api/github/issues?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`)
            ])
            const ghPrData = await ghPrRes.json()
            const ghIssData = await ghIssRes.json()
            if (ghPrData.success && Array.isArray(ghPrData.pulls)) {
              fetchedPulls = ghPrData.pulls
            }
            if (ghIssData.success && Array.isArray(ghIssData.issues)) {
              fetchedIssues = ghIssData.issues
            }
          } catch {
            // Live fetch optional fallback
          }
        }
      }

      setPulls(fetchedPulls)
      setIssues(fetchedIssues)
    } catch (err) {
      console.error('Fetch PRs/Issues error:', err)
      setError(err instanceof Error ? err.message : 'Unable to load pull requests and issues')
      setPulls([])
      setIssues([])
    } finally {
      setLoading(false)
    }
  }

  const handleSyncRepo = async () => {
    if (!selectedRepo) return
    setSyncing(true)
    setError('')

    try {
      const res = await fetch(`${API_BASE_URL}/api/repositories/${encodeURIComponent(selectedRepo)}/sync`, {
        method: 'POST'
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Sync failed')
      }
      await loadData(selectedRepo)
    } catch (err) {
      console.error('Sync error:', err)
      setError(err instanceof Error ? err.message : 'Failed to sync repository data')
    } finally {
      setSyncing(false)
    }
  }

  useEffect(() => {
    if (selectedRepo) {
      loadData(selectedRepo)
    } else if (repositories.length > 0) {
      const first = `${repositories[0].owner}/${repositories[0].name}`
      setSelectedRepo(first)
      loadData(first)
    }
  }, [selectedRepo, repositories.length])

  // Pull calculations
  const openPulls = pulls.filter(p => p.state === 'open')
  const mergedPulls = pulls.filter(p => p.state === 'merged' || Boolean(p.mergedAt))
  const closedPulls = pulls.filter(p => p.state === 'closed' && !p.mergedAt)

  const filteredPulls = pulls.filter(p => {
    if (pullFilter === 'open') return p.state === 'open'
    if (pullFilter === 'merged') return p.state === 'merged' || Boolean(p.mergedAt)
    if (pullFilter === 'closed') return p.state === 'closed' && !p.mergedAt
    return true
  })

  // Issue calculations
  const openIssues = issues.filter(i => i.state === 'open')
  const closedIssues = issues.filter(i => i.state === 'closed')

  const filteredIssues = issues.filter(i => {
    if (issueFilter === 'open') return i.state === 'open'
    if (issueFilter === 'closed') return i.state === 'closed'
    return true
  })

  return (
    <div style={{ padding: 30, maxWidth: 1350, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER */}
      <section style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 18,
        marginBottom: 26,
      }}>
        <div>
          <div className="eyebrow">
            <span className="live-dot" />
            CODE REVIEW & ISSUE TRACKING
          </div>
          <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Pull Requests & Issues</h1>
          <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
            Track code review velocity, feature branches, pull request status, and issue resolution across connected repositories.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <select
            value={selectedRepo}
            onChange={e => setSelectedRepo(e.target.value)}
            disabled={loading || syncing || repositories.length === 0}
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: 12,
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            {repositories.length === 0 && <option value="">No repositories connected</option>}
            {repositories.map(r => (
              <option key={r.id} value={`${r.owner}/${r.name}`}>
                {r.owner}/{r.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="secondary-button"
            disabled={loading || syncing || !selectedRepo}
            onClick={handleSyncRepo}
            style={{ padding: '9px 14px', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            <span>{syncing ? 'Syncing...' : 'Sync'}</span>
          </button>
        </div>
      </section>

      {error && (
        <div style={{
          padding: 14,
          borderRadius: 12,
          background: 'rgba(230,107,120,0.12)',
          border: '1px solid #e66b78',
          color: '#e66b78',
          fontSize: 13,
          marginBottom: 20,
        }}>
          {error}
        </div>
      )}

      {/* STAT CARDS */}
      <section style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 16,
        marginBottom: 24,
      }}>
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL PULL REQUESTS</span>
            <div className="metric-icon purple-icon"><GitPullRequest size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>{pulls.length}</h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Synced records</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>MERGED PULL REQUESTS</span>
            <div className="metric-icon mint-icon"><GitMerge size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800, color: '#65b99c' }}>
            {mergedPulls.length}
          </h2>
          <span style={{ fontSize: 11, color: '#65b99c' }}>Code integrated</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>OPEN ISSUES</span>
            <div className="metric-icon peach-icon"><AlertCircle size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800, color: '#e6a36f' }}>
            {openIssues.length}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Pending tasks</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CLOSED ISSUES</span>
            <div className="metric-icon blue-icon"><CheckCircle2 size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {closedIssues.length}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Resolved issues</span>
        </div>
      </section>

      {/* TABS (PULL REQUESTS vs ISSUES) */}
      <div style={{
        display: 'flex',
        gap: 12,
        marginBottom: 18,
        borderBottom: '1px solid var(--border)',
        paddingBottom: 10,
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('pulls')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'pulls' ? 'rgba(136,121,233,0.15)' : 'transparent',
            color: activeTab === 'pulls' ? '#8879e9' : 'var(--muted)',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <GitPullRequest size={16} />
          Pull Requests ({pulls.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('issues')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'issues' ? 'rgba(136,121,233,0.15)' : 'transparent',
            color: activeTab === 'issues' ? '#8879e9' : 'var(--muted)',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertCircle size={16} />
          Issues ({issues.length})
        </button>
      </div>

      {/* FILTER BUTTONS & LIST */}
      {activeTab === 'pulls' ? (
        <section style={cardStyle}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 20,
          }}>
            <h3 style={{ margin: 0, fontSize: 17 }}>Pull Requests in {selectedRepo}</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['all', 'open', 'merged', 'closed'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPullFilter(tab)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: pullFilter === tab ? 'var(--text)' : 'transparent',
                    color: pullFilter === tab ? 'var(--surface)' : 'var(--text)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                  }}
                >
                  {tab === 'all' ? `All (${pulls.length})` :
                   tab === 'open' ? `Open (${openPulls.length})` :
                   tab === 'merged' ? `Merged (${mergedPulls.length})` :
                   `Closed (${closedPulls.length})`}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading pull requests...</p>
          ) : filteredPulls.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 10px', color: 'var(--muted)' }}>
              <GitPullRequest size={32} style={{ margin: '0 auto 10px' }} />
              <strong>No pull requests found</strong>
              <p style={{ fontSize: 12, margin: '6px 0 0' }}>
                {pulls.length === 0
                  ? 'Click "Sync" above to pull recent pull requests from GitHub.'
                  : `No pull requests currently match the "${pullFilter}" filter.`}
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {filteredPulls.map(pr => (
                <article
                  key={pr.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 14,
                    padding: 16,
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 260, flex: 1 }}>
                    <div style={{ marginTop: 2 }}>
                      {pr.state === 'merged' || pr.mergedAt ? (
                        <GitMerge size={18} color="#65b99c" />
                      ) : pr.state === 'open' ? (
                        <GitPullRequest size={18} color="#8879e9" />
                      ) : (
                        <Clock size={18} color="#e66b78" />
                      )}
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14 }}>{pr.title}</strong>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: 12,
                          fontSize: 10,
                          fontWeight: 700,
                          background: (pr.state === 'merged' || pr.mergedAt) ? 'rgba(101,185,156,0.14)' : pr.state === 'open' ? 'rgba(136,121,233,0.14)' : 'rgba(230,107,120,0.14)',
                          color: (pr.state === 'merged' || pr.mergedAt) ? '#65b99c' : pr.state === 'open' ? '#8879e9' : '#e66b78',
                          textTransform: 'uppercase'
                        }}>
                          {pr.state === 'merged' || pr.mergedAt ? 'Merged' : pr.state}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, fontSize: 12, color: 'var(--muted)', flexWrap: 'wrap' }}>
                        <span>#{pr.number}</span>
                        <span>Opened by <strong>{pr.user}</strong></span>
                        <span>{new Date(pr.createdAt).toLocaleDateString()}</span>
                        {pr.mergedAt && <span>· Merged {new Date(pr.mergedAt).toLocaleDateString()}</span>}
                      </div>
                    </div>
                  </div>

                  {pr.url && (
                    <a
                      href={pr.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 12,
                        color: '#8879e9',
                        textDecoration: 'none',
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    >
                      View on GitHub <ExternalLink size={12} />
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section style={cardStyle}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 20,
          }}>
            <h3 style={{ margin: 0, fontSize: 17 }}>Issues in {selectedRepo}</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['all', 'open', 'closed'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setIssueFilter(tab)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: issueFilter === tab ? 'var(--text)' : 'transparent',
                    color: issueFilter === tab ? 'var(--surface)' : 'var(--text)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                  }}
                >
                  {tab === 'all' ? `All (${issues.length})` :
                   tab === 'open' ? `Open (${openIssues.length})` :
                   `Closed (${closedIssues.length})`}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading issues...</p>
          ) : filteredIssues.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 10px', color: 'var(--muted)' }}>
              <AlertCircle size={32} style={{ margin: '0 auto 10px' }} />
              <strong>No issues found</strong>
              <p style={{ fontSize: 12, margin: '6px 0 0' }}>
                {issues.length === 0
                  ? 'Click "Sync" above to fetch issues from GitHub.'
                  : `No issues currently match the "${issueFilter}" filter.`}
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {filteredIssues.map(iss => (
                <article
                  key={iss.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 14,
                    padding: 16,
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 260, flex: 1 }}>
                    <div style={{ marginTop: 2 }}>
                      {iss.state === 'open' ? (
                        <AlertCircle size={18} color="#e6a36f" />
                      ) : (
                        <CheckCircle2 size={18} color="#65b99c" />
                      )}
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14 }}>{iss.title}</strong>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: 12,
                          fontSize: 10,
                          fontWeight: 700,
                          background: iss.state === 'open' ? 'rgba(230,163,111,0.14)' : 'rgba(101,185,156,0.14)',
                          color: iss.state === 'open' ? '#e6a36f' : '#65b99c',
                          textTransform: 'uppercase'
                        }}>
                          {iss.state}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, fontSize: 12, color: 'var(--muted)', flexWrap: 'wrap' }}>
                        <span>#{iss.number}</span>
                        <span>Opened by <strong>{iss.user}</strong></span>
                        <span>{new Date(iss.createdAt).toLocaleDateString()}</span>
                        {iss.comments !== undefined && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <MessageSquare size={11} /> {iss.comments} comments
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {iss.url && (
                    <a
                      href={iss.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 12,
                        color: '#8879e9',
                        textDecoration: 'none',
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    >
                      View on GitHub <ExternalLink size={12} />
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
