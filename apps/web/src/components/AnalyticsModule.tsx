import { useEffect, useState } from 'react'
import {
  ChartNoAxesCombined, Activity, Users, ShieldAlert,
  GitBranch, Code2, Bug, FileText, CheckCircle2
} from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts'
import type { AnalysisMetrics, Repository } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function AnalyticsModule({
  repositories
}: {
  repositories: Repository[]
}) {
  const [metrics, setMetrics] = useState<AnalysisMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedRepository, setSelectedRepository] = useState('all')

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
    boxShadow: 'var(--shadow)',
  } as const

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setMetrics(null)

    const query = selectedRepository === 'all'
      ? ''
      : `?repository=${encodeURIComponent(selectedRepository)}`

    fetch(`${API_BASE_URL}/api/analysis/metrics${query}`)
      .then(res => {
        if (!res.ok) throw new Error(`Analytics request failed: ${res.status}`)
        return res.json()
      })
      .then(data => {
        if (!cancelled && data.success && data.metrics) {
          setMetrics(data.metrics)
        }
      })
      .catch(err => {
        if (!cancelled) console.error('Metrics fetch error:', err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedRepository])

  const typeData = metrics ? [
    { type: 'Code', count: metrics.typeBreakdown.Code || 0, fill: '#8879e9' },
    { type: 'Bug Fix', count: metrics.typeBreakdown['Bug Fix'] || 0, fill: '#e66b78' },
    { type: 'Testing', count: metrics.typeBreakdown.Testing || 0, fill: '#65b99c' },
    { type: 'Code Review', count: metrics.typeBreakdown['Code Review'] || 0, fill: '#6d92d5' },
    { type: 'Pull Request', count: metrics.typeBreakdown['Pull Request'] || 0, fill: '#a495ff' },
    { type: 'Issue Report', count: metrics.typeBreakdown['Issue Report'] || 0, fill: '#e6a36f' },
    { type: 'Docs', count: metrics.typeBreakdown.Documentation || 0, fill: '#65b99c' },
    { type: 'Research', count: metrics.typeBreakdown.Research || 0, fill: '#a495ff' },
  ] : []

  const memberContributionData = metrics ? metrics.members.map(m => ({
    name: m.name,
    contributions: m.totalContributions,
  })) : []

  return (
    <div style={{ padding: 30, maxWidth: 1350, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER */}
      <section style={{ marginBottom: 26 }}>
        <div className="eyebrow">
          <span className="live-dot" />
          TEAM METRICS & ACTIVITY VELOCITY
        </div>
        <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Analytics</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
          Detailed quantitative breakdown of technical workloads, contribution types, and team distribution.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 18 }}>
          <label htmlFor="analytics-project-select" style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
            ANALYZE PROJECT
          </label>
          <select
            id="analytics-project-select"
            value={selectedRepository}
            onChange={event => setSelectedRepository(event.target.value)}
            style={{
              minWidth: 260,
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: 13,
              outline: 'none',
            }}
          >
            <option value="all">All Projects</option>
            {repositories.map(repo => (
              <option key={repo.id} value={`${repo.owner}/${repo.name}`}>
                {repo.owner}/{repo.name}
              </option>
            ))}
          </select>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>
            {selectedRepository === 'all'
              ? 'Showing combined analytics across connected projects'
              : `Showing analytics for ${selectedRepository}`}
          </span>
        </div>
      </section>

      {/* STAT CARDS */}
      <section style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: 16,
        marginBottom: 24,
      }}>
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>RECORDED ENTRIES</span>
            <div className="metric-icon purple-icon"><GitBranch size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.totalContributions ?? 0}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Logged across team</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONTRIBUTORS</span>
            <div className="metric-icon mint-icon"><Users size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.contributorsCount ?? 0}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Active members</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONTRIBUTION DISTRIBUTION</span>
            <div className="metric-icon blue-icon"><Activity size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.balanceScore == null ? 'N/A' : `${metrics.balanceScore}%`}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not assessed with current data</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>COLLABORATION</span>
            <div className="metric-icon peach-icon"><ChartNoAxesCombined size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {metrics?.collaborationScore == null ? 'N/A' : `${metrics.collaborationScore}/100`}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Verified collaboration not assessed</span>
        </div>
      </section>

      {/* CHARTS GRID */}
      <section style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
        gap: 16,
        marginBottom: 24,
      }}>
        {/* Type Breakdown Bar Chart */}
        <div style={cardStyle}>
          <div style={{ marginBottom: 18 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Contribution by Work Type</h3>
            <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted)' }}>
              Distribution of Code, Bug Fixes, Documentation, Testing, Reviews, and Research.
            </p>
          </div>

          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typeData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="type" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="count" fill="#8879e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Member Scores Leaderboard Bar Chart */}
        <div style={cardStyle}>
          <div style={{ marginBottom: 18 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Recorded Contributions by Member</h3>
            <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted)' }}>
              Count of recorded GitHub contribution events; this is not a performance score.
            </p>
          </div>

          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={memberContributionData} layout="vertical" margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--chart-grid)" />
                <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} width={80} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="contributions" name="Contributions" fill="#65b99c" radius={[0, 6, 6, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* BUS FACTOR & DETAILED MEMBER BREAKDOWN */}
      <section style={{ ...cardStyle, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>Bus Factor & Single Point of Failure (SPOF) Analysis</h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
              Ensures critical technical components are not exclusively siloed with a single developer.
            </p>
          </div>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 20,
            background: 'rgba(230,163,111,0.12)',
            color: '#e6a36f',
            fontSize: 11,
            fontWeight: 700,
          }}>
            <ShieldAlert size={13} />
            Insufficient ownership evidence
          </div>
        </div>

        <p style={{ color: 'var(--muted)', fontSize: 11, margin: '0 0 14px', lineHeight: 1.6 }}>
          A reliable Bus Factor requires file-level ownership and critical-component data.
          Current contribution activity alone cannot confirm whether a developer is a single point of failure.
        </p>

        {loading ? (
          <p style={{ color: 'var(--muted)', fontSize: 12 }}>Loading analytics...</p>
        ) : metrics && metrics.members.length > 0 ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {metrics.members.map((mem, idx) => (
              <div key={idx} style={{
                padding: 16,
                borderRadius: 12,
                border: '1px solid var(--border)',
                background: 'var(--surface-soft)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 14,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: '#8879e9',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 700,
                    fontSize: 12,
                  }}>
                    {mem.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <strong style={{ fontSize: 14 }}>{mem.name}</strong>
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>
                      {mem.role} · {mem.totalContributions} contributions ({mem.percentage}%)
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: 'rgba(135,121,233,0.10)', color: '#8879e9', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Code2 size={11} /> Code: {mem.types.Code || 0}
                  </span>
                  <span style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: 'rgba(230,107,120,0.10)', color: '#e66b78', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Bug size={11} /> Bugs: {mem.types['Bug Fix'] || 0}
                  </span>
                  <span style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: 'rgba(101,185,156,0.10)', color: '#65b99c', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={11} /> Tests: {mem.types.Testing || 0}
                  </span>
                  <span style={{ fontSize: 10, padding: '4px 8px', borderRadius: 6, background: 'rgba(230,163,111,0.10)', color: '#e6a36f', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <FileText size={11} /> Docs: {mem.types.Documentation || 0}
                  </span>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <strong style={{ fontSize: 16, color: '#8879e9' }}>{mem.totalContributions}</strong>
                  <span style={{ fontSize: 10, color: 'var(--muted)', display: 'block' }}>Contributions</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: 'var(--muted)', fontSize: 12 }}>No member contributions logged yet.</p>
        )}
      </section>
    </div>
  )
}
