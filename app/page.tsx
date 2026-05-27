'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

// ─── Types ────────────────────────────────────────────────────────────────────

type StageKey = 'strategy' | 'creation' | 'audio' | 'video' | 'distribution'
type NavTab   = 'generate' | 'history' | 'outputs' | 'settings'

interface JobState {
  jobId: string
  status: 'idle' | 'running' | 'done' | 'error'
  stage: StageKey | null
  stagesDone: StageKey[]
  progress: number
  stageDetail: Partial<Record<StageKey, string>>
  result: Record<string, unknown> | null
  error: string | null
  startedAt: number | null
}

interface RunRecord {
  runId: string; startedAt: string; finishedAt?: string; success: boolean
  stageReached: string; videoPath: string | null; mediaId: string | null
  publishMode?: string; theme?: string; hook?: string; error: string | null
}

interface HistoryState { runs: RunRecord[]; runCount: number; usedThemes?: string[] }

interface VideoItem {
  filename: string; stem: string; sizeMb: number; createdAt: string; caption: string
  script: { reel?: { title?: string; duration_seconds?: number; scenes?: SceneItem[] }; content_angle?: { pillar?: string; viral_potential?: string } } | null
}

interface SceneItem { scene_id: number; type: string; text: string; duration: number }

interface Settings {
  OPENAI_API_KEY: string; SIMULATION_MODE: string; PUBLISH_HOUR: string
  PUBLISH_MINUTE: string; INSTAGRAM_ACCESS_TOKEN: string; INSTAGRAM_USER_ID: string
}

interface BrandData {
  company: { name: string; tagline: string }
  content_pillars: { pillar: string }[]
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STAGES: { key: StageKey; label: string; desc: string; est: string }[] = [
  { key: 'strategy',     label: 'Strategy',     desc: 'Analyzing brand & pillar',  est: '22s'  },
  { key: 'creation',     label: 'Script',        desc: 'Writing viral script',      est: '18s'  },
  { key: 'audio',        label: 'Audio',         desc: 'Generating voiceover',      est: '12s'  },
  { key: 'video',        label: 'Video',         desc: 'Rendering video',           est: '~90s' },
  { key: 'distribution', label: 'Distribution',  desc: 'Preparing to publish',      est: '~8s'  },
]

const STAGE_WEIGHT: Record<StageKey, number> = {
  strategy: 20, creation: 20, audio: 10, video: 45, distribution: 5,
}

const STAGE_DURATION_MS: Record<StageKey, number> = {
  strategy: 22_000, creation: 18_000, audio: 12_000, video: 90_000, distribution: 8_000,
}

const NAV: { id: NavTab; label: string }[] = [
  { id: 'generate', label: 'Generate'   },
  { id: 'history',  label: 'Run History'},
  { id: 'outputs',  label: 'Outputs'    },
  { id: 'settings', label: 'Settings'   },
]

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function elapsed(t: number | null) {
  if (!t) return ''
  const s = Math.floor((Date.now() - t) / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

function videoUrl(f: string) { return `/api/videos/${encodeURIComponent(f)}` }

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function Sidebar({ activeTab, onTabChange, brand, history, settings }: {
  activeTab: NavTab
  onTabChange: (t: NavTab) => void
  brand: BrandData | null
  history: HistoryState | null
  settings: Settings | null
}) {
  const apiOk  = (settings?.OPENAI_API_KEY?.length ?? 0) > 10
  const igOk   = !!(settings?.INSTAGRAM_ACCESS_TOKEN && settings?.INSTAGRAM_USER_ID)
  const simOff = settings?.SIMULATION_MODE === 'false'

  return (
    <aside className="flex flex-col flex-shrink-0 overflow-y-auto"
      style={{ width: 220, background: 'var(--bg2)', borderRight: '1px solid var(--border)' }}>

      {/* Logo */}
      <div className="px-5 pt-5 pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/omh_logo_white.png" alt="OMH" className="h-9 w-auto select-none mb-2" draggable={false} />
        {brand && <p className="text-xs leading-relaxed" style={{ color: 'var(--text3)' }}>{brand.company.tagline}</p>}
      </div>

      {/* Nav */}
      <nav className="px-3 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
        {NAV.map(item => (
          <button key={item.id} onClick={() => onTabChange(item.id)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium mb-0.5 text-left transition-all"
            style={{
              background: activeTab === item.id ? 'var(--accent-gl)' : 'transparent',
              color: activeTab === item.id ? 'var(--accent-lt)' : 'var(--text2)',
              borderLeft: activeTab === item.id ? '2px solid var(--accent)' : '2px solid transparent',
            }}>
            {item.label}
          </button>
        ))}
      </nav>

      {/* AI Status */}
      <div className="px-4 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
        <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--text3)' }}>AI Status</p>
        <div className="space-y-2">
          <StatusDot ok={apiOk}   label="OpenAI"    okText="Connected"      failText="Not configured" />
          <StatusDot ok={igOk}    label="Instagram"  okText="Connected"      failText="Not configured" />
          <StatusDot ok={simOff}  label="Auto Publish" okText="Enabled"      failText="Simulation mode" />
        </div>
      </div>

      {/* Content Pillars */}
      {brand?.content_pillars && (
        <div className="px-4 py-4 flex-1">
          <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--text3)' }}>Content Pillars</p>
          <ul className="space-y-1.5">
            {brand.content_pillars.map(p => (
              <li key={p.pillar} className="text-xs flex items-center gap-2" style={{ color: 'var(--text2)' }}>
                <span style={{ color: 'var(--accent-lt)', fontSize: 8 }}>▶</span>
                {p.pillar}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Footer */}
      <div className="px-4 py-3 mt-auto" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
            style={{ background: 'var(--accent)', color: '#fff' }}>O</div>
          <div>
            <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>OMH Team</p>
            <p className="text-xs" style={{ color: 'var(--text3)' }}>Pro Plan</p>
          </div>
        </div>
      </div>
    </aside>
  )
}

function StatusDot({ ok, label, okText, failText }: { ok: boolean; label: string; okText: string; failText: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{ background: ok ? 'var(--ok)' : 'var(--text3)' }} />
      <span className="text-xs" style={{ color: 'var(--text2)' }}>
        {label} <span style={{ color: ok ? 'var(--ok)' : 'var(--text3)' }}>{ok ? okText : failText}</span>
      </span>
    </div>
  )
}

// ─── TopBar ───────────────────────────────────────────────────────────────────

function TopBar({ onNewReel, onHistory, activeTab }: { onNewReel: () => void; onHistory: () => void; activeTab: NavTab }) {
  return (
    <div className="flex items-center justify-between px-6 py-3 flex-shrink-0"
      style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
      <p className="text-sm font-semibold capitalize" style={{ color: 'var(--text2)' }}>
        {NAV.find(n => n.id === activeTab)?.label}
      </p>
      <div className="flex items-center gap-2">
        <button onClick={onHistory}
          className="btn-default flex items-center gap-2 px-4 py-1.5 rounded text-sm font-medium">
          View History
        </button>
        <button onClick={onNewReel}
          className="btn-accent flex items-center gap-2 px-4 py-1.5 rounded text-sm font-semibold">
          + New Reel
        </button>
      </div>
    </div>
  )
}

// ─── SpinIcon ─────────────────────────────────────────────────────────────────

function SpinIcon({ size = 13 }: { size?: number }) {
  return (
    <svg className="animate-spin" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"
        strokeLinecap="round" strokeDasharray="50" strokeDashoffset="20" />
    </svg>
  )
}

// ─── Pipeline Panel (right) ───────────────────────────────────────────────────

function PipelinePanel({ job, displayPct, elapStr }: { job: JobState | null; displayPct: number; elapStr: string }) {
  const isRunning = job?.status === 'running'
  const isDone    = job?.status === 'done'
  const isError   = job?.status === 'error'
  const isIdle    = !job || job.status === 'idle'

  const doneCount = job?.stagesDone.length ?? 0
  const total     = STAGES.length

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Generation Pipeline</p>
        <span className="text-xs px-2 py-0.5 rounded-full font-medium"
          style={{
            background: isRunning ? 'var(--ok-gl)' : isDone ? 'var(--accent-gl)' : 'rgba(255,255,255,0.06)',
            color: isRunning ? 'var(--ok)' : isDone ? 'var(--accent-lt)' : 'var(--text3)',
          }}>
          {isRunning ? 'Live' : isDone ? 'Done' : isError ? 'Error' : 'Idle'}
        </span>
      </div>

      {/* Steps */}
      <div className="space-y-1 flex-1">
        {STAGES.map((stage, i) => {
          const done   = job?.stagesDone.includes(stage.key) ?? false
          const active = job?.stage === stage.key && isRunning
          const detail = job?.stageDetail[stage.key]

          return (
            <div key={stage.key}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all"
              style={{
                background: active ? 'var(--accent-gl)' : 'transparent',
                border: `1px solid ${active ? 'rgba(124,58,237,0.3)' : 'transparent'}`,
              }}>
              {/* Step circle */}
              <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                style={{
                  background: done ? 'var(--ok-gl)' : active ? 'var(--accent-gl)' : 'var(--surface2)',
                  border: `1px solid ${done ? 'rgba(34,197,94,0.4)' : active ? 'rgba(124,58,237,0.5)' : 'var(--border2)'}`,
                  color: done ? 'var(--ok)' : active ? 'var(--accent-lt)' : 'var(--text3)',
                }}>
                {done ? '✓' : active ? <SpinIcon size={10} /> : i + 1}
              </div>

              {/* Label */}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold" style={{ color: done || active ? 'var(--text)' : 'var(--text2)' }}>
                  {stage.label}
                </p>
                <p className="text-xs truncate" style={{ color: 'var(--text3)' }}>
                  {active && detail ? detail : stage.desc}
                </p>
              </div>

              {/* Time */}
              <span className="text-xs flex-shrink-0" style={{ color: done ? 'var(--ok)' : 'var(--text3)' }}>
                {done ? '✓' : stage.est}
              </span>
            </div>
          )
        })}
      </div>

      {/* Progress */}
      {(isRunning || isDone || isError) && (
        <div className="mt-4">
          <div className="progress-track">
            <div className={`progress-fill${isError ? ' error' : ''}`} style={{ width: `${displayPct}%` }} />
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-xs" style={{ color: 'var(--text3)' }}>
              {isRunning ? `Step ${doneCount + 1} of ${total}` : isDone ? 'Complete' : 'Failed'}
              {elapStr && ` · ${elapStr}`}
            </span>
            <span className="text-xs font-mono" style={{ color: 'var(--text2)' }}>{displayPct}%</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Preview Panel (right) ────────────────────────────────────────────────────

function PreviewPanel({ job }: { job: JobState | null }) {
  const isDone  = job?.status === 'done'
  const vfile   = isDone && job?.result?.videoPath
    ? String(job.result.videoPath).split(/[\\/]/).pop()!
    : null

  return (
    <div className="flex flex-col">
      <p className="text-sm font-semibold mb-3" style={{ color: 'var(--text)' }}>Reel Preview</p>

      {vfile ? (
        <div className="space-y-2">
          <video src={videoUrl(vfile)} controls className="w-full rounded-lg"
            style={{ border: '1px solid var(--border)', background: '#000' }} />
          <div className="flex gap-2">
            <a href={videoUrl(vfile)} download={vfile}
              className="btn-default flex-1 flex items-center justify-center gap-2 py-2 rounded text-xs font-medium">
              Download
            </a>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center rounded-lg min-h-40"
          style={{ background: 'var(--surface)', border: '1px dashed var(--border2)' }}>
          <p className="text-xs" style={{ color: 'var(--text3)' }}>Preview will appear here</p>
        </div>
      )}
    </div>
  )
}

// ─── Generate Page ────────────────────────────────────────────────────────────

function GeneratePage({ job, history: hist, onStart, onReset, displayPct, elapStr }: {
  job: JobState | null
  history: HistoryState | null
  onStart: () => void
  onReset: () => void
  displayPct: number
  elapStr: string
}) {
  const isRunning = job?.status === 'running'
  const isDone    = job?.status === 'done'
  const isError   = job?.status === 'error'
  const isIdle    = !job || job.status === 'idle'

  const totalRuns  = hist?.runCount ?? 0
  const successful = hist?.runs.filter(r => r.success).length ?? 0
  const failed     = totalRuns - successful
  const rate       = totalRuns ? Math.round(successful / totalRuns * 100) : 0

  const vfile = isDone && job?.result?.videoPath
    ? String(job.result.videoPath).split(/[\\/]/).pop()!
    : null

  return (
    <div className="p-6 space-y-5">

      {/* Hero card */}
      <div className="rounded-xl p-6 relative overflow-hidden"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>

        <div className="relative">
          <span className="badge-accent inline-block text-xs px-2.5 py-1 rounded-full font-semibold mb-3">
            AI POWERED
          </span>
          <h1 className="text-2xl font-bold mb-1.5" style={{ color: 'var(--text)' }}>Generate Viral Reel</h1>
          <p className="text-sm mb-5" style={{ color: 'var(--text2)' }}>
            AI creates script, voice, video, captions, and auto-publishes.
          </p>

          {/* Action buttons */}
          <div className="flex items-center gap-3 px-4 py-3 rounded-lg mb-5 w-fit"
            style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
            {isDone ? (
              <button onClick={onReset}
                className="btn-accent px-5 py-2 rounded text-sm font-semibold">
                Generate Another Reel
              </button>
            ) : isError ? (
              <button onClick={onReset}
                className="btn-accent px-5 py-2 rounded text-sm font-semibold">
                Retry
              </button>
            ) : isRunning ? (
              <button disabled
                className="btn-accent px-5 py-2 rounded text-sm font-semibold opacity-60 flex items-center gap-2">
                <SpinIcon size={12} /> Generating…
              </button>
            ) : (
              <button onClick={onStart}
                className="btn-accent px-5 py-2 rounded text-sm font-semibold">
                Generate Reel
              </button>
            )}
            <span className="text-xs" style={{ color: 'var(--text3)' }}>
              60–120s · No repeat angle within 14 days
            </span>
          </div>

          {/* Inline stats */}
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs" style={{ color: 'var(--text3)' }}>Success Rate</p>
              <p className="text-xl font-bold" style={{ color: 'var(--text)' }}>{rate}%</p>
            </div>
            <div>
              <p className="text-xs" style={{ color: 'var(--text3)' }}>Total Reels</p>
              <p className="text-xl font-bold" style={{ color: 'var(--text)' }}>{totalRuns}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Reels',   value: totalRuns },
          { label: 'Successful',    value: successful },
          { label: 'Failed',        value: failed },
          { label: 'Success Rate',  value: `${rate}%` },
        ].map(m => (
          <div key={m.label} className="rounded-xl px-4 py-3"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <p className="text-xs mb-1" style={{ color: 'var(--text3)' }}>{m.label}</p>
            <p className="text-2xl font-medium" style={{ color: 'var(--text)' }}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* Running progress */}
      {isRunning && (
        <div className="rounded-xl px-4 py-3"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="flex justify-between mb-2">
            <span className="text-xs font-medium" style={{ color: 'var(--text2)' }}>
              Generating… {elapStr && `· ${elapStr}`}
            </span>
            <span className="text-xs font-mono" style={{ color: 'var(--text3)' }}>{displayPct}%</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${displayPct}%` }} />
          </div>
        </div>
      )}

      {/* Result */}
      {isDone && job?.result && (() => {
        const r = job.result
        if (!r.success) return (
          <div className="rounded-xl p-4" style={{ background: 'var(--red-bg)', border: '1px solid var(--red-br)' }}>
            <p className="text-sm font-semibold mb-1" style={{ color: 'var(--red)' }}>
              Pipeline failed at: {String(r.stage_reached ?? '?')}
            </p>
            <pre className="text-xs font-mono overflow-auto max-h-32" style={{ color: '#fca5a5' }}>
              {String(r.error ?? 'Unknown error')}
            </pre>
          </div>
        )
        return (
          <div className="rounded-xl overflow-hidden"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2">
                <span className="badge-green text-xs px-2.5 py-1 rounded-md font-semibold">✓ Complete</span>
                <span className="badge-gray text-xs px-2.5 py-1 rounded-md">{String(r.publishMode ?? 'simulation').toUpperCase()}</span>
              </div>
              <h2 className="text-base font-bold mt-2" style={{ color: 'var(--text)' }}>
                {String(r.hook ?? 'Reel created')}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text3)' }}>
                {String(r.theme ?? '—')} · {String(r.pillar ?? '—')}
              </p>
            </div>

            {vfile && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 p-4">
                <div className="space-y-3">
                  <video src={videoUrl(vfile)} controls className="w-full rounded-lg"
                    style={{ border: '1px solid var(--border)', background: '#000' }} />
                  <a href={videoUrl(vfile)} download={vfile}
                    className="btn-default flex items-center justify-center gap-2 w-full py-2 rounded text-sm font-medium">
                    Download MP4
                  </a>
                </div>
                {r.caption != null && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--text3)' }}>Caption</p>
                    <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed rounded-lg p-3"
                      style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text2)' }}>
                      {String(r.caption)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })()}

      {/* Auto-publish banner */}
      <div className="rounded-xl px-4 py-3 flex items-center justify-between gap-4"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div>
          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Auto Publish</p>
          <p className="text-xs" style={{ color: 'var(--text3)' }}>
            Your reel will be published to Instagram automatically when ready.
          </p>
        </div>
        <span className="badge-gray text-xs px-3 py-1.5 rounded-lg whitespace-nowrap">Manage Settings</span>
      </div>

    </div>
  )
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab() {
  const [history, setHistory] = useState<HistoryState | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen]       = useState<Set<string>>(new Set())

  useEffect(() => {
    fetch('/api/history').then(r => r.json()).then(d => { setHistory(d); setLoading(false) })
  }, [])

  if (loading) return <Spinner />

  const runs    = [...(history?.runs ?? [])].reverse()
  const total   = runs.length
  const success = runs.filter(r => r.success).length

  const toggle = (id: string) => setOpen(p => {
    const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n
  })

  return (
    <div className="p-6 space-y-5">
      <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Run History</h1>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Runs',   value: total },
          { label: 'Successful',   value: success },
          { label: 'Failed',       value: total - success },
          { label: 'Success Rate', value: `${total ? Math.round(success / total * 100) : 0}%` },
        ].map(m => (
          <div key={m.label} className="card px-4 py-3">
            <div className="text-xs font-medium mb-1" style={{ color: 'var(--text3)' }}>{m.label}</div>
            <div className="text-2xl font-medium" style={{ color: 'var(--text)' }}>{m.value}</div>
          </div>
        ))}
      </div>

      {runs.length === 0 ? <EmptyState text="No runs yet." /> : (
        <div className="space-y-2">
          {runs.map(run => {
            const isOpen = open.has(run.runId)
            const vfile  = run.videoPath ? String(run.videoPath).split(/[\\/]/).pop()! : null
            return (
              <div key={run.runId} className="card card-hover overflow-hidden">
                <button onClick={() => toggle(run.runId)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded flex-shrink-0 ${run.success ? 'badge-green' : 'badge-red'}`}>
                    {run.success ? '✓' : '✕'}
                  </span>
                  <span className="text-xs flex-shrink-0" style={{ color: 'var(--text3)' }}>
                    {run.startedAt?.slice(0, 16).replace('T', ' ')}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded badge-accent flex-shrink-0">{run.theme ?? '—'}</span>
                  <span className="text-sm truncate flex-1" style={{ color: 'var(--text)' }}>
                    {run.hook ?? run.error?.slice(0, 60) ?? '—'}
                  </span>
                  <svg className="flex-shrink-0 transition-transform" style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', color: 'var(--text3)' }}
                    width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m6 9 6 6 6-6"/>
                  </svg>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
                    style={{ borderTop: '1px solid var(--border)' }}>
                    <div className="pt-4 space-y-2">
                      <InfoRow label="Hook"  value={run.hook ?? '—'} />
                      <InfoRow label="Run ID" value={run.runId} mono />
                      <InfoRow label="Stage"  value={run.stageReached} />
                      <InfoRow label="Mode"   value={run.publishMode ?? '—'} />
                      {run.error && <div className="text-xs rounded-lg px-3 py-2 badge-red">{run.error}</div>}
                    </div>
                    {vfile && (
                      <div className="pt-4">
                        <video src={videoUrl(vfile)} controls className="w-full rounded-lg"
                          style={{ border: '1px solid var(--border)', background: '#000' }} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Outputs Tab ──────────────────────────────────────────────────────────────

function OutputsTab() {
  const [videos, setVideos] = useState<VideoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen]     = useState<Set<string>>(new Set())

  useEffect(() => {
    fetch('/api/videos').then(r => r.json()).then(d => { setVideos(d); setLoading(false) })
  }, [])

  if (loading) return <Spinner />

  const toggle = (s: string) => setOpen(p => {
    const n = new Set(p); n.has(s) ? n.delete(s) : n.add(s); return n
  })

  return (
    <div className="p-6 space-y-5">
      <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Outputs</h1>
      {videos.length === 0 ? <EmptyState text="No output files yet." /> : (
        <>
          <p className="text-xs" style={{ color: 'var(--text3)' }}>{videos.length} reel(s)</p>
          <div className="space-y-2">
            {videos.map(v => {
              const isOpen = open.has(v.stem)
              const reel   = v.script?.reel
              const angle  = v.script?.content_angle
              return (
                <div key={v.stem} className="card card-hover overflow-hidden">
                  <button onClick={() => toggle(v.stem)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left">
                    <span className="text-xs flex-shrink-0" style={{ color: 'var(--text3)' }}>
                      {new Date(v.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-sm font-mono truncate flex-1" style={{ color: 'var(--text)' }}>{v.stem}</span>
                    <span className="text-xs badge-accent px-2 py-0.5 rounded">{v.sizeMb} MB</span>
                    <svg className="flex-shrink-0 transition-transform" style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', color: 'var(--text3)' }}
                      width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </button>
                  {isOpen && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 px-4 pb-5"
                      style={{ borderTop: '1px solid var(--border)', paddingTop: '1.25rem' }}>
                      <div className="space-y-3">
                        <video src={videoUrl(v.filename)} controls className="w-full rounded-lg"
                          style={{ border: '1px solid var(--border)', background: '#000' }} />
                        <a href={videoUrl(v.filename)} download={v.filename}
                          className="btn-default flex items-center justify-center gap-2 w-full py-2 rounded text-sm font-medium">
                          Download MP4
                        </a>
                        {reel && (
                          <div className="space-y-1">
                            <InfoRow label="Title"    value={reel.title ?? '—'} />
                            <InfoRow label="Duration" value={`${reel.duration_seconds}s`} />
                            <InfoRow label="Pillar"   value={angle?.pillar ?? '—'} />
                          </div>
                        )}
                      </div>
                      {v.caption && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--text3)' }}>Caption</p>
                          <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed rounded-lg p-4"
                            style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text2)' }}>
                            {v.caption}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

// ─── Settings Tab ─────────────────────────────────────────────────────────────

function SettingsTab() {
  const [s, setS]       = useState<Settings>({
    OPENAI_API_KEY: '', SIMULATION_MODE: 'true', PUBLISH_HOUR: '9',
    PUBLISH_MINUTE: '0', INSTAGRAM_ACCESS_TOKEN: '', INSTAGRAM_USER_ID: '',
  })
  const [brand, setBrand]     = useState<{ raw: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving]   = useState(false)
  const [saved, setSaved]     = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [showBrand, setShowBrand] = useState(false)

  useEffect(() => {
    Promise.all([
      fetch('/api/settings').then(r => r.json()),
      fetch('/api/brand').then(r => r.json()),
    ]).then(([sv, b]) => { setS(sv); setBrand(b); setLoading(false) })
  }, [])

  const set  = (k: keyof Settings, v: string) => setS(p => ({ ...p, [k]: v }))
  const save = async () => {
    setSaving(true)
    await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) })
    setSaving(false); setSaved(true); setTimeout(() => setSaved(false), 3000)
  }

  if (loading) return <Spinner />

  const inputStyle = { background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }
  const inputCls   = 'flex-1 rounded px-4 py-2.5 text-sm font-mono outline-none w-full'

  return (
    <div className="p-6 space-y-5">
      <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Settings</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">

          <FormSection title="OpenAI">
            <FormRow label="API Key" hint="platform.openai.com/api-keys">
              <div className="relative flex-1">
                <input type={showKey ? 'text' : 'password'} value={s.OPENAI_API_KEY}
                  onChange={e => set('OPENAI_API_KEY', e.target.value)}
                  placeholder="sk-proj-…" className={inputCls + ' pr-16'} style={inputStyle} />
                <button onClick={() => setShowKey(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: 'var(--text3)' }}>
                  {showKey ? 'Hide' : 'Show'}
                </button>
              </div>
            </FormRow>
          </FormSection>

          <FormSection title="Instagram">
            <FormRow label="Access Token" hint="Long-lived IG token">
              <input type="password" value={s.INSTAGRAM_ACCESS_TOKEN}
                onChange={e => set('INSTAGRAM_ACCESS_TOKEN', e.target.value)}
                placeholder="Leave blank for Simulation Mode" className={inputCls} style={inputStyle} />
            </FormRow>
            <FormRow label="User ID" hint="IG Business account ID">
              <input type="text" value={s.INSTAGRAM_USER_ID}
                onChange={e => set('INSTAGRAM_USER_ID', e.target.value)}
                placeholder="17841…" className={inputCls} style={inputStyle} />
            </FormRow>
          </FormSection>

          <FormSection title="Pipeline">
            <FormRow label="Simulation Mode" hint="true = skip real Instagram posting">
              <select value={s.SIMULATION_MODE} onChange={e => set('SIMULATION_MODE', e.target.value)}
                className="rounded px-4 py-2.5 text-sm outline-none" style={inputStyle}>
                <option value="true">true — safe testing</option>
                <option value="false">false — live posting</option>
              </select>
            </FormRow>
            <FormRow label="Publish Hour" hint="0–23">
              <input type="number" min={0} max={23} value={s.PUBLISH_HOUR}
                onChange={e => set('PUBLISH_HOUR', e.target.value)}
                className="w-24 rounded px-4 py-2.5 text-sm outline-none" style={inputStyle} />
            </FormRow>
            <FormRow label="Publish Minute" hint="0–59">
              <input type="number" min={0} max={59} value={s.PUBLISH_MINUTE}
                onChange={e => set('PUBLISH_MINUTE', e.target.value)}
                className="w-24 rounded px-4 py-2.5 text-sm outline-none" style={inputStyle} />
            </FormRow>
          </FormSection>

          <div className="flex items-center gap-3 px-4 py-3 rounded-lg"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <button onClick={save} disabled={saving}
              className={`btn-default px-5 py-2 rounded text-sm font-semibold${saving ? ' opacity-50' : ''}`}>
              {saved ? 'Saved' : saving ? 'Saving…' : 'Save Settings'}
            </button>
            {saved && <span className="text-xs" style={{ color: 'var(--text3)' }}>Settings saved to .env.local</span>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>Status</p>
            <StatusDot ok={(s.OPENAI_API_KEY?.length ?? 0) > 10} label="OpenAI"    okText="Connected"  failText="Not configured" />
            <StatusDot ok={!!(s.INSTAGRAM_ACCESS_TOKEN && s.INSTAGRAM_USER_ID)}
              label="Instagram" okText="Connected"  failText="Not configured" />
          </div>
          {brand?.raw && (
            <div className="card p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>Brand Identity</p>
              <p className="text-xs" style={{ color: 'var(--text3)' }}>Edit config/brand_identity.json to change.</p>
              <button onClick={() => setShowBrand(v => !v)}
                className="text-xs underline" style={{ color: 'var(--text3)' }}>
                {showBrand ? 'Hide' : 'View'} brand_identity.json
              </button>
              {showBrand && (
                <pre className="text-xs rounded-lg p-3 overflow-auto max-h-72 font-mono leading-relaxed"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text3)' }}>
                  {brand.raw}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Shared components ────────────────────────────────────────────────────────

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
        <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text3)' }}>{title}</p>
      </div>
      <div className="divide-y" style={{ ['--tw-divide-opacity' as string]: '1' }}>{children}</div>
    </div>
  )
}

function FormRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 px-5 py-4" style={{ borderTop: '1px solid var(--border)' }}>
      <div className="w-36 flex-shrink-0 pt-2">
        <div className="text-sm font-medium" style={{ color: 'var(--text)' }}>{label}</div>
        {hint && <div className="text-xs mt-0.5" style={{ color: 'var(--text3)' }}>{hint}</div>}
      </div>
      <div className="flex-1 flex items-center gap-2">{children}</div>
    </div>
  )
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start gap-3 px-4 py-2">
      <span className="text-xs w-20 flex-shrink-0 pt-0.5" style={{ color: 'var(--text3)' }}>{label}</span>
      <span className={`text-sm break-all ${mono ? 'font-mono text-xs' : ''}`} style={{ color: 'var(--text2)' }}>{value}</span>
    </div>
  )
}

function Spinner() {
  return (
    <div className="flex items-center justify-center py-20 gap-3" style={{ color: 'var(--text3)' }}>
      <SpinIcon size={16} /> <span className="text-sm">Loading…</span>
    </div>
  )
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-xl p-12 text-center" style={{ background: 'var(--surface)', border: '1px dashed var(--border2)' }}>
      <p className="text-sm" style={{ color: 'var(--text3)' }}>{text}</p>
    </div>
  )
}

// ─── Main layout ──────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const [tab, setTab]           = useState<NavTab>('generate')
  const [brand, setBrand]       = useState<BrandData | null>(null)
  const [history, setHistory]   = useState<HistoryState | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [job, setJob]           = useState<JobState | null>(null)
  const [elapStr, setElapStr]   = useState('')
  const [displayPct, setDisplayPct] = useState(0)

  const pollRef       = useRef<ReturnType<typeof setInterval> | null>(null)
  const clockRef      = useRef<ReturnType<typeof setInterval> | null>(null)
  const animFrameRef  = useRef<number | null>(null)
  const jobRef        = useRef<JobState | null>(null)
  const stageStartRef = useRef<number>(0)
  const prevStageRef  = useRef<StageKey | null>(null)
  const displayRef    = useRef(0)

  const fetchStatus = useCallback(async () => {
    const data: JobState = await fetch('/api/pipeline/status').then(r => r.json())
    setJob(data)
    if (data.status !== 'running') {
      clearInterval(pollRef.current!);  pollRef.current  = null
      clearInterval(clockRef.current!); clockRef.current = null
      setElapStr('')
    }
  }, [])

  useEffect(() => { jobRef.current = job
    if (job?.stage && job.stage !== prevStageRef.current) { stageStartRef.current = Date.now(); prevStageRef.current = job.stage }
    if (!job || job.status === 'idle') { displayRef.current = 0; setDisplayPct(0); prevStageRef.current = null }
  }, [job])

  useEffect(() => {
    const cancel = () => { if (animFrameRef.current !== null) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null } }
    if (job?.status === 'done') { cancel(); displayRef.current = 100; setDisplayPct(100); return }
    if (job?.status !== 'running') { cancel(); return }
    const tick = () => {
      const j = jobRef.current
      if (j?.status === 'running' && j.stage) {
        const donePct = j.stagesDone.reduce((s, k) => s + STAGE_WEIGHT[k], 0)
        const sw = STAGE_WEIGHT[j.stage], sd = STAGE_DURATION_MS[j.stage]
        const fill = (1 - Math.exp(-((Date.now() - stageStartRef.current) / sd) * 2.5)) * sw * 0.88
        const target = Math.min(donePct + fill, 99)
        if (target > displayRef.current) displayRef.current += (target - displayRef.current) * 0.04
        setDisplayPct(Math.round(displayRef.current))
      }
      animFrameRef.current = requestAnimationFrame(tick)
    }
    animFrameRef.current = requestAnimationFrame(tick)
    return cancel
  }, [job?.status])

  useEffect(() => { fetchStatus() }, [fetchStatus])

  useEffect(() => {
    if (job?.status === 'running' && job.startedAt) {
      if (!clockRef.current) clockRef.current = setInterval(() => setElapStr(elapsed(job.startedAt)), 1000)
    } else { clearInterval(clockRef.current!); clockRef.current = null; setElapStr('') }
  }, [job?.status, job?.startedAt])

  useEffect(() => () => {
    clearInterval(pollRef.current!)
    clearInterval(clockRef.current!)
    if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current)
  }, [])

  useEffect(() => {
    fetch('/api/brand').then(r => r.json()).then(d => setBrand(d.data))
    fetch('/api/history').then(r => r.json()).then(setHistory)
    fetch('/api/settings').then(r => r.json()).then(setSettings)
  }, [])

  const start = async () => {
    const res = await fetch('/api/pipeline/run', { method: 'POST' })
    if (!res.ok) { alert((await res.json()).error ?? 'Failed to start'); return }
    setTab('generate')
    await fetchStatus()
    pollRef.current = setInterval(fetchStatus, 1000)
  }

  const reset = async () => {
    await fetch('/api/pipeline/reset', { method: 'POST' })
    await fetchStatus()
    fetch('/api/history').then(r => r.json()).then(setHistory)
  }

  const showRightPanel = tab === 'generate'

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg)' }}>

      {/* Sidebar */}
      <Sidebar activeTab={tab} onTabChange={setTab} brand={brand} history={history} settings={settings} />

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar onNewReel={start} onHistory={() => setTab('history')} activeTab={tab} />
        <main className="flex-1 overflow-y-auto">
          {tab === 'generate' && (
            <GeneratePage job={job} history={history} onStart={start} onReset={reset}
              displayPct={displayPct} elapStr={elapStr} />
          )}
          {tab === 'history'  && <HistoryTab />}
          {tab === 'outputs'  && <OutputsTab />}
          {tab === 'settings' && <SettingsTab />}
        </main>
      </div>

      {/* Right panel */}
      {showRightPanel && (
        <aside className="flex-shrink-0 flex flex-col overflow-y-auto"
          style={{ width: 320, background: 'var(--bg2)', borderLeft: '1px solid var(--border)' }}>
          <div className="p-5 flex-1 space-y-6">
            <PipelinePanel job={job} displayPct={displayPct} elapStr={elapStr} />
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1.25rem' }}>
              <PreviewPanel job={job} />
            </div>
          </div>
        </aside>
      )}

    </div>
  )
}
