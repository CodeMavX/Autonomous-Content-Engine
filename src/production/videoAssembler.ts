import { createCanvas, loadImage } from '@napi-rs/canvas'
import type { SKRSContext2D } from '@napi-rs/canvas'
import ffmpeg from 'fluent-ffmpeg'
import ffmpegStatic from 'ffmpeg-static'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { logger } from '../lib/logger'
import type { ReelScript, Scene } from '../creation/scriptGenerator'

ffmpeg.setFfmpegPath(ffmpegStatic!)

const WIDTH = 1080
const HEIGHT = 1920
const FPS = 30

function wrapText(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

function stripEmoji(text: string): string {
  return text.replace(/[\u{1F300}-\u{1FAFF}\u{2702}-\u{27B0}\u{24C2}-\u{1F251}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '').trim()
}

async function renderSceneFrame(scene: Scene, brandName = 'OMH', logoPath?: string): Promise<Buffer> {
  const canvas = createCanvas(WIDTH, HEIGHT)
  const ctx = canvas.getContext('2d')

  // Gradient background
  const colors = scene.colors ?? ['#0a0f0a', '#0f1a0f']
  const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  grad.addColorStop(0, colors[0])
  grad.addColorStop(1, colors[1])
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  const text = stripEmoji(scene.text ?? '')
  const subText = stripEmoji(scene.sub_text ?? '')
  const maxW = WIDTH - 160

  // Headline
  ctx.font = 'bold 80px Arial'
  ctx.textAlign = 'center'
  const lines = wrapText(ctx, text, maxW)
  const lineH = 96
  const subH = subText ? 60 : 0
  const blockH = lines.length * lineH + (subText ? 30 + subH : 0)
  let y = (HEIGHT - blockH) / 2

  for (const line of lines) {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.fillText(line, WIDTH / 2 + 3, y + 3)
    // Text
    ctx.fillStyle = '#ffffff'
    ctx.fillText(line, WIDTH / 2, y)
    y += lineH
  }

  // Sub-text
  if (subText) {
    y += 20
    if (scene.type === 'cta') {
      ctx.font = 'bold 56px Arial'
      ctx.fillStyle = '#fcd34d'
    } else {
      ctx.font = '48px Arial'
      ctx.fillStyle = '#d1d5db'
    }
    ctx.fillText(subText, WIDTH / 2, y)
  }

  // CTA scene: logo or text badge
  if (scene.type === 'cta') {
    if (logoPath && fs.existsSync(logoPath)) {
      try {
        const logo = await loadImage(logoPath)
        const maxLogoW = 420, maxLogoH = 120
        const ratio = Math.min(maxLogoW / logo.width, maxLogoH / logo.height)
        const lw = logo.width * ratio, lh = logo.height * ratio
        const lx = (WIDTH - lw) / 2, ly = HEIGHT - lh - 140
        ctx.drawImage(logo, lx, ly, lw, lh)
      } catch {
        // Fall through to text badge
        ctx.font = 'bold 56px Arial'
        ctx.textAlign = 'center'
        const bw = ctx.measureText(brandName).width
        const bh = 56
        const bx = (WIDTH - bw) / 2 - 20
        const by = HEIGHT - 220
        ctx.fillStyle = '#16a34a'
        ctx.beginPath()
        ctx.roundRect(bx, by - bh, bw + 40, bh + 28, 30)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillText(brandName, WIDTH / 2, by)
      }
    } else {
      // Text badge
      ctx.font = 'bold 56px Arial'
      ctx.textAlign = 'center'
      const bw = ctx.measureText(brandName).width
      const bh = 56
      const bx = (WIDTH - bw) / 2 - 20
      const by = HEIGHT - 220
      ctx.fillStyle = '#16a34a'
      ctx.beginPath()
      ctx.roundRect(bx, by - bh, bw + 40, bh + 28, 30)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(brandName, WIDTH / 2, by)
    }
  }

  // Scene indicator dots
  ctx.font = '28px Arial'
  ctx.fillStyle = 'rgba(200,200,200,0.7)'
  ctx.textAlign = 'center'
  const dots = Array.from({length: 6}, (_, i) => i + 1 === scene.scene_id ? '*' : '-').join('  ')
  ctx.fillText(dots, WIDTH / 2, HEIGHT - 100)

  return canvas.toBuffer('image/png')
}

export class VideoAssembler {
  private outputDir: string
  private brandName: string

  constructor(outputDir?: string, brandName = 'OMH') {
    this.outputDir = outputDir ?? path.join(process.cwd(), 'output')
    this.brandName = brandName
    fs.mkdirSync(this.outputDir, { recursive: true })
  }

  async assemble(script: ReelScript, audioPath: string, filenameStem: string): Promise<string> {
    const scenes = script.reel.scenes
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omh-frames-'))
    const logoPath = path.join(process.cwd(), 'public', 'omh_logo_white.png')
    const outputPath = path.join(this.outputDir, `${filenameStem}.mp4`)

    logger.info(`Rendering ${scenes.length} scene frames …`)
    const framePaths: string[] = []

    for (const scene of scenes) {
      const buf = await renderSceneFrame(scene, this.brandName, logoPath)
      const framePath = path.join(tmpDir, `scene_${scene.scene_id}.png`)
      fs.writeFileSync(framePath, buf)
      framePaths.push(framePath)
      logger.debug(`Scene ${scene.scene_id} rendered`)
    }

    logger.info('Assembling MP4 with FFmpeg …')
    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg()

      // Add each frame as a looped input
      for (let i = 0; i < scenes.length; i++) {
        cmd.input(framePaths[i]).inputOptions(['-loop', '1', '-t', String(scenes[i].duration)])
      }
      // Add audio
      cmd.input(audioPath)

      // Build concat filter
      const n = scenes.length
      const concatInputs = Array.from({length: n}, (_, i) => `[${i}:v]`).join('')
      const filterComplex = `${concatInputs}concat=n=${n}:v=1:a=0[outv]`

      cmd
        .complexFilter(filterComplex)
        .outputOptions([
          '-map', '[outv]',
          '-map', `${n}:a`,
          '-c:v', 'libx264',
          '-c:a', 'aac',
          '-crf', '23',
          '-preset', 'fast',
          '-profile:v', 'baseline',
          '-level', '3.1',
          '-movflags', '+faststart',
          '-shortest',
          '-pix_fmt', 'yuv420p',
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err: Error) => reject(err))
        .run()
    })

    // Cleanup temp frames
    fs.rmSync(tmpDir, { recursive: true, force: true })

    const sizeMB = (fs.statSync(outputPath).size / 1024 / 1024).toFixed(1)
    logger.info(`Video ready: ${path.basename(outputPath)} (${sizeMB} MB)`)
    return outputPath
  }
}

// Suppress unused import warning
void FPS
