import { useEffect, useState } from 'react'
import {
  Printer, Copy, Check, Download, CheckCircle2
} from 'lucide-react'
import type { AnalysisMetrics, Repository } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function ReportsModule({
  repositories
}: {
  repositories: Repository[]
}) {
  const [metrics, setMetrics] = useState<AnalysisMetrics | null>(null)
  const [copied, setCopied] = useState(false)
  const [generationDate] = useState(() => new Date().toLocaleDateString())

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 24,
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
  }, [])

  const handlePrint = () => {
    window.print()
  }

  const handleCopyMarkdown = () => {
    if (!metrics) return
    const md = `
# Academic Group Project Contribution Report
**Date:** ${new Date().toLocaleDateString()}
**Total Contributions:** ${metrics.totalContributions}
**Team Contributors:** ${metrics.contributorsCount}
**Collaboration Assessment:** ${metrics.collaborationScore == null ? "Not assessed" : metrics.collaborationScore + "/100"}
**Workload Balance:** ${metrics.balanceScore == null ? "Not assessed" : metrics.balanceScore + "%"}

## Member Contributions Breakdown
${metrics.members.map(m => `- **${m.name}** (${m.role}): ${m.totalContributions} recorded contributions (${m.percentage}% of recorded activity)`).join('\n')}

## Contribution Types
- Code: ${metrics.typeBreakdown.Code || 0}
- Bug Fixes: ${metrics.typeBreakdown['Bug Fix'] || 0}
- Testing: ${metrics.typeBreakdown.Testing || 0}
- Code Reviews: ${metrics.typeBreakdown['Code Review'] || 0}
- Pull Requests: ${metrics.typeBreakdown['Pull Request'] || 0}
- Issue Reports: ${metrics.typeBreakdown['Issue Report'] || 0}
- Documentation: ${metrics.typeBreakdown.Documentation || 0}
- Research: ${metrics.typeBreakdown.Research || 0}

## Academic Recommendations
${metrics.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}
    `.trim()

    navigator.clipboard.writeText(md)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownloadJson = () => {
    if (!metrics) return
    const blob = new Blob([JSON.stringify(metrics, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `teampulse-contribution-report-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ padding: 30, maxWidth: 1200, margin: '0 auto', color: 'var(--text)' }}>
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
            PROJECT EVALUATION & EXPORT
          </div>
          <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Contribution Dossier</h1>
          <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
            Formal academic evaluation report formatted for supervisors, professors, and course project assessment.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="secondary-button"
            onClick={handleCopyMarkdown}
          >
            {copied ? <Check size={14} color="#65b99c" /> : <Copy size={14} />}
            {copied ? 'Copied Markdown' : 'Copy Markdown'}
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={handleDownloadJson}
          >
            <Download size={14} /> Download JSON
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={handlePrint}
          >
            <Printer size={14} /> Print / Save PDF
          </button>
        </div>
      </section>

      {/* PRINTABLE DOSSIER CARD */}
      <div id="printable-report" style={{ ...cardStyle, padding: 36 }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          borderBottom: '2px solid var(--border)',
          paddingBottom: 22,
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 16,
        }}>
          <div>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#8879e9', letterSpacing: 1.2 }}>
              TEAMPULSE ACADEMIC EVALUATION
            </span>
            <h2 style={{ fontSize: 24, margin: '6px 0 4px', fontWeight: 800 }}>
              Group Project Contribution Dossier
            </h2>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              Verified Academic Audit · Generated {generationDate}
            </span>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 20,
              background: 'rgba(101,185,156,0.12)',
              color: '#65b99c',
              fontSize: 12,
              fontWeight: 700,
            }}>
              <CheckCircle2 size={14} /> Evaluation Ready
            </span>
            <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
              {repositories.length} connected repositories
            </span>
          </div>
        </div>

        {/* SUMMARY METRICS */}
        <section style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 14,
          marginBottom: 28,
        }}>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL CONTRIBUTIONS</span>
            <strong style={{ display: 'block', fontSize: 24, marginTop: 4 }}>{metrics?.totalContributions ?? 0}</strong>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONTRIBUTORS</span>
            <strong style={{ display: 'block', fontSize: 24, marginTop: 4 }}>{metrics?.contributorsCount ?? 0}</strong>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>COLLABORATION ASSESSMENT</span>
            <strong style={{ display: 'block', fontSize: 24, marginTop: 4, color: '#8879e9' }}>{metrics?.collaborationScore == null ? 'N/A' : `${metrics.collaborationScore}/100`}</strong>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>WORKLOAD BALANCE</span>
            <strong style={{ display: 'block', fontSize: 24, marginTop: 4, color: '#65b99c' }}>{metrics?.balanceScore == null ? 'N/A' : `${metrics.balanceScore}%`}</strong>
          </div>
        </section>

        {/* INDIVIDUAL BREAKDOWN TABLE */}
        <section style={{ marginBottom: 28 }}>
          <h3 style={{ fontSize: 16, margin: '0 0 14px' }}>Individual Contributor Assessment Matrix</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface-soft)' }}>
                  <th style={{ textAlign: 'left', padding: '10px 12px', color: 'var(--muted)' }}>Member</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', color: 'var(--muted)' }}>Assigned Role</th>
                  <th style={{ textAlign: 'center', padding: '10px 12px', color: 'var(--muted)' }}>Contributions</th>
                  <th style={{ textAlign: 'center', padding: '10px 12px', color: 'var(--muted)' }}>Project Share</th>
                  <th style={{ textAlign: 'right', padding: '10px 12px', color: 'var(--muted)' }}>Recorded Contribution Count</th>
                </tr>
              </thead>
              <tbody>
                {metrics && metrics.members.map((mem, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px', fontWeight: 600 }}>{mem.name}</td>
                    <td style={{ padding: '12px', color: '#8879e9', fontWeight: 600, fontSize: 12 }}>{mem.role}</td>
                    <td style={{ padding: '12px', textAlign: 'center' }}>{mem.totalContributions}</td>
                    <td style={{ padding: '12px', textAlign: 'center' }}>{mem.percentage}%</td>
                    <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: '#8879e9' }}>
                      {mem.totalContributions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ACADEMIC RUBRIC RECOMMENDATIONS */}
        <section>
          <h3 style={{ fontSize: 16, margin: '0 0 12px' }}>Academic Evaluation & Grading Rubric Guidance</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {metrics?.recommendations.map((rec, i) => (
              <div key={i} style={{
                padding: '10px 14px',
                borderRadius: 8,
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}>
                <span style={{ fontWeight: 700, color: '#8879e9' }}>{i + 1}.</span>
                <span>{rec}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
