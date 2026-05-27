import { NextResponse } from 'next/server'
import { jobState } from '@/src/pipeline/jobStore'

export async function POST() {
  Object.assign(jobState, {
    jobId: '',
    status: 'idle',
    stage: null,
    stagesDone: [],
    progress: 0,
    stageDetail: {},
    result: null,
    error: null,
    startedAt: null,
  })
  return NextResponse.json({ ok: true })
}
