import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

const ENV_PATH = path.join(process.cwd(), '.env.local')
const KEYS = [
  'OPENAI_API_KEY',
  'SIMULATION_MODE',
  'PUBLISH_HOUR',
  'PUBLISH_MINUTE',
  'INSTAGRAM_ACCESS_TOKEN',
  'INSTAGRAM_USER_ID',
]

function readEnv(): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(KEYS.map(k => [k, '']))
  if (!fs.existsSync(ENV_PATH)) return out
  for (const line of fs.readFileSync(ENV_PATH, 'utf-8').split('\n')) {
    const [k, ...rest] = line.split('=')
    if (k && KEYS.includes(k.trim())) out[k.trim()] = rest.join('=').trim()
  }
  return out
}

export async function GET() {
  return NextResponse.json(readEnv())
}

export async function POST(req: Request) {
  const body: Record<string, string> = await req.json()
  const current = readEnv()
  const merged = { ...current, ...body }
  const content = KEYS.map(k => `${k}=${merged[k] ?? ''}`).join('\n') + '\n'
  fs.writeFileSync(ENV_PATH, content)
  return NextResponse.json({ ok: true })
}
