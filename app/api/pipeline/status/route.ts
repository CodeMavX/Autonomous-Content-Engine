import { NextResponse } from 'next/server'
import { jobState } from '@/src/pipeline/jobStore'

export async function GET() {
  return NextResponse.json(jobState)
}
