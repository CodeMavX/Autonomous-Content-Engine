import OpenAI from 'openai'
import fs from 'fs'
import path from 'path'
import { logger } from '../lib/logger'

const BRAND_PATH = path.join(process.cwd(), 'config', 'brand_identity.json')

export interface ContentAngle {
  theme: string
  pillar: string
  hook: string
  sub_hook: string
  viral_potential: string
  format_type: string
  talking_points: string[]
  why_now: string
  selection_rationale?: string
}

export class ContentStrategist {
  private client: OpenAI
  private brand: Record<string, unknown>
  private brandStr: string

  constructor(apiKey?: string) {
    this.client = new OpenAI({ apiKey: apiKey ?? process.env.OPENAI_API_KEY })
    this.brand = JSON.parse(fs.readFileSync(BRAND_PATH, 'utf-8'))
    this.brandStr = JSON.stringify(this.brand, null, 2)
  }

  private buildSystemPrompt(): string {
    return `BRAND IDENTITY (single source of truth):\n\n${this.brandStr}\n\n` +
      `You are the Chief Content Strategist for OMH (Online Marketing Heroes). ` +
      `Your job is to generate Instagram Reel content angles that are hyper-relevant, scroll-stopping, and brand-aligned. ` +
      `You think like a viral content creator with deep digital marketing expertise. ` +
      `Every angle must: (1) hook in under 3 seconds, (2) deliver real value in 28 seconds, ` +
      `(3) feel native to Instagram (not an ad), (4) advance one of the five content pillars.`
  }

  async generateContentAngle(usedThemes: string[] = []): Promise<ContentAngle> {
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    const avoidSection = usedThemes.length
      ? `\n\nAVOID these themes (used recently):\n${usedThemes.slice(-7).map(t => `  - ${t}`).join('\n')}`
      : ''

    const prompt = `Today is ${today}.

Generate 5 distinct Instagram Reel content angles for OMH (Online Marketing Heroes) and select the SINGLE BEST one for today.

Each angle must:
- Map to exactly one content pillar from our brand identity
- Have a scroll-stopping hook (max 8 words) that makes a busy business owner stop scrolling
- Deliver a clear, actionable insight in 28 seconds
- Feel timely and culturally relevant
- NOT be generic — be specific, bold, and data-driven
${avoidSection}

Return ONLY valid JSON (no markdown) in this exact structure:
{
  "candidates": [
    {
      "theme": "short-slug",
      "pillar": "exact pillar name from brand identity",
      "hook": "Hook text ≤ 8 words",
      "sub_hook": "Follow-up line ≤ 12 words",
      "viral_potential": "high|medium",
      "format_type": "stat-reveal|myth-bust|how-to|story|comparison",
      "talking_points": ["Point 1", "Point 2", "Point 3"],
      "why_now": "1-sentence reason this is timely"
    }
  ],
  "selected": {
    "theme": "slug",
    "pillar": "pillar name",
    "hook": "Hook text",
    "sub_hook": "Sub-hook text",
    "viral_potential": "high|medium",
    "format_type": "type",
    "talking_points": ["Point 1", "Point 2", "Point 3"],
    "why_now": "reason",
    "selection_rationale": "2-3 sentences why this wins today"
  }
}`

    const resp = await this.client.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: this.buildSystemPrompt() },
        { role: 'user', content: prompt },
      ],
      temperature: 0.9,
      max_tokens: 2000,
    })

    let raw = resp.choices[0].message.content ?? ''
    if (raw.startsWith('```')) {
      raw = raw.split('```')[1].replace(/^json/, '').trim()
      raw = raw.split('```')[0].trim()
    }
    const data = JSON.parse(raw)
    const selected: ContentAngle = data.selected
    logger.info(`Strategy: [${selected.theme}] "${selected.hook}" (pillar: ${selected.pillar})`)
    return selected
  }
}
