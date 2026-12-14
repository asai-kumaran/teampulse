import { useEffect, useState } from 'react'
import {
  Sparkles, RefreshCw, CheckCircle2, AlertTriangle, Users,
  GitBranch, Zap, ShieldAlert, ArrowUpRight, Award, KeyRound, Check
} from 'lucide-react'
import type { AIAnalysisResult, Repository } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function AIInsightsModule({
  repositories,
  onNavigateToSettings
}: {
  repositories: Repository[]
  onNavigateToSettings: () => void
}) {
  const [selectedRepo, setSelectedRepo] = useState<string>('')
  const [analysis, setAnalysis] = useState<AIAnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [quickKey, setQuickKey] = useState('')
  const [showKeyInput, setShowKeyInput] = useState(false)
  const [savingKey, setSavingKey] = useState(false)

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
    boxShadow: 'var(--shadow)',
  } as const

  const runAnalysis = async (repoName = selectedRepo, keyOverride = quickKey) => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/ai/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repository: repoName || undefined,
          geminiKey: keyOverride || undefined,
        }),
      })

      const data = await response.json()
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to generate AI analysis')
      }

      setAnalysis(data)
    } catch (err) {
      console.error('AI Analysis error:', err)
      setError(err instanceof Error ? err.message : 'Unable to complete analysis')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    runAnalysis()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRepo])

  const handleSaveQuickKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickKey.trim()) return

    setSavingKey(true)
    try {
      await fetch(`${API_BASE_URL}/api/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: quickKey.trim() }),
      })
      setShowKeyInput(false)
      runAnalysis(selectedRepo, quickKey.trim())
    } catch (err) {
      console.error('Save key error:', err)
    } finally {
      setSavingKey(false)
    }
  }

  return (
    <div style={{ padding: 30, maxWidth: 1350, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER SECTION */}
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
            AI CONTRIBUTION INTELLIGENCE
          </div>
          <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>
            AI Insights & Analysis
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 13, maxWidth: 640, lineHeight: 1.6 }}>
            Automated evaluation of team velocity, individual impact, workload distribution parity, and project health.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Scope Selector */}
          <select
            value={selectedRepo}
            onChange={e => setSelectedRepo(e.target.value)}
            disabled={loading}
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: 12,
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="">All repositories ({repositories.length})</option>
            {repositories.map(r => (
              <option key={r.id} value={`${r.owner}/${r.name}`}>
                {r.owner}/{r.name}
              </option>
            ))}
          </select>

          {/* Trigger Analysis Button */}
          <button
            type="button"
            className="primary-button"
            disabled={loading}
            onClick={() => runAnalysis()}
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Analyzing...' : 'Run Analysis'}
          </button>
        </div>
      </section>

      {/* STATUS & CONFIGURATION BANNER */}
      <section style={{
        ...cardStyle,
        marginBottom: 24,
        background: analysis?.aiConfigured
          ? 'linear-gradient(110deg, rgba(135,121,233,0.12) 0%, rgba(101,185,156,0.10) 100%)'
          : 'var(--surface-soft)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 14,
        padding: '16px 22px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: analysis?.aiConfigured ? '#8879e9' : 'rgba(135,121,233,0.15)',
            color: analysis?.aiConfigured ? '#fff' : '#8879e9',
            display: 'grid',
            placeItems: 'center',
          }}>
            <Sparkles size={18} />
          </div>
          <div>
            <strong style={{ fontSize: 13, display: 'block' }}>
              Engine Mode: {analysis?.aiConfigured ? 'Google Gemini AI (Active)' : 'Factual Algorithmic Engine (Active)'}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>
              {analysis?.aiConfigured
                ? 'Generating neural narrative assessments directly using Gemini LLM.'
                : 'Evaluating verified commit & contribution metrics using standard academic rubrics.'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {!analysis?.aiConfigured && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowKeyInput(!showKeyInput)}
              style={{ fontSize: 11, padding: '7px 12px' }}
            >
              <KeyRound size={13} />
              {showKeyInput ? 'Cancel' : 'Set Gemini Key'}
            </button>
          )}

          <button
            type="button"
            className="secondary-button"
            onClick={onNavigateToSettings}
            style={{ fontSize: 11, padding: '7px 12px' }}
          >
            Settings <ArrowUpRight size={13} />
          </button>
        </div>
      </section>

      {/* QUICK KEY INPUT ACCORDION */}
      {showKeyInput && (
        <form onSubmit={handleSaveQuickKey} style={{
          ...cardStyle,
          marginBottom: 24,
          padding: 18,
          border: '1px solid #8879e9',
        }}>
          <strong style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>
            Connect Google Gemini API Key
          </strong>
          <p style={{ fontSize: 11, color: 'var(--muted)', margin: '0 0 12px' }}>
            Enter your free Gemini API key to activate natural language narrative synthesis.
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              type="password"
              value={quickKey}
              onChange={e => setQuickKey(e.target.value)}
              placeholder="AIzaSy..."
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: 9,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
                fontSize: 12,
                outline: 'none',
              }}
            />
            <button
              type="submit"
              className="primary-button"
              disabled={savingKey || !quickKey.trim()}
            >
              {savingKey ? 'Connecting...' : 'Activate Gemini'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div style={{
          ...cardStyle,
          marginBottom: 24,
          background: 'rgba(230,107,120,0.1)',
          borderColor: '#e66b78',
          color: '#e66b78',
          fontSize: 12,
        }}>
          {error}
        </div>
      )}

      {analysis && (
        <>
          {/* TOP METRICS BENTO GRID */}
          <section style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 16,
            marginBottom: 24,
          }}>
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>COLLABORATION INDEX</span>
                <div className="metric-icon purple-icon"><Zap size={16} /></div>
              </div>
              <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
                {analysis.metrics.collaborationScore ?? 'N/A'}{analysis.metrics.collaborationScore !== null && <span style={{ fontSize: 14, color: 'var(--muted)' }}>/100</span>}
              </h2>
              <span style={{ fontSize: 11, color: '#65b99c', fontWeight: 600 }}>
                {analysis.metrics.collaborationScore === null ? 'Insufficient verified review data' : analysis.metrics.collaborationScore >= 80 ? '✦ High Synergy' : '● Moderate Synergy'}
              </span>
            </div>

            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONTRIBUTION DISTRIBUTION</span>
                <div className="metric-icon mint-icon"><Award size={16} /></div>
              </div>
              <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
                {analysis.metrics.balanceScore === null ? 'N/A' : `${analysis.metrics.balanceScore}%`}
              </h2>
              <span style={{ fontSize: 11, color: analysis.metrics.balanceScore === null ? 'var(--muted)' : analysis.metrics.balanceScore >= 70 ? '#65b99c' : '#e6a36f', fontWeight: 600 }}>
                {analysis.metrics.balanceScore === null ? 'Insufficient data' : analysis.metrics.balanceScore >= 70 ? '✓ Relatively even distribution' : '⚠ Contributions are concentrated'}
              </span>
            </div>

            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TOTAL CONTRIBUTIONS</span>
                <div className="metric-icon blue-icon"><GitBranch size={16} /></div>
              </div>
              <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
                {analysis.metrics.totalContributions}
              </h2>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Across {analysis.metrics.repositoriesCount} repositories
              </span>
            </div>

            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TEAM CONTRIBUTORS</span>
                <div className="metric-icon peach-icon"><Users size={16} /></div>
              </div>
              <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
                {analysis.metrics.contributorsCount}
              </h2>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Active team members
              </span>
            </div>
          </section>

          {/* EXECUTIVE SUMMARY & STRENGTHS/RISKS */}
          <section style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 16,
            marginBottom: 24,
          }}>
            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <Sparkles size={18} color="#8879e9" />
                <h3 style={{ margin: 0, fontSize: 16 }}>Executive Contribution Summary</h3>
              </div>
              <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text)', margin: 0 }}>
                {analysis.summary}
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 14px', fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={17} color="#65b99c" /> Key Strengths
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {analysis.strengths.map((str, idx) => (
                  <div key={idx} style={{
                    padding: '9px 12px',
                    borderRadius: 8,
                    background: 'rgba(101,185,156,0.09)',
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                  }}>
                    <Check size={14} color="#65b99c" style={{ marginTop: 2, flexShrink: 0 }} />
                    <span>{str}</span>
                  </div>
                ))}
              </div>

              {analysis.risks.length > 0 && (
                <>
                  <h3 style={{ margin: '18px 0 12px', fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertTriangle size={17} color="#e6a36f" /> Attention & Risks
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {analysis.risks.map((risk, idx) => (
                      <div key={idx} style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        background: 'rgba(230,163,111,0.09)',
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}>
                        <ShieldAlert size={14} color="#e6a36f" style={{ marginTop: 2, flexShrink: 0 }} />
                        <span>{risk}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* INDIVIDUAL MEMBER IMPACT ASSESSMENTS */}
          <section style={{ ...cardStyle, marginBottom: 24 }}>
            <div style={{ marginBottom: 18 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Individual Member Impact Evaluations</h3>
              <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Factual contribution breakdowns and verified role specializations.
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: 14,
            }}>
              {analysis.memberEvaluations.map((mem, idx) => {
                const metric = analysis.metrics.members.find(m => m.name.toLowerCase() === mem.name.toLowerCase())
                const contributionCount = metric?.totalContributions ?? 0
                const percentage = metric?.percentage ?? 0

                return (
                  <article key={idx} style={{
                    padding: 16,
                    borderRadius: 14,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-soft)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <strong style={{ fontSize: 15 }}>{mem.name}</strong>
                          <span style={{
                            display: 'block',
                            fontSize: 11,
                            color: '#8879e9',
                            fontWeight: 600,
                            marginTop: 2,
                          }}>
                            {metric?.role || 'Contributor'}
                          </span>
                        </div>
                        <span style={{
                          padding: '4px 9px',
                          borderRadius: 20,
                          fontSize: 10,
                          fontWeight: 700,
                          background: 'rgba(135,121,233,0.12)',
                          color: '#8879e9',
                        }}>
                          {contributionCount} contributions
                        </span>
                      </div>

                      <p style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.6, margin: '12px 0 10px' }}>
                        {mem.summary}
                      </p>
                    </div>

                    <div>
                      {/* Workload Progress Bar */}
                      <div style={{ marginTop: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--muted)', marginBottom: 4 }}>
                          <span>Project Share</span>
                          <span>{percentage}%</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 10, background: 'var(--canvas)', overflow: 'hidden' }}>
                          <div style={{ width: `${percentage}%`, height: '100%', background: '#8879e9', borderRadius: 10 }} />
                        </div>
                      </div>

                      <div style={{
                        marginTop: 12,
                        paddingTop: 10,
                        borderTop: '1px solid var(--border)',
                        fontSize: 11,
                        color: 'var(--muted)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}>
                        <span>Next Focus:</span>
                        <strong style={{ color: 'var(--text)' }}>{mem.focusArea}</strong>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>

          {/* ACADEMIC DEMONSTRATION RECOMMENDATIONS */}
          <section style={cardStyle}>
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Recommendations for Academic Demonstration</h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Action items to present the strongest possible technical rubric to supervisors.
              </p>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              {analysis.recommendations.map((rec, i) => (
                <div key={i} style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--surface-soft)',
                  border: '1px solid var(--border)',
                }}>
                  <div style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    background: '#8879e9',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 12,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}>
                    {i + 1}
                  </div>
                  <span style={{ fontSize: 13, lineHeight: 1.5 }}>{rec}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
