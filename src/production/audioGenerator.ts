import OpenAI from 'openai'
import fs from 'fs'
import path from 'path'
import { logger } from '../lib/logger'

export class AudioGenerator {
  private client: OpenAI
  private outputDir: string

  constructor(outputDir?: string, apiKey?: string) {
    this.client = new OpenAI({ apiKey: apiKey ?? process.env.OPENAI_API_KEY })
    this.outputDir = outputDir ?? path.join(process.cwd(), 'output')
    fs.mkdirSync(this.outputDir, { recursive: true })
  }

  async generate(text: string, filenameStem: string): Promise<string> {
    logger.info(`Generating TTS audio (${text.length} chars) …`)
    const response = await this.client.audio.speech.create({
      model: 'tts-1-hd',   // HD model — far more natural than tts-1
      voice: 'nova',        // Energetic, engaging — ideal for social media reels
      input: text,
      response_format: 'mp3',
      speed: 0.95,          // Slightly deliberate pace = more authoritative
    })
    const buffer = Buffer.from(await response.arrayBuffer())
    const outPath = path.join(this.outputDir, `${filenameStem}.mp3`)
    fs.writeFileSync(outPath, buffer)
    logger.info(`Audio saved: ${path.basename(outPath)} (${(buffer.length / 1024).toFixed(0)} KB)`)
    return outPath
  }
}
