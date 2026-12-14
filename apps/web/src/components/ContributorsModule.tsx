import { useEffect, useState, type FormEvent } from 'react'
import {
  Users, Plus, Trash2, Edit3, RefreshCw, GitBranch,
  Clock, CheckCircle2, ChevronRight, X, Activity
} from 'lucide-react'
import type { MemberMetric, ContributionEntry, ContributionType, Repository } from '../types.ts'

const API_BASE_URL = 'http://localhost:4000'

const CONTRIBUTION_TYPES: ContributionType[] = [
  'Code',
  'Bug Fix',
  'Documentation',
  'Testing',
  'Code Review',
  'Pull Request',
  'Issue Report',
  'Research'
]

export function ContributorsModule({
  repositories,
  onNavigateToIndividual
}: {
  repositories: Repository[]
  onNavigateToIndividual?: (username: string) => void
}) {
  const [activeTab, setActiveTab] = useState<'contributors' | 'manual'>('contributors')

  // Contributors from unified API
  const [contributors, setContributors] = useState<MemberMetric[]>([])
  const [loadingContributors, setLoadingContributors] = useState(true)
  const [selectedRepository, setSelectedRepository] = useState('all')

  // Manual contribution entries
  const [entries, setEntries] = useState<ContributionEntry[]>([])
  const [loadingEntries, setLoadingEntries] = useState(true)

  // Manual form state
  const [member, setMember] = useState('')
  const [type, setType] = useState<ContributionType>('Code')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [repository, setRepository] = useState('')
  const [hours, setHours] = useState('1.5')

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<ContributionEntry | null>(null)
  const [editMember, setEditMember] = useState('')
  const [editType, setEditType] = useState<ContributionType>('Code')
  const [editDescription, setEditDescription] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editRepository, setEditRepository] = useState('')
  const [editHours, setEditHours] = useState('1.0')

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('All')
  const [filterSource, setFilterSource] = useState<'all' | 'github' | 'manual' | 'both'>('all')

  // Operation state
  const [saving, setSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')
  const [syncMessage, setSyncMessage] = useState('')

  const cardStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 22,
    boxShadow: 'var(--shadow)',
  } as const

  const inputStyle = {
    width: '100%',
    padding: '12px 13px',
    borderRadius: 10,
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text)',
    outline: 'none',
    fontSize: 13,
    boxSizing: 'border-box' as const,
  }

  // Load unified contributors
  const loadContributors = async () => {
    try {
      setLoadingContributors(true)
      const query = selectedRepository === 'all'
        ? ''
        : `?repository=${encodeURIComponent(selectedRepository)}`
      const res = await fetch(`${API_BASE_URL}/api/contributors/all${query}`)
      const data = await res.json()
      if (data.success && Array.isArray(data.contributors)) {
        setContributors(data.contributors)
      }
    } catch (err) {
      console.error('Error loading contributors:', err)
    } finally {
      setLoadingContributors(false)
    }
  }

  // Load manual contributions
  const loadEntries = async () => {
    try {
      setLoadingEntries(true)
      const res = await fetch(`${API_BASE_URL}/api/contributions`)
      const data = await res.json()
      if (data.success && Array.isArray(data.contributions)) {
        setEntries(data.contributions)
      }
    } catch (err) {
      console.error('Error loading manual entries:', err)
    } finally {
      setLoadingEntries(false)
    }
  }

  useEffect(() => {
    loadContributors()
  }, [selectedRepository])

  useEffect(() => {
    loadEntries()
  }, [])

  // Sync GitHub repositories
  const handleSyncGitHub = async () => {
    setSyncing(true)
    setSyncMessage('')
    setFormError('')

    try {
      const res = await fetch(`${API_BASE_URL}/api/repositories/sync-all`, {
        method: 'POST'
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Sync failed')
      }
      const failedResults = Array.isArray(data.results)
        ? data.results.filter((result: { success?: boolean }) => !result.success)
        : []

      await Promise.all([loadContributors(), loadEntries()])

      if (failedResults.length > 0) {
        const rateLimitedCount = failedResults.filter(
          (result: { status?: number }) => result.status === 429
        ).length

        const rateLimitMessage = rateLimitedCount > 0
          ? ` ${rateLimitedCount} repository/repositories hit GitHub's rate limit (HTTP 429).`
          : ''

        setFormError(
          `${data.message || 'GitHub sync partially completed.'} ${failedResults.length} repository/repositories failed.${rateLimitMessage}`
        )
      } else {
        setSyncMessage(data.message || 'GitHub data synchronized successfully.')
        setTimeout(() => setSyncMessage(''), 4000)
      }
    } catch (err) {
      console.error('Sync error:', err)
      setFormError(err instanceof Error ? err.message : 'Unable to sync with GitHub')
    } finally {
      setSyncing(false)
    }
  }

  // Add manual contribution
  const handleAddContribution = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormError('')
    setFormSuccess('')

    const cleanMember = member.trim()
    const cleanDesc = description.trim()
    if (!cleanMember || !cleanDesc || !date) {
      setFormError('Please fill in member name, description and date.')
      return
    }

    setSaving(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/contributions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member: cleanMember,
          type,
          description: cleanDesc,
          date,
          repository: repository || null,
          hours: Number(hours) || 0,
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success || !data.contribution) {
        throw new Error(data.message || 'Unable to save contribution')
      }

      setEntries(current => [data.contribution, ...current])
      setMember('')
      setType('Code')
      setDescription('')
      setDate(new Date().toISOString().slice(0, 10))
      setRepository('')
      setHours('1.5')
      setFormSuccess('Manual contribution recorded successfully.')

      // Refresh unified contributors
      loadContributors()
      setTimeout(() => setFormSuccess(''), 4000)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save contribution')
    } finally {
      setSaving(false)
    }
  }

  // Delete manual contribution
  const handleDeleteContribution = async (id: number) => {
    if (!window.confirm('Delete this contribution record?')) return
    setFormError('')
    setFormSuccess('')

    try {
      const res = await fetch(`${API_BASE_URL}/api/contributions/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Unable to delete contribution')
      }
      setEntries(current => current.filter(item => item.id !== id))
      setFormSuccess('Contribution record removed.')
      loadContributors()
      setTimeout(() => setFormSuccess(''), 3000)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to delete contribution')
    }
  }

  // Open edit modal
  const openEditModal = (entry: ContributionEntry) => {
    setEditingEntry(entry)
    setEditMember(entry.member)
    setEditType(entry.type)
    setEditDescription(entry.description)
    setEditDate(entry.date)
    setEditRepository(entry.repository || '')
    setEditHours(String(entry.hours || 0))
  }

  // Submit edit
  const handleUpdateContribution = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingEntry) return
    setSaving(true)
    setFormError('')

    try {
      const res = await fetch(`${API_BASE_URL}/api/contributions/${editingEntry.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member: editMember.trim(),
          type: editType,
          description: editDescription.trim(),
          date: editDate,
          repository: editRepository || null,
          hours: Number(editHours) || 0,
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success || !data.contribution) {
        throw new Error(data.message || 'Unable to update contribution')
      }

      setEntries(current => current.map(item => item.id === editingEntry.id ? data.contribution : item))
      setEditingEntry(null)
      setFormSuccess('Contribution updated successfully.')
      loadContributors()
      setTimeout(() => setFormSuccess(''), 3000)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update contribution')
    } finally {
      setSaving(false)
    }
  }

  // Project-aware dashboard statistics
  const selectedManualEntries = selectedRepository === 'all'
    ? entries
    : entries.filter(entry => {
        const selectedRepo = repositories.find(
          repo => `${repo.owner}/${repo.name}` === selectedRepository
        )
        return selectedRepo && (
          entry.repository === selectedRepository ||
          entry.repository === selectedRepo.name
        )
      })

  const selectedRepositoryCount = selectedRepository === 'all'
    ? repositories.length
    : repositories.some(repo => `${repo.owner}/${repo.name}` === selectedRepository) ? 1 : 0

  // Filter contributors
  const filteredContributors = contributors.filter(c => {
    const q = searchTerm.trim().toLowerCase()
    const matchesSearch = !q || c.name.toLowerCase().includes(q) || (c.username && c.username.toLowerCase().includes(q)) || c.role.toLowerCase().includes(q)
    const matchesSource = filterSource === 'all' || c.source === filterSource
    return matchesSearch && matchesSource
  })

  // Filter manual entries
  const filteredEntries = entries.filter(entry => {
    const matchesType = filterType === 'All' || entry.type === filterType
    const q = searchTerm.trim().toLowerCase()
    const matchesSearch = !q || `${entry.member} ${entry.description} ${entry.repository || ''} ${entry.type}`.toLowerCase().includes(q)
    return matchesType && matchesSearch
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
            AUTOMATIC GITHUB & MANUAL TRACKING
          </div>
          <h1 style={{ margin: '12px 0 7px', fontSize: 30, letterSpacing: -1 }}>Contributors</h1>
          <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
            Unified team roster combining automatically analyzed GitHub commits and pull requests with manual work logs.
          </p>
        </div>

        {/* TOP ACTIONS */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className="primary-button"
            disabled={syncing}
            onClick={handleSyncGitHub}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px' }}
          >
            <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />
            <span>{syncing ? 'Syncing GitHub...' : 'Sync GitHub Data'}</span>
          </button>
        </div>
      </section>

      {/* NOTIFICATIONS */}
      {syncMessage && (
        <div style={{
          padding: 14,
          borderRadius: 12,
          background: 'rgba(101,185,156,0.12)',
          border: '1px solid #65b99c',
          color: '#65b99c',
          fontSize: 13,
          marginBottom: 20,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          <CheckCircle2 size={16} />
          {syncMessage}
        </div>
      )}

      {formError && (
        <div style={{
          padding: 14,
          borderRadius: 12,
          background: 'rgba(230,107,120,0.12)',
          border: '1px solid #e66b78',
          color: '#e66b78',
          fontSize: 13,
          marginBottom: 20,
        }}>
          {formError}
        </div>
      )}

      {formSuccess && (
        <div style={{
          padding: 14,
          borderRadius: 12,
          background: 'rgba(101,185,156,0.12)',
          border: '1px solid #65b99c',
          color: '#65b99c',
          fontSize: 13,
          marginBottom: 20,
        }}>
          {formSuccess}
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
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>TEAM CONTRIBUTORS</span>
            <div className="metric-icon purple-icon"><Users size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {contributors.length}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Active across sources</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>GITHUB CONTRIBUTORS</span>
            <div className="metric-icon mint-icon"><GitBranch size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800, color: '#8879e9' }}>
            {contributors.filter(c => c.source === 'github' || c.source === 'both').length}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Synced from repositories</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>MANUAL WORK LOGS</span>
            <div className="metric-icon peach-icon"><Clock size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800, color: '#e6a36f' }}>
            {selectedManualEntries.length}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Research, tests, docs</span>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>CONNECTED REPOS</span>
            <div className="metric-icon blue-icon"><Activity size={16} /></div>
          </div>
          <h2 style={{ fontSize: 32, margin: '12px 0 4px', fontWeight: 800 }}>
            {selectedRepositoryCount}
          </h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Integrated codebases</span>
        </div>
      </section>

      {/* VIEW TABS */}
      <div style={{
        display: 'flex',
        gap: 12,
        marginBottom: 20,
        borderBottom: '1px solid var(--border)',
        paddingBottom: 10,
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('contributors')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'contributors' ? 'rgba(136,121,233,0.15)' : 'transparent',
            color: activeTab === 'contributors' ? '#8879e9' : 'var(--muted)',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Users size={16} />
          Unified Contributors ({contributors.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('manual')}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: activeTab === 'manual' ? 'rgba(136,121,233,0.15)' : 'transparent',
            color: activeTab === 'manual' ? '#8879e9' : 'var(--muted)',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Clock size={16} />
          Manual Work Tracker ({entries.length})
        </button>
      </div>

      {/* TAB 1: UNIFIED CONTRIBUTORS */}
      {activeTab === 'contributors' && (
        <section style={cardStyle}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 20,
          }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17 }}>
                {selectedRepository === 'all' ? 'All Project Contributors' : 'Project Contributors'}
              </h3>
              <p style={{ color: 'var(--muted)', fontSize: 12, margin: '4px 0 0' }}>
                {selectedRepository === 'all'
                  ? 'Unified contributors across all connected repositories.'
                  : `Contributors from ${repositories.find(repo => `${repo.owner}/${repo.name}` === selectedRepository)?.name || 'selected project'} only.`}
              </p>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select
                value={selectedRepository}
                onChange={e => setSelectedRepository(e.target.value)}
                style={{ ...inputStyle, width: 210 }}
                aria-label="Select project"
              >
                <option value="all">All Projects</option>
                {repositories.map(repo => (
                  <option key={repo.id} value={`${repo.owner}/${repo.name}`}>
                    {repo.owner}/{repo.name}
                  </option>
                ))}
              </select>
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search contributors..."
                style={{ ...inputStyle, width: 220 }}
              />
              <select
                value={filterSource}
                onChange={e => setFilterSource(e.target.value as any)}
                style={{ ...inputStyle, width: 160 }}
              >
                <option value="all">All Sources</option>
                <option value="github">GitHub Only</option>
                <option value="manual">Manual Only</option>
                <option value="both">Multi-Source</option>
              </select>
            </div>
          </div>

          {loadingContributors ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading contributors...</p>
          ) : filteredContributors.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 10px', color: 'var(--muted)' }}>
              <Users size={36} style={{ margin: '0 auto 12px' }} />
              <strong style={{ fontSize: 15, color: 'var(--text)' }}>No contributors found</strong>
              <p style={{ fontSize: 12, margin: '6px 0 0' }}>
                Click "Sync GitHub Data" above or add a manual contribution to populate contributors.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {filteredContributors.map((c, index) => (
                <div
                  key={c.username || c.name}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 16,
                    padding: 16,
                    borderRadius: 14,
                    border: '1px solid var(--border)',
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 260, flex: 1 }}>
                    <span style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: 'var(--muted)',
                      width: 22,
                    }}>
                      #{index + 1}
                    </span>

                    {c.avatarUrl ? (
                      <img
                        src={c.avatarUrl}
                        alt={c.name}
                        style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #8879e9, #6d92d5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: 15,
                      }}>
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14 }}>{c.name}</strong>
                        {c.source === 'both' ? (
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: 10,
                            background: 'rgba(230,163,111,0.14)',
                            color: '#e6a36f',
                            fontSize: 10,
                            fontWeight: 700,
                          }}>
                            ⚡ Multi-Source
                          </span>
                        ) : c.source === 'github' ? (
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: 10,
                            background: 'rgba(136,121,233,0.14)',
                            color: '#8879e9',
                            fontSize: 10,
                            fontWeight: 700,
                          }}>
                            GitHub
                          </span>
                        ) : (
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: 10,
                            background: 'rgba(101,185,156,0.14)',
                            color: '#65b99c',
                            fontSize: 10,
                            fontWeight: 700,
                          }}>
                            Manual Log
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4, fontSize: 12, color: 'var(--muted)', flexWrap: 'wrap' }}>
                        <span style={{ color: '#8879e9', fontWeight: 600 }}>{c.role}</span>
                        {c.commitsCount ? <span>{c.commitsCount} commits</span> : null}
                        {c.pullsCount ? <span>{c.pullsCount} PRs</span> : null}
                        {c.manualHours ? <span>{c.manualHours}h non-code</span> : null}
                        <span>{c.percentage}% share</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: 10, color: 'var(--muted)', display: 'block' }}>CONTRIBUTIONS</span>
                      <strong style={{ fontSize: 20, color: 'var(--text)' }}>
                        {c.totalContributions}
                      </strong>
                    </div>

                    {onNavigateToIndividual && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => onNavigateToIndividual(c.username || c.name)}
                        style={{ padding: '8px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        Deep Dive <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MANUAL CONTRIBUTION TRACKING */}
      {activeTab === 'manual' && (
        <>
          {/* ADD CONTRIBUTION FORM */}
          <section style={{ ...cardStyle, marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 20 }}>
              <div className="metric-icon purple-icon"><Plus size={19} /></div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>Log Manual Project Contribution</h3>
                <p style={{ color: 'var(--muted)', fontSize: 12, margin: '5px 0 0' }}>
                  Record non-code work such as research, architectural design, testing, and team meetings.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddContribution}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 15,
              }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>
                  Member name *
                  <input
                    required
                    value={member}
                    disabled={saving}
                    onChange={e => setMember(e.target.value)}
                    placeholder="e.g. Asai Kumaran"
                    style={{ ...inputStyle, marginTop: 8 }}
                  />
                </label>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>
                  Contribution type *
                  <select
                    value={type}
                    disabled={saving}
                    onChange={e => setType(e.target.value as ContributionType)}
                    style={{ ...inputStyle, marginTop: 8 }}
                  >
                    {CONTRIBUTION_TYPES.map(item => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>
                  Hours spent
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="100"
                    value={hours}
                    disabled={saving}
                    onChange={e => setHours(e.target.value)}
                    style={{ ...inputStyle, marginTop: 8 }}
                  />
                </label>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>
                  Date *
                  <input
                    required
                    type="date"
                    value={date}
                    disabled={saving}
                    onChange={e => setDate(e.target.value)}
                    style={{ ...inputStyle, marginTop: 8 }}
                  />
                </label>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>
                  Repository (optional)
                  <select
                    value={repository}
                    disabled={saving}
                    onChange={e => setRepository(e.target.value)}
                    style={{ ...inputStyle, marginTop: 8 }}
                  >
                    <option value="">No repository selected</option>
                    {repositories.map(repo => (
                      <option key={repo.id} value={`${repo.owner}/${repo.name}`}>
                        {repo.owner}/{repo.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{
                  display: 'block',
                  gridColumn: '1 / -1',
                  fontSize: 12,
                  fontWeight: 600,
                }}>
                  Work description *
                  <textarea
                    required
                    rows={3}
                    value={description}
                    disabled={saving}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Describe specific tasks completed, research findings, or validation results..."
                    style={{ ...inputStyle, marginTop: 8, resize: 'vertical', fontFamily: 'inherit' }}
                  />
                </label>
              </div>

              <button
                type="submit"
                className="primary-button"
                style={{ marginTop: 16 }}
                disabled={saving}
              >
                {saving ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
                {saving ? 'Saving...' : 'Add Contribution'}
              </button>
            </form>
          </section>

          {/* MANUAL LOG HISTORY */}
          <section style={cardStyle}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 18,
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>Manual Work Log History</h3>
                <p style={{ color: 'var(--muted)', fontSize: 12, margin: '5px 0 0' }}>
                  {filteredEntries.length} recorded entries
                </p>
              </div>

              <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
                <input
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search work logs..."
                  style={{ ...inputStyle, width: 200 }}
                />
                <select
                  value={filterType}
                  onChange={e => setFilterType(e.target.value)}
                  style={{ ...inputStyle, width: 140 }}
                >
                  <option value="All">All types</option>
                  {CONTRIBUTION_TYPES.map(item => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>
            </div>

            {loadingEntries ? (
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading work logs...</p>
            ) : filteredEntries.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '35px 15px', color: 'var(--muted)' }}>
                <Clock size={32} style={{ margin: '0 auto 10px' }} />
                <strong style={{ display: 'block', color: 'var(--text)', fontSize: 14 }}>
                  {entries.length ? 'No matching work logs' : 'No manual work recorded yet'}
                </strong>
                <p style={{ fontSize: 12, lineHeight: 1.6 }}>
                  {entries.length
                    ? 'Try changing your search query or type filter.'
                    : 'Use the form above to log research, documentation, or testing.'}
                </p>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {filteredEntries.map(entry => (
                  <article key={entry.id} style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 14,
                    padding: 16,
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.02)',
                    flexWrap: 'wrap',
                  }}>
                    <div style={{ minWidth: 260, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14 }}>{entry.member}</strong>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: 20,
                          background: 'rgba(101,185,156,0.14)',
                          color: '#65b99c',
                          fontSize: 10,
                          fontWeight: 700,
                        }}>
                          {entry.type} · {entry.hours || 0}h
                        </span>
                      </div>

                      <p style={{
                        color: 'var(--muted)',
                        fontSize: 13,
                        lineHeight: 1.6,
                        margin: '8px 0',
                        overflowWrap: 'anywhere',
                      }}>
                        {entry.description}
                      </p>

                      <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                        {new Date(`${entry.date}T00:00:00`).toLocaleDateString()}
                        {entry.repository ? ` · ${entry.repository}` : ''}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="plain-icon"
                        title="Edit entry"
                        onClick={() => openEditModal(entry)}
                        style={{ padding: 6, cursor: 'pointer' }}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="plain-icon"
                        title="Delete entry"
                        onClick={() => handleDeleteContribution(entry.id)}
                        style={{ padding: 6, cursor: 'pointer', color: '#e66b78' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* EDIT MODAL */}
      {editingEntry && (
        <div
          onClick={() => setEditingEntry(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 18, 30, 0.6)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 500,
              padding: 24,
              borderRadius: 18,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              boxShadow: '0 24px 80px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ margin: 0 }}>Edit Contribution</h3>
              <button className="icon-button" type="button" onClick={() => setEditingEntry(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateContribution}>
              <div style={{ display: 'grid', gap: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>
                  Member Name
                  <input
                    required
                    value={editMember}
                    onChange={e => setEditMember(e.target.value)}
                    style={{ ...inputStyle, marginTop: 6 }}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>
                    Type
                    <select
                      value={editType}
                      onChange={e => setEditType(e.target.value as ContributionType)}
                      style={{ ...inputStyle, marginTop: 6 }}
                    >
                      {CONTRIBUTION_TYPES.map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>

                  <label style={{ fontSize: 12, fontWeight: 600 }}>
                    Hours
                    <input
                      type="number"
                      step="0.5"
                      value={editHours}
                      onChange={e => setEditHours(e.target.value)}
                      style={{ ...inputStyle, marginTop: 6 }}
                    />
                  </label>
                </div>

                <label style={{ fontSize: 12, fontWeight: 600 }}>
                  Date
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={e => setEditDate(e.target.value)}
                    style={{ ...inputStyle, marginTop: 6 }}
                  />
                </label>

                <label style={{ fontSize: 12, fontWeight: 600 }}>
                  Work Description
                  <textarea
                    required
                    rows={3}
                    value={editDescription}
                    onChange={e => setEditDescription(e.target.value)}
                    style={{ ...inputStyle, marginTop: 6, resize: 'vertical', fontFamily: 'inherit' }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setEditingEntry(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={saving}>
                  {saving ? 'Saving...' : 'Update Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
