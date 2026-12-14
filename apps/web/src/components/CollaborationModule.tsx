import { useEffect, useState } from 'react'
import {
  Network, Users, GitBranch, Zap, CheckCircle2, ArrowRight
} from 'lucide-react'
import type { AnalysisMetrics, Repository } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function CollaborationModule({
  repositories
}: {
  repositories: Repository[]
}) {
  const [metrics, setMetrics] = useState<AnalysisMetrics | null>(null)
  const [loading, setLoading] = useState(true)

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
    boxShadow: 'var(--shadow)',
  } as const

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/analysis/metrics`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.metrics) {
          setMetrics(data.metrics)
        }
      })
      .catch(err => console.error('Metrics fetch error:', err))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div style={{ padding: 30, maxWidth: 1350, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER */}
      <section style={{ marginBottom: 26 }}>
        <div className="eyebrow">
          <span className="live-dot" />
          NETWORK TOPOLOGY & INTERACTION
        </div>
        <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Collaboration Graph</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
          Visual mapping of cross-functional team contributions, repository interactions, and shared ownership.
        </p>
      </section>

      {/* METRIC OVERVIEW CARDS */}
      <section style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: 16,
        marginBottom: 24,
      }}>
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>VERIFIED COLLABORATION</span>
            <div className="metric-icon purple-icon"><Network size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.collaborationScore ?? 'N/A'}{metrics?.collaborationScore !== null && metrics?.collaborationScore !== undefined ? '/100' : ''}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not assessed — no verified cross-member collaboration evidence</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONNECTED REPOS</span>
            <div className="metric-icon mint-icon"><GitBranch size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {repositories.length}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Workspace projects</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TEAM SPREAD</span>
            <div className="metric-icon blue-icon"><Users size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.contributorsCount ?? 0}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Members with recorded activity</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONTRIBUTION DISTRIBUTION</span>
            <div className="metric-icon peach-icon"><Zap size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.balanceScore == null ? 'N/A' : `${metrics.balanceScore}%`}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Workload balance is not assessed</span>
        </div>
      </section>

      {/* COLLABORATION MATRIX */}
      <section style={{ ...cardStyle, marginBottom: 24 }}>
        <div style={{ marginBottom: 18 }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>Cross-Repository Contribution Matrix</h3>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
            Shows which team members are active across connected workspace repositories.
          </p>
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)', fontSize: 12 }}>Loading collaboration data...</p>
        ) : repositories.length > 0 && metrics && metrics.members.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ textAlign: 'left', padding: '12px 14px', color: 'var(--muted)', fontWeight: 600 }}>Contributor</th>
                  <th style={{ textAlign: 'left', padding: '12px 14px', color: 'var(--muted)', fontWeight: 600 }}>Role</th>
                  {repositories.map(repo => (
                    <th key={repo.id} style={{ textAlign: 'center', padding: '12px 14px', color: 'var(--muted)', fontWeight: 600 }}>
                      {repo.name}
                    </th>
                  ))}
                  <th style={{ textAlign: 'right', padding: '12px 14px', color: 'var(--muted)', fontWeight: 600 }}>Total Entries</th>
                </tr>
              </thead>
              <tbody>
                {metrics.members.map((mem, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '14px 14px', fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 30,
                          height: 30,
                          borderRadius: 8,
                          background: '#8879e9',
                          color: '#fff',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: 11,
                          fontWeight: 700,
                        }}>
                          {mem.name.slice(0, 2).toUpperCase()}
                        </div>
                        {mem.name}
                      </div>
                    </td>
                    <td style={{ padding: '14px 14px', color: '#8879e9', fontWeight: 600, fontSize: 12 }}>
                      {mem.role}
                    </td>
                    {repositories.map(repo => {
                      const repoKey = `${repo.owner}/${repo.name}`
                      const isActive = (mem.repositories ?? []).some(
                        memberRepo => memberRepo.toLowerCase() === repoKey.toLowerCase()
                          || memberRepo.toLowerCase() === repo.name.toLowerCase()
                      )

                      return (
                        <td key={repo.id} style={{ textAlign: 'center', padding: '14px 14px' }}>
                          {isActive ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '4px 10px',
                              borderRadius: 20,
                              background: 'rgba(101,185,156,0.12)',
                              color: '#65b99c',
                              fontSize: 11,
                              fontWeight: 700,
                            }}>
                              <CheckCircle2 size={12} /> Active
                            </span>
                          ) : (
                            <span style={{ color: 'var(--muted)', fontSize: 12 }}>—</span>
                          )}
                        </td>
                      )
                    })}
                    <td style={{ textAlign: 'right', padding: '14px 14px', fontWeight: 700 }}>
                      {mem.totalContributions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: 'var(--muted)', fontSize: 12 }}>Connect repositories and record contributions to visualize team collaboration.</p>
        )}
      </section>

      {/* INTERACTION NETWORK INSIGHTS */}
      <section style={{ ...cardStyle }}>
        <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Collaboration Topology & Team Insights</h3>
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderRadius: 12,
            background: 'var(--surface-soft)',
            border: '1px solid var(--border)',
          }}>
            <Network size={20} color="#8879e9" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: 13, display: 'block' }}>Collaboration Assessment: {metrics?.collaborationScore ?? 'N/A'}{metrics?.collaborationScore != null ? '%' : ''}</strong>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Not assessed — shared ownership and cross-member collaboration have not been sufficiently verified.
              </span>
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderRadius: 12,
            background: 'var(--surface-soft)',
            border: '1px solid var(--border)',
          }}>
            <ArrowRight size={20} color="#65b99c" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: 13, display: 'block' }}>Workload Balance Assessment</strong>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Not assessed — recorded contribution counts alone do not establish workload ownership or actual effort.
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
