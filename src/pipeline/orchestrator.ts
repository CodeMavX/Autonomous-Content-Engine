import fs from 'fs'
import path from 'path'
import { ContentStrategist } from '../strategy/contentStrategist'
import { ScriptGenerator } from '../creation/scriptGenerator'
import { AudioGenerator } from '../production/audioGenerator'
import { VideoAssembler } from '../production/videoAssembler'
import { InstagramPublisher } from '../distribution/instagramPublisher'
import { logger } from '../lib/logger'
import {
  resetJob, setStage, completeStage, finishJob, failJob
} from './jobStore'

const STATE_PATH = path.join(process.cwd(), 'output', 'pipeline_state.json')
const OUTPUT_DIR = path.join(process.cwd(), 'output')

interface PipelineState {
  usedThemes: string[]
  runCount: number
  lastRun: string | null
  runs: RunRecord[]
}

interface RunRecord {
  runId: string
  startedAt: string
  finishedAt?: string
  success: boolean
  stageReached: string
  videoPath: string | null
  mediaId: string | null
  publishMode?: string
  theme?: string
  hook?: string
  error: string | null
}

function loadState(): PipelineState {
  try {
    if (fs.existsSync(STATE_PATH)) return JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'))
  } catch { /* ignore */ }
  return { usedThemes: [], runCount: 0, lastRun: null, runs: [] }
}

function saveState(state: PipelineState) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2))
}

function getBrandName(): string {
  try {
    const brand = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'brand_identity.json'), 'utf-8'))
    return (brand as { company?: { name?: string } }).company?.name ?? 'OMH'
  } catch { return 'OMH' }
}

export async function runPipeline(jobId: string): Promise<void> {
  resetJob(jobId)
  const state = loadState()
  const runId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const record: RunRecord = {
    runId,
    startedAt: new Date().toISOString(),
    success: false,
    stageReached: 'init',
    videoPath: null,
    mediaId: null,
    error: null,
  }

  logger.info('='.repeat(60))
  logger.info(`Pipeline run #${state.runCount + 1}  [${runId}]`)
  logger.info('='.repeat(60))

  const strategist = new ContentStrategist()
  const scriptGen = new ScriptGenerator()
  const audioGen = new AudioGenerator(OUTPUT_DIR)
  const videoAsm = new VideoAssembler(OUTPUT_DIR, getBrandName())
  const publisher = new InstagramPublisher()

  try {
    // Strategy
    setStage('strategy', 'Generating content angle …')
    const angle = await strategist.generateContentAngle(state.usedThemes)
    completeStage('strategy', `"${angle.hook}"`)
    record.stageReached = 'strategy'

    // Creation
    setStage('creation', 'Writing Reel script …')
    const script = await scriptGen.generateScript(angle)
    completeStage('creation', `"${script.reel.title}"`)
    record.stageReached = 'creation'

    // Audio
    setStage('audio', 'Generating voiceover …')
    const stem = `reel_${runId}_${angle.theme}`
    const audioPath = await audioGen.generate(script.reel.voiceover_script, stem)
    completeStage('audio', path.basename(audioPath))
    record.stageReached = 'audio'

    // Video
    setStage('video', 'Rendering frames & encoding MP4 …')
    const videoPath = await videoAsm.assemble(script, audioPath, stem)
    completeStage('video', path.basename(videoPath))
    record.stageReached = 'video'
    record.videoPath = videoPath

    // Save caption and script
    const captionPath = videoPath.replace('.mp4', '.txt')
    fs.writeFileSync(captionPath, script.reel.caption)
    const scriptPath = videoPath.replace('.mp4', '.json')
    fs.writeFileSync(scriptPath, JSON.stringify(script, null, 2))

    // Distribution
    setStage('distribution', 'Publishing to Instagram …')
    const pubResult = await publisher.publish(videoPath, script.reel.caption)
    completeStage('distribution', pubResult.mode)
    record.stageReached = 'distribution'
    record.mediaId = pubResult.mediaId ?? null
    record.publishMode = pubResult.mode

    // State update
    record.success = true
    record.theme = angle.theme
    record.hook = angle.hook
    record.finishedAt = new Date().toISOString()
    state.usedThemes = [...state.usedThemes, angle.theme].slice(-14)
    state.runCount += 1
    state.lastRun = stem
    state.runs.push(record)
    saveState(state)

    finishJob({
      success: true,
      videoPath,
      theme: angle.theme,
      hook: angle.hook,
      pillar: angle.pillar,
      publishMode: pubResult.mode,
      mediaId: pubResult.mediaId,
      caption: script.reel.caption,
    })
    logger.info('Pipeline complete!')

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error(`Pipeline failed at [${record.stageReached}]: ${msg}`)
    record.error = msg
    record.finishedAt = new Date().toISOString()
    state.runs.push(record)
    saveState(state)
    failJob(msg)
    throw err
  }
}
