import { logger } from '../lib/logger'

export class InstagramPublisher {
  private simulationMode: boolean
  private accessToken: string
  private userId: string

  constructor(simulationMode?: boolean) {
    const envSim = process.env.SIMULATION_MODE?.toLowerCase()
    this.simulationMode = simulationMode ?? (envSim !== 'false')
    this.accessToken = process.env.INSTAGRAM_ACCESS_TOKEN ?? ''
    this.userId = process.env.INSTAGRAM_USER_ID ?? ''
  }

  async publish(
    videoPath: string,
    caption: string
  ): Promise<{ success: boolean; mode: string; mediaId?: string; error?: string }> {
    if (this.simulationMode) {
      logger.info('Simulation mode — skipping real Instagram publish')
      await new Promise(r => setTimeout(r, 800)) // simulate delay
      return { success: true, mode: 'simulation', mediaId: `sim_${Date.now()}` }
    }

    // Real publish (requires public video URL — local paths not accepted by Instagram)
    logger.warn('Live Instagram publishing requires a public video URL. Upload to CDN first.')

    // Suppress unused variable warnings in simulation-only mode
    void videoPath
    void caption
    void this.accessToken
    void this.userId

    return {
      success: false,
      mode: 'live',
      error: 'Live publish not configured — upload video to CDN first',
    }
  }
}
