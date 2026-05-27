import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

const STATE_PATH = path.join(process.cwd(), 'output', 'pipeline_state.json')

export async function GET() {
  try {
    if (!fs.existsSync(STATE_PATH)) return NextResponse.json({ runs: [], runCount: 0 })
    const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'))
    return NextResponse.json(state)
  } catch {
    return NextResponse.json({ runs: [], runCount: 0 })
  }
}
