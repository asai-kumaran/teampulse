import { useEffect, useState } from 'react'
import {
  KeyRound, Database, CheckCircle2, RefreshCw, ExternalLink, ShieldCheck
} from 'lucide-react'
import type { WorkspaceSettings } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

export function SettingsModule() {
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null)
  const [geminiKey, setGeminiKey] = useState('')
  const [githubToken, setGithubToken] = useState('')
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 24,
    boxShadow: 'var(--shadow)',
  } as const

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: 10,
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text)',
    outline: 'none',
    fontSize: 13,
    boxSizing: 'border-box' as const,
  }

  useEffect(() => {
    let isMounted = true
    fetch(`${API_BASE_URL}/api/settings`)
      .then(res => res.json())
      .then(data => {
        if (isMounted && data.success) {
          setSettings(data)
        }
      })
      .catch(err => console.error('Settings load error:', err))

    return () => {
      isMounted = false
    }
  }, [])

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSuccess('')
    setError('')

    try {
      const payload: Record<string, string> = {}
      if (geminiKey.trim()) payload.geminiApiKey = geminiKey.trim()
      if (githubToken.trim()) payload.githubToken = githubToken.trim()

      const response = await fetch(`${API_BASE_URL}/api/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await response.json()
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to update settings')
      }

      setSuccess('Settings updated successfully.')
      if (geminiKey.trim() || githubToken.trim()) {
        const newGem = geminiKey.trim()
        const newGh = githubToken.trim()
        setSettings(prev => ({
          hasGeminiKey: newGem ? true : Boolean(prev?.hasGeminiKey),
          maskedGeminiKey: newGem ? `${newGem.slice(0, 4)}...${newGem.slice(-4)}` : (prev?.maskedGeminiKey || ''),
          hasGithubToken: newGh ? true : Boolean(prev?.hasGithubToken),
          maskedGithubToken: newGh ? `${newGh.slice(0, 4)}...${newGh.slice(-4)}` : (prev?.maskedGithubToken || ''),
        }))
      }
      setGeminiKey('')
      setGithubToken('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ padding: 30, maxWidth: 1000, margin: '0 auto', color: 'var(--text)' }}>
      {/* HEADER */}
      <section style={{ marginBottom: 26 }}>
        <div className="eyebrow">
          <span className="live-dot" />
          CONFIGURATION & SECURITY
        </div>
        <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Settings</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
          Manage your Google Gemini AI credentials, GitHub Personal Access Tokens, and SQLite database storage.
        </p>
      </section>

      {/* CREDENTIALS FORM */}
      <form onSubmit={handleSaveSettings} style={{ ...cardStyle, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <div className="metric-icon purple-icon"><KeyRound size={18} /></div>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>API Credentials</h3>
            <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted)' }}>
              Credentials are encrypted and stored in your local SQLite configuration table.
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 18 }}>
          {/* Gemini API Key */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Google Gemini API Key</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {settings?.hasGeminiKey ? (
                  <span style={{ fontSize: 11, color: '#65b99c', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={12} /> Active ({settings.maskedGeminiKey})
                  </span>
                ) : (
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not configured (Optional)</span>
                )}
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#8879e9', fontSize: 11, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 3 }}
                >
                  Get Key <ExternalLink size={10} />
                </a>
              </div>
            </div>
            <input
              type="password"
              value={geminiKey}
              onChange={e => setGeminiKey(e.target.value)}
              placeholder={settings?.hasGeminiKey ? 'Enter new key to update...' : 'AIzaSy...'}
              style={inputStyle}
            />
            <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>
              Powers LLM narrative evaluations in the AI Insights module. If blank, factual algorithmic metrics are used.
            </span>
          </div>

          {/* GitHub Token */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>GitHub Personal Access Token (PAT)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {settings?.hasGithubToken ? (
                  <span style={{ fontSize: 11, color: '#65b99c', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={12} /> Active ({settings.maskedGithubToken})
                  </span>
                ) : (
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>Using Public Quota (60 req/hr)</span>
                )}
                <a
                  href="https://github.com/settings/tokens"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#8879e9', fontSize: 11, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 3 }}
                >
                  New Token <ExternalLink size={10} />
                </a>
              </div>
            </div>
            <input
              type="password"
              value={githubToken}
              onChange={e => setGithubToken(e.target.value)}
              placeholder={settings?.hasGithubToken ? 'Enter new token to update...' : 'ghp_...'}
              style={inputStyle}
            />
            <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>
              Eliminates the 60 requests/hour IP rate limit and allows reading private repositories and pull requests.
            </span>
          </div>
        </div>

        {success && (
          <p style={{ color: '#65b99c', fontSize: 12, marginTop: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} /> {success}
          </p>
        )}
        {error && <p style={{ color: '#e66b78', fontSize: 12, marginTop: 14 }}>{error}</p>}

        <button
          type="submit"
          className="primary-button"
          disabled={saving || (!geminiKey.trim() && !githubToken.trim())}
          style={{ marginTop: 20 }}
        >
          {saving ? <RefreshCw size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {/* DATABASE & SYSTEM METRICS */}
      <section style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <div className="metric-icon mint-icon"><Database size={18} /></div>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Database & Storage Health</h3>
            <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted)' }}>
              Node native SQLite (node:sqlite DatabaseSync) status.
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>DATABASE ENGINE</span>
            <strong style={{ display: 'block', fontSize: 14, marginTop: 4 }}>SQLite (Native DatabaseSync)</strong>
          </div>

          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>SERVER ENDPOINT</span>
            <strong style={{ display: 'block', fontSize: 14, marginTop: 4 }}>http://localhost:4000</strong>
          </div>

          <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>ACTIVE SCHEMAS</span>
            <strong style={{ display: 'block', fontSize: 14, marginTop: 4 }}>6 Tables Initialized</strong>
          </div>
        </div>
      </section>
    </div>
  )
}
