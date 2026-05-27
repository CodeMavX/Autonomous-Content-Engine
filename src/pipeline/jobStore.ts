export type StageKey = 'strategy' | 'creation' | 'audio' | 'video' | 'distribution'

export type JobState = {
  jobId: string
  status: 'idle' | 'running' | 'done' | 'error'
  stage: StageKey | null
  stagesDone: StageKey[]
  progress: number          // 0-100
  stageDetail: Partial<Record<StageKey, string>>
  result: Record<string, unknown> | null
  error: string | null
  startedAt: number | null
}

const STAGE_WEIGHT: Record<StageKey, number> = {
  strategy: 20, creation: 20, audio: 10, video: 45, distribution: 5,
}

// Persist across Next.js hot reloads
const g = global as Record<string, unknown>
if (!g.__jobStore) {
  g.__jobStore = {
    jobId: '',
    status: 'idle',
    stage: null,
    stagesDone: [],
    progress: 0,
    stageDetail: {},
    result: null,
    error: null,
    startedAt: null,
  } as JobState
}

export const jobState = g.__jobStore as JobState

export function resetJob(jobId: string) {
  Object.assign(jobState, {
    jobId,
    status: 'running',
    stage: null,
    stagesDone: [],
    progress: 0,
    stageDetail: {},
    result: null,
    error: null,
    startedAt: Date.now(),
  })
}

export function setStage(stage: StageKey, detail?: string) {
  jobState.stage = stage
  if (detail) jobState.stageDetail[stage] = detail
  // progress = sum of completed stage weights
  const done = jobState.stagesDone.reduce((s, k) => s + STAGE_WEIGHT[k], 0)
  jobState.progress = Math.min(done, 95)
}

export function completeStage(stage: StageKey, detail?: string) {
  if (detail) jobState.stageDetail[stage] = detail
  if (!jobState.stagesDone.includes(stage)) jobState.stagesDone.push(stage)
  const done = jobState.stagesDone.reduce((s, k) => s + STAGE_WEIGHT[k], 0)
  jobState.progress = Math.min(done, 99)
}

export function finishJob(result: Record<string, unknown>) {
  jobState.status = 'done'
  jobState.progress = 100
  jobState.result = result
  jobState.stage = null
}

export function failJob(error: string) {
  jobState.status = 'error'
  jobState.error = error
  jobState.stage = null
}
