# Autonomous Instagram Content Engine

> **"Set it and forget it."** Transform a company brand profile into a daily stream of Instagram Reels — strategy, scripting, audio, video, and publishing — with zero manual input.

Built with **Next.js 15 + TypeScript** on Node.js.

---

## Architecture

```
src/
├── strategy/       contentStrategist.ts   — GPT-4o content angle generator
├── creation/       scriptGenerator.ts     — 6-scene reel script + voiceover
├── production/     audioGenerator.ts      — OpenAI TTS narration
│                   videoAssembler.ts      — Canvas frames + ffmpeg H.264
├── distribution/   instagramPublisher.ts  — Instagram Graph API uploader
├── pipeline/       orchestrator.ts        — Per-stage retry + node-cron scheduler
│                   jobStore.ts            — JSON-backed run history
└── lib/            logger.ts              — Structured file + console logger

app/
├── api/            REST endpoints (pipeline, videos, settings, brand, history)
└── page.tsx        Dashboard UI — live status, video preview, run history
```

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
# fill in OPENAI_API_KEY, INSTAGRAM_ACCESS_TOKEN, INSTAGRAM_USER_ID

# 3. Run in development
npm run dev
# open http://localhost:3000
```

## Environment Variables

| Variable | Description |
|---|---|
| `OPENAI_API_KEY` | GPT-4o + TTS access |
| `INSTAGRAM_ACCESS_TOKEN` | Long-lived Instagram Graph API token |
| `INSTAGRAM_USER_ID` | Instagram Business/Creator account ID |
| `SIMULATION_MODE` | `true` to skip real publishing (default: `true`) |
| `PUBLISH_HOUR` | Daily run hour in 24h format (default: `9`) |
| `PUBLISH_MINUTE` | Daily run minute (default: `0`) |

## Pipeline Stages

1. **Strategy** — GPT-4o selects a content angle from a 14-day rotating theme schedule
2. **Creation** — Generates a 6-scene script with hook, talking points, CTA, and voiceover text
3. **Audio** — OpenAI TTS renders narration to MP3
4. **Video** — Canvas renders gradient frames per scene; ffmpeg encodes to H.264 MP4
5. **Distribution** — Uploads to Instagram via Graph API (or logs in simulation mode)

## API Routes

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/pipeline/run` | Trigger a pipeline run |
| `GET` | `/api/pipeline/status` | Current job status |
| `POST` | `/api/pipeline/reset` | Reset job state |
| `GET` | `/api/videos` | List generated videos |
| `GET` | `/api/videos/[filename]` | Stream a video file |
| `GET/POST` | `/api/settings` | Read/write pipeline settings |
| `GET` | `/api/brand` | Read brand identity config |
| `GET` | `/api/history` | Run history log |

## Blueprint — Autonomy & Error Tolerance

### How it stays autonomous

**1. Daily self-scheduling** (`src/pipeline/orchestrator.ts`)
`node-cron` triggers a full pipeline run every day at the configured `PUBLISH_HOUR`/`PUBLISH_MINUTE` — no human intervention needed after first launch.

**2. Theme rotation memory** (`src/pipeline/orchestrator.ts`)
After each run, the used theme is appended to `pipeline_state.json` (capped at 14 entries). The strategy stage reads this list and avoids repeating themes — so content stays fresh across weeks without any editorial input.

**3. Simulation mode default** (`src/distribution/instagramPublisher.ts`)
`SIMULATION_MODE` defaults to `true` unless explicitly set to `false`. The full pipeline — strategy → script → audio → video — runs and persists on every scheduled trigger even when live publishing is not configured, so the engine never silently skips a day.

**4. State survives server restarts** (`src/pipeline/jobStore.ts`)
Job state is pinned to `global.__jobStore` so Next.js hot-reloads don't lose in-flight run data between API calls.

### How it tolerates errors

**5. Full-pipeline try/catch with stage bookmarking** (`src/pipeline/orchestrator.ts`)
Every stage is wrapped in a single try/catch. `record.stageReached` is updated after each stage succeeds, so on failure the log and run history record exactly which stage broke — not just "it failed."

**6. Failed runs are still persisted** (`src/pipeline/orchestrator.ts`)
Whether the run succeeds or errors, the record is always pushed into `state.runs` and written to disk. The dashboard and `/api/history` always show the full truth, including failures.

**7. Corrupt state file is safe** (`src/pipeline/orchestrator.ts`)
`loadState()` catches any JSON parse error and returns a clean default — a missing or corrupted `pipeline_state.json` never crashes the next scheduled run.

**8. Brand config read is guarded** (`src/pipeline/orchestrator.ts`)
`getBrandName()` catches a missing `brand_identity.json` and falls back to `'OMH'` — the pipeline runs regardless.

**9. Output directory is auto-created** (`src/pipeline/orchestrator.ts`)
`saveState()` calls `fs.mkdirSync(..., { recursive: true })` before writing — the `output/` folder is created on first run, no manual setup needed.

## License

MIT
