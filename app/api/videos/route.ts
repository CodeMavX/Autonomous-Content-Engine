import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

const OUTPUT_DIR = path.join(process.cwd(), 'output')

export async function GET() {
  try {
    if (!fs.existsSync(OUTPUT_DIR)) return NextResponse.json([])
    const files = fs.readdirSync(OUTPUT_DIR)
      .filter(f => f.endsWith('.mp4'))
      .sort()
      .reverse()
      .slice(0, 20)
      .map(f => {
        const stem = f.replace('.mp4', '')
        const captionPath = path.join(OUTPUT_DIR, `${stem}.txt`)
        const scriptPath = path.join(OUTPUT_DIR, `${stem}.json`)
        const stat = fs.statSync(path.join(OUTPUT_DIR, f))
        return {
          filename: f,
          stem,
          sizeMb: +(stat.size / 1e6).toFixed(1),
          createdAt: stat.mtime.toISOString(),
          caption: fs.existsSync(captionPath) ? fs.readFileSync(captionPath, 'utf-8') : '',
          script: (() => {
            try { return JSON.parse(fs.readFileSync(scriptPath, 'utf-8')) } catch { return null }
          })(),
        }
      })
    return NextResponse.json(files)
  } catch {
    return NextResponse.json([])
  }
}
