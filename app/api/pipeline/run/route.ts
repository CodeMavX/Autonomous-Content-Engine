import { NextResponse } from 'next/server'
import { jobState } from '@/src/pipeline/jobStore'
import { runPipeline } from '@/src/pipeline/orchestrator'

export async function POST() {
  if (jobState.status === 'running') {
    return NextResponse.json({ error: 'Pipeline already running' }, { status: 409 })
  }

  const jobId = Date.now().toString()

  // Fire and forget — Next.js Node.js runtime keeps this alive
  process.nextTick(() => {
    runPipeline(jobId).catch(() => {/* logged inside orchestrator */})
  })

  return NextResponse.json({ jobId })
}
