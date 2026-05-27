import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

const BRAND_PATH = path.join(process.cwd(), 'config', 'brand_identity.json')

export async function GET() {
  try {
    const raw = fs.readFileSync(BRAND_PATH, 'utf-8')
    return NextResponse.json({ raw, data: JSON.parse(raw) })
  } catch {
    return NextResponse.json({ error: 'Could not read brand_identity.json' }, { status: 500 })
  }
}
