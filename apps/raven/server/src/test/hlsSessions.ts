import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import {
  type AudioTrack,
  DEFAULT_PLAYBACK_SETTINGS,
  PLAYBACK_MODES,
  type StreamMode,
} from '@raven/core'
import { type MockInstance, afterAll, afterEach, beforeAll, vi } from 'vitest'
import { ScanControl } from '@/scanner/scanControl'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import type { FfmpegStream } from '@/ffmpeg/toolProcesses'
import { type HlsSession, HlsSessions } from '@/hls/hlsSessions'
import { PLAN_OPENING, type PlanStart, type SegmentPlan, remuxPlan } from '@/hls/segmentPlan'
import { testConfig } from '@/test/app'
import { manualClock } from '@/test/clock'
import { encodeRichClip } from '@/test/clips'
import { pictureFor } from '@/test/videoPlans'

export const run = promisify(execFile)

const CUES = '1\n00:00:01,000 --> 00:00:02,000\nHello\n'

/**
 * How many times real time a paced run reads, like a share slower than
 * ffmpeg: a six-second segment every 0.75 s. `-readrate` is in FFmpeg 5.1
 * to 9.0 alike; 9.0 keeps a rate up to about 12 and reads slower than real
 * time when asked for more, and 5.1 has no `-readrate_initial_burst`.
 */
export const PACE = 8

// How many times the 40-second clip plays in the long one: about 21 minutes, 213 segments.
const LONG_LOOPS = 32

/**
 * ffmpeg as the sessions run it, keeping each run's arguments and process
 * with a spy on its `kill`. With a `pace` it reads slower than it can, so a
 * run is still writing when the next request comes.
 */
export class WatchedFfmpeg extends FfmpegService {
  readonly runs: { args: string[]; child: FfmpegStream; kill: MockInstance }[] = []
  pace: number | null = null

  override segment(args: string[]): FfmpegStream {
    const pace = this.pace
    const reading = pace == null ? [] : ['-readrate', String(pace)]
    const paced = args.flatMap((arg) => (arg === '-i' ? [...reading, arg] : [arg]))
    const child = super.segment(paced)
    this.runs.push({ args, child, kill: vi.spyOn(child, 'kill') })
    return child
  }

  // The run started `n`th, which the test needs to have started.
  runAt(n: number): WatchedFfmpeg['runs'][number] {
    const started = this.runs[n]
    if (!started) throw new Error(`Run ${n} never started`)
    return started
  }

  alive(): FfmpegStream[] {
    return this.runs
      .map(({ child }) => child)
      .filter((child) => child.exitCode === null && child.signalCode === null)
  }
}

type ArgAfterProps = { args: string[]; flag: string }

export const argAfter = ({ args, flag }: ArgAfterProps): string | undefined =>
  args[args.indexOf(flag) + 1]

/**
 * The clips, ffmpeg and sessions every `HlsSessions` suite runs on: the 40-second clip and its
 * 21-minute loop, encoded once for the suite, and sessions opened on a manual clock in a data
 * folder of their own, all ended after each test. Call it once inside the suite's `describe`.
 */
export const hlsSessionsHarness = () => {
  const state: {
    root: string
    clip: string
    long: string
    plan: SegmentPlan
    longPlan: SegmentPlan
    // The 40-second clip cut at every keyframe, two seconds apart.
    keyframePlan: SegmentPlan
    audio: AudioTrack | null
    hasBFrames: boolean
    probes: number
    dataDirs: number
  } = {
    root: '',
    clip: '',
    long: '',
    plan: { boundaries: [], duration: 0 },
    longPlan: { boundaries: [], duration: 0 },
    keyframePlan: { boundaries: [], duration: 0 },
    audio: null,
    hasBFrames: false,
    probes: 0,
    dataDirs: 0,
  }
  const opened: HlsSessions[] = []

  const ffmpegFor = (dataDir: string) =>
    new WatchedFfmpeg(
      testConfig({ dataDir, mediaDir: state.root }),
      {
        playback: () => DEFAULT_PLAYBACK_SETTINGS,
      },
      new ScanControl(),
    )

  type PlanOfProps = { ffmpeg: FfmpegService; path: string }

  const planOf = async ({ ffmpeg, path }: PlanOfProps) => {
    const [keyframes, { probe }] = await Promise.all([
      ffmpeg.probeKeyframes(path),
      ffmpeg.probeFile(path),
    ])
    const plan = remuxPlan({ keyframes, duration: probe.duration ?? 0 })
    if (!plan) throw new Error(`No remux plan for ${path}`)
    return plan
  }

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-hls-'))
    state.clip = join(state.root, 'clip.mkv')
    state.long = join(state.root, 'long.mkv')
    await encodeRichClip({ path: state.clip, seconds: 40, cues: CUES, bFrames: 2 })
    await run('ffmpeg', [
      '-v',
      'error',
      '-stream_loop',
      String(LONG_LOOPS - 1),
      '-i',
      state.clip,
      '-map',
      '0:v',
      '-map',
      '0:a',
      '-c',
      'copy',
      state.long,
    ])
    const ffmpeg = ffmpegFor(join(state.root, 'probe'))
    const [plan, longPlan, keyframes, { tracks }, frames] = await Promise.all([
      planOf({ ffmpeg, path: state.clip }),
      planOf({ ffmpeg, path: state.long }),
      ffmpeg.probeKeyframes(state.clip),
      ffmpeg.probeFile(state.clip),
      run('ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=has_b_frames',
        '-of',
        'csv=p=0',
        state.clip,
      ]),
    ])
    state.plan = plan
    state.longPlan = longPlan
    state.keyframePlan = {
      boundaries: keyframes.filter((keyframe) => keyframe < plan.duration),
      duration: plan.duration,
    }
    // The AAC commentary, which every HLS player decodes.
    state.audio = tracks.audio[1] ?? null
    state.hasBFrames = Number(frames.stdout.trim()) > 0
  })

  afterEach(async () => {
    await Promise.all(opened.splice(0).map((sessions) => sessions.onModuleDestroy()))
  })

  afterAll(async () => {
    await rm(state.root, { recursive: true, force: true })
  })

  type OpenProps = { pace?: number | null }

  const open = ({ pace = null }: OpenProps = {}) => {
    state.dataDirs += 1
    const dataDir = join(state.root, `data-${state.dataDirs}`)
    const ffmpeg = ffmpegFor(dataDir)
    ffmpeg.pace = pace
    const { clock, advance, pending } = manualClock()
    const sessions = new HlsSessions(testConfig({ dataDir, mediaDir: state.root }), ffmpeg, clock)
    sessions.onModuleInit()
    opened.push(sessions)
    return { ffmpeg, sessions, advance, pending, dataDir }
  }

  type MintInProps = {
    sessions: HlsSessions
    mediaId?: number
    input?: string
    plan?: SegmentPlan
    mode?: StreamMode
    audio?: AudioTrack | null
    startTime?: number
    frameRate?: number | null
    keyframesFor?: (() => readonly number[] | null) | null
    start?: PlanStart
  }

  const mintIn = ({
    sessions,
    mediaId = 1,
    input = state.clip,
    plan = state.plan,
    mode = PLAYBACK_MODES.remux,
    audio = state.audio,
    startTime = 0,
    frameRate = 24,
    keyframesFor = null,
    start = PLAN_OPENING,
  }: MintInProps): HlsSession =>
    sessions.mint({
      mediaId,
      asked: null,
      source: {
        input,
        plan,
        startTime,
        frameRate,
        audio,
        video: pictureFor(mode),
      },
      keyframesFor,
      access: null,
      start,
    })

  type VideoOfProps = { init: Uint8Array; media: Uint8Array }

  // ffprobe's reading of the video in a segment played after its init.
  const videoOf = async ({ init, media }: VideoOfProps) => {
    state.probes += 1
    const path = join(state.root, `probe-${state.probes}.mp4`)
    await writeFile(path, Buffer.concat([init, media]))
    const { stdout } = await run('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'packet=pts_time,dts_time',
      '-of',
      'csv=p=0',
      path,
    ])
    const packets = stdout
      .trim()
      .split('\n')
      .map((line) => line.split(',').map(Number))
    const [firstPts, firstDts] = packets[0] ?? []
    return { count: packets.length, firstPts, firstDts }
  }

  const boundary = (n: number): number => state.plan.boundaries[n] ?? NaN

  return { state, ffmpegFor, open, mintIn, videoOf, boundary }
}
