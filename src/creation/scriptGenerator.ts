import OpenAI from 'openai'
import fs from 'fs'
import path from 'path'
import { logger } from '../lib/logger'
import type { ContentAngle } from '../strategy/contentStrategist'

const BRAND_PATH = path.join(process.cwd(), 'config', 'brand_identity.json')

export interface Scene {
  scene_id: number
  type: 'hook' | 'problem' | 'insight' | 'cta'
  text: string
  sub_text?: string
  duration: number
  colors: [string, string]
}

export interface ReelScript {
  content_angle: ContentAngle
  reel: {
    title: string
    duration_seconds: number
    scenes: Scene[]
    voiceover_script: string
    caption: string
  }
}

export class ScriptGenerator {
  private client: OpenAI
  private brand: Record<string, unknown>

  constructor(apiKey?: string) {
    this.client = new OpenAI({ apiKey: apiKey ?? process.env.OPENAI_API_KEY })
    this.brand = JSON.parse(fs.readFileSync(BRAND_PATH, 'utf-8'))
  }

  private buildSystemPrompt(): string {
    const brandStr = JSON.stringify(this.brand, null, 2)
    return `BRAND IDENTITY:\n\n${brandStr}\n\n` +
      `You are the Creative Director for OMH (Online Marketing Heroes). ` +
      `You write Instagram Reel scripts that feel like insider secrets, not ads. ` +
      `Scripts are tight, punchy, and respect the viewer's time. ` +
      `Voiceovers are written FOR THE EAR — spoken English, natural rhythm, conversational cadence. ` +
      `They sound like a sharp, confident friend, not a corporate narrator or a bullet-point list. ` +
      `Punctuation (commas, em-dashes, ellipses) is used deliberately to control pacing and breath. ` +
      `Captions are SEO-optimized with the right hashtag mix.`
  }

  async generateScript(angle: ContentAngle): Promise<ReelScript> {
    const prompt = `Create a complete, production-ready Instagram Reel script for OMH (Online Marketing Heroes).

CONTENT ANGLE:
- Theme: ${angle.theme}
- Pillar: ${angle.pillar}
- Hook: ${angle.hook}
- Sub-hook: ${angle.sub_hook}
- Format: ${angle.format_type}
- Talking points: ${JSON.stringify(angle.talking_points)}
- Why now: ${angle.why_now}

REQUIREMENTS:
- Exactly 6 scenes, total 28 seconds
- Scene 1 (hook): 3s — the scroll-stopping opening statement
- Scenes 2-5 (content): 5s each — build the insight with specifics
- Scene 6 (CTA): 5s — clear next step tied to our primary CTA
- Colors: use OMH's green palette (#0a0f0a, #0f1a0f, #14532d, #16a34a, #22c55e, #111827)
- Caption: 150-200 words, 3 hook lines, 5-7 bullet insights, CTA, 20-25 hashtags

VOICEOVER SCRIPT RULES (critical for professional audio):
- Write for speech, not for reading. Use conversational, broadcast-style language.
- Use natural pacing cues: commas for brief pauses, em-dashes for emphasis breaks, ellipses for dramatic pauses.
- Avoid lists read aloud. Instead connect ideas with "and", "but", "here's the thing", "so".
- Each sentence should have a clear rhythm — vary short punchy sentences with longer flowing ones.
- Total script should fill ~25–27 seconds when spoken at a measured pace (roughly 130–140 words).
- NO filler words (um, uh, like, basically, literally). No corporate buzzwords.
- The listener should feel like a smart friend is letting them in on a secret.

Return ONLY valid JSON (no markdown):
{
  "reel": {
    "title": "reel title",
    "duration_seconds": 28,
    "scenes": [
      {
        "scene_id": 1,
        "type": "hook",
        "text": "Main headline text (ALL CAPS, punchy, max 6 words)",
        "sub_text": "Supporting line or stat",
        "duration": 3,
        "colors": ["#hex1", "#hex2"]
      }
    ],
    "voiceover_script": "Full natural-language voiceover for all 6 scenes",
    "caption": "Full Instagram caption with hashtags"
  }
}`

    const resp = await this.client.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: this.buildSystemPrompt() },
        { role: 'user', content: prompt },
      ],
      temperature: 0.8,
      max_tokens: 3000,
    })

    let raw = resp.choices[0].message.content ?? ''
    if (raw.startsWith('```')) {
      raw = raw.split('```')[1].replace(/^json/, '').trim()
      raw = raw.split('```')[0].trim()
    }
    const data = JSON.parse(raw)
    logger.info(`Creation: "${data.reel.title}" (${data.reel.scenes.length} scenes)`)
    return { content_angle: angle, reel: data.reel }
  }
}
