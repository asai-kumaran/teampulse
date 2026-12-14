import { useEffect, useState } from 'react'
import {
  UserCheck, Clock, ExternalLink, Sparkles, CheckCircle2,
  ArrowUpRight, GitPullRequest, AlertCircle
} from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts'
import type { MemberMetric, GitHubCommit, GitHubPullRequest, GitHubIssue, ContributionEntry } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function IndividualAnalyticsModule({
  initialUsername = ''
}: {
  initialUsername?: string
}) {
  const [members, setMembers] = useState<MemberMetric[]>([])
  const [selectedUsername, setSelectedUsername] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [error, setError] = useState('')

  // Detailed contributor data
  const [commits, setCommits] = useState<GitHubCommit[]>([])
  const [pulls, setPulls] = useState<GitHubPullRequest[]>([])
  const [issues, setIssues] = useState<GitHubIssue[]>([])
  const [manualContribs, setManualContribs] = useState<ContributionEntry[]>([])

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
    boxShadow: 'var(--shadow)',
  } as const

  // Load all contributors
  useEffect(() => {
    let isMounted = true

    fetch(`${API_BASE_URL}/api/contributors/all`)
      .then(res => res.json())
      .then(data => {
        if (!isMounted) return
        if (data.success && Array.isArray(data.contributors) && data.contributors.length > 0) {
          setMembers(data.contributors)
          const requestedMember = data.contributors.find(
            (member: MemberMetric) =>
              (member.username || member.name).toLowerCase() === initialUsername.toLowerCase()
          )
          setSelectedUsername(
            requestedMember
              ? (requestedMember.username || requestedMember.name)
              : (data.contributors[0].username || data.contributors[0].name)
          )
        }
      })
      .catch(err => {
        if (!isMounted) return
        console.error('Error loading contributors:', err)
        setError('Unable to load contributors from database.')
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  // Load selected contributor details
  useEffect(() => {
    if (!selectedUsername) return
    let isMounted = true
    setDetailsLoading(true)

    fetch(`${API_BASE_URL}/api/contributors/${encodeURIComponent(selectedUsername)}`)
      .then(res => res.json())
      .then(data => {
        if (!isMounted) return
        if (data.success) {
          setCommits(data.commits || [])
          setPulls(data.pulls || [])
          setIssues(data.issues || [])
          setManualContribs(data.manualContributions || [])
        }
      })
      .catch(err => {
        if (!isMounted) return
        console.error('Error fetching contributor details:', err)
      })
      .finally(() => {
        if (isMounted) setDetailsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [selectedUsername])

  const selectedMember = members.find(
    m => (m.username || m.name).toLowerCase() === selectedUsername.toLowerCase()
  ) || members[0]

  const typeData = selectedMember?.types ? [
    { type: 'Code', count: selectedMember.types.Code || 0, fill: '#8879e9' },
    { type: 'Bug Fix', count: selectedMember.types['Bug Fix'] || 0, fill: '#e66b78' },
    { type: 'Testing', count: selectedMember.types.Testing || 0, fill: '#65b99c' },
    { type: 'Review', count: selectedMember.types['Code Review'] || 0, fill: '#6d92d5' },
    { type: 'Docs', count: selectedMember.types.Documentation || 0, fill: '#e6a36f' },
    { type: 'Research', count: selectedMember.types.Research || 0, fill: '#a495ff' },
  ] : []

  return (
    <div style={{ padding: 30, maxWidth: 1350, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER */}
      <section style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 26,
      }}>
        <div>
          <div className="eyebrow">
            <span className="live-dot" />
            CONTRIBUTOR PERFORMANCE & METRICS
          </div>
          <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Individual Contributor Analytics</h1>
          <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
            In-depth evaluation of individual code volume, review velocity, manual hours, and explainable contribution scores.
          </p>
        </div>

        {/* SELECTOR */}
        {members.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>SELECT MEMBER:</label>
            <select
              value={selectedUsername}
              onChange={e => setSelectedUsername(e.target.value)}
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
                fontSize: 13,
                fontWeight: 600,
                outline: 'none',
                minWidth: 200,
              }}
            >
              {members.map(m => (
                <option key={m.username || m.name} value={m.username || m.name}>
                  {m.name} ({m.totalContributions} contributions · {m.role})
                </option>
              ))}
            </select>
          </div>
        )}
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

      {loading ? (
        <div style={{ ...cardStyle, textAlign: 'center', padding: 50, color: 'var(--muted)' }}>
          <Clock size={32} style={{ margin: '0 auto 12px' }} />
          <p>Loading contributor analytics...</p>
        </div>
      ) : !selectedMember ? (
        <div style={{ ...cardStyle, textAlign: 'center', padding: 50, color: 'var(--muted)' }}>
          <UserCheck size={36} style={{ margin: '0 auto 14px' }} />
          <h3>No contributors found</h3>
          <p style={{ fontSize: 13 }}>Connect a GitHub repository or log a manual contribution to view individual analytics.</p>
        </div>
      ) : (
        <>
          {/* PROFILE HERO BENTO CARD */}
          <section style={{
            ...cardStyle,
            marginBottom: 24,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 24,
            background: 'linear-gradient(135deg, var(--surface) 0%, rgba(136, 121, 233, 0.05) 100%)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 280 }}>
              {selectedMember.avatarUrl ? (
                <img
                  src={selectedMember.avatarUrl}
                  alt={selectedMember.name}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: '50%',
                    border: '2px solid #8879e9',
                    objectFit: 'cover'
                  }}
                />
              ) : (
                <div style={{
                  width: 72,
                  height: 72,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #8879e9, #6d92d5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 24,
                  fontWeight: 800,
                }}>
                  {selectedMember.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>{selectedMember.name}</h2>
                  {selectedMember.source === 'both' ? (
                    <span style={{
                      padding: '4px 9px',
                      borderRadius: 20,
                      background: 'rgba(230,163,111,0.14)',
                      color: '#e6a36f',
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      ⚡ Unified (GitHub + Manual)
                    </span>
                  ) : selectedMember.source === 'github' ? (
                    <span style={{
                      padding: '4px 9px',
                      borderRadius: 20,
                      background: 'rgba(136,121,233,0.14)',
                      color: '#8879e9',
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      GitHub Verified
                    </span>
                  ) : (
                    <span style={{
                      padding: '4px 9px',
                      borderRadius: 20,
                      background: 'rgba(101,185,156,0.14)',
                      color: '#65b99c',
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      Manual Work Log
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8, fontSize: 13, color: 'var(--muted)', flexWrap: 'wrap' }}>
                  <span style={{ color: '#8879e9', fontWeight: 600 }}>{selectedMember.role}</span>
                  {selectedMember.profileUrl && (
                    <a
                      href={selectedMember.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                    >
                      @{selectedMember.username || selectedMember.name} <ExternalLink size={12} />
                    </a>
                  )}
                  <span>Last active: {selectedMember.lastActive ? new Date(selectedMember.lastActive).toLocaleDateString() : 'Recent'}</span>
                </div>
              </div>
            </div>

            {/* RECORDED CONTRIBUTION ACTIVITY */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 20,
              padding: '16px 22px',
              borderRadius: 16,
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border)',
            }}>
              <div>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>RECORDED CONTRIBUTIONS</span>
                <div style={{ fontSize: 36, fontWeight: 800, color: '#8879e9' }}>
                  {selectedMember.totalContributions}
                </div>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {selectedMember.commitsCount ?? 0} commits · {selectedMember.pullsCount ?? 0} pull requests · {selectedMember.issuesCount ?? 0} issues
                </span>
              </div>

              <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: 18 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>PROJECT SHARE</span>
                <div style={{ fontSize: 26, fontWeight: 800, margin: '4px 0 2px' }}>
                  {selectedMember.percentage}%
                </div>
                <span style={{ fontSize: 11, color: '#65b99c' }}>Share of recorded team activity</span>
              </div>
            </div>
          </section>

          {/* METRIC TILES */}
          <section style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 14,
            marginBottom: 24,
          }}>
            <div style={cardStyle}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL CONTRIBUTIONS</span>
              <h3 style={{ fontSize: 28, margin: '10px 0 2px', fontWeight: 800 }}>
                {selectedMember.totalContributions}
              </h3>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Combined events</span>
            </div>

            <div style={cardStyle}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CODE COMMITS</span>
              <h3 style={{ fontSize: 28, margin: '10px 0 2px', fontWeight: 800, color: '#8879e9' }}>
                {selectedMember.commitsCount || 0}
              </h3>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Pushed to repos</span>
            </div>

            <div style={cardStyle}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>PULL REQUESTS</span>
              <h3 style={{ fontSize: 28, margin: '10px 0 2px', fontWeight: 800, color: '#6d92d5' }}>
                {selectedMember.pullsCount || 0}
              </h3>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Authored / merged</span>
            </div>

            <div style={cardStyle}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>ISSUES HANDLED</span>
              <h3 style={{ fontSize: 28, margin: '10px 0 2px', fontWeight: 800, color: '#e66b78' }}>
                {selectedMember.issuesCount || 0}
              </h3>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Created / closed</span>
            </div>

            <div style={cardStyle}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>MANUAL HOURS</span>
              <h3 style={{ fontSize: 28, margin: '10px 0 2px', fontWeight: 800, color: '#65b99c' }}>
                {selectedMember.manualHours || 0}h
              </h3>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{selectedMember.manualCount || 0} logged logs</span>
            </div>
          </section>

          {/* WORKLOAD DISTRIBUTION & AI STRENGTHS */}
          <section style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
            gap: 20,
            marginBottom: 24,
          }}>
            {/* TYPE BREAKDOWN CHART */}
            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>Contribution Type Distribution</h3>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={typeData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.6} />
                    <XAxis dataKey="type" stroke="var(--muted)" fontSize={11} tickLine={false} />
                    <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* STRENGTHS & RECOMMENDATIONS */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Sparkles size={18} color="#8879e9" />
                <h3 style={{ margin: 0, fontSize: 16 }}>Verified Impact & Guidance</h3>
              </div>

              <div style={{ marginBottom: 16 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#65b99c', display: 'block', marginBottom: 8 }}>
                  VERIFIED STRENGTHS
                </span>
                <div style={{ display: 'grid', gap: 8 }}>
                  {selectedMember.strengths?.map((str, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
                      <CheckCircle2 size={16} color="#65b99c" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{str}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#e6a36f', display: 'block', marginBottom: 8 }}>
                  RECOMMENDED NEXT STEPS
                </span>
                <div style={{ display: 'grid', gap: 8 }}>
                  {selectedMember.improvements?.map((imp, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
                      <ArrowUpRight size={16} color="#e6a36f" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{imp}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* ACTIVITY DETAILS (COMMITS & MANUAL ENTRIES) */}
          <section style={cardStyle}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>
              Recent Verified Contributions by {selectedMember.name}
            </h3>

            {detailsLoading ? (
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading recent history...</p>
            ) : commits.length === 0 && manualContribs.length === 0 ? (
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>No recent activity records available for this contributor.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {commits.slice(0, 5).map(c => (
                  <div key={c.sha} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}>
                    <div style={{ display: 'flex', gap: 10, minWidth: 260, flex: 1 }}>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'rgba(136,121,233,0.14)',
                        color: '#8879e9',
                        fontSize: 11,
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        alignSelf: 'flex-start',
                      }}>
                        {c.sha.slice(0, 7)}
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>{c.message.split('\n')[0]}</p>
                        <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                          {new Date(c.committedAt).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {c.url && (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 12,
                          color: '#8879e9',
                          textDecoration: 'none',
                        }}
                      >
                        View commit <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                ))}

                {pulls.slice(0, 3).map(p => (
                  <div key={p.id} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}>
                    <div style={{ display: 'flex', gap: 10, minWidth: 260, flex: 1 }}>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'rgba(109,146,213,0.14)',
                        color: '#6d92d5',
                        fontSize: 11,
                        fontWeight: 700,
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}>
                        <GitPullRequest size={12} /> PR #{p.number}
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>{p.title}</p>
                        <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                          {new Date(p.createdAt).toLocaleDateString()} · State: {p.state}
                        </span>
                      </div>
                    </div>
                    {p.url && (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 12,
                          color: '#6d92d5',
                          textDecoration: 'none',
                        }}
                      >
                        View PR <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                ))}

                {issues.slice(0, 3).map(i => (
                  <div key={i.id} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}>
                    <div style={{ display: 'flex', gap: 10, minWidth: 260, flex: 1 }}>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'rgba(230,163,111,0.14)',
                        color: '#e6a36f',
                        fontSize: 11,
                        fontWeight: 700,
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}>
                        <AlertCircle size={12} /> Issue #{i.number}
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>{i.title}</p>
                        <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                          {new Date(i.createdAt).toLocaleDateString()} · State: {i.state}
                        </span>
                      </div>
                    </div>
                    {i.url && (
                      <a
                        href={i.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 12,
                          color: '#e6a36f',
                          textDecoration: 'none',
                        }}
                      >
                        View Issue <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                ))}

                {manualContribs.slice(0, 4).map(m => (
                  <div key={m.id} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}>
                    <div style={{ display: 'flex', gap: 10, minWidth: 260, flex: 1 }}>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'rgba(101,185,156,0.14)',
                        color: '#65b99c',
                        fontSize: 11,
                        fontWeight: 700,
                        alignSelf: 'flex-start',
                      }}>
                        {m.type} · {m.hours || 0}h
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>{m.description}</p>
                        <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                          {new Date(`${m.date}T00:00:00`).toLocaleDateString()} {m.repository ? `· ${m.repository}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
