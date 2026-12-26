import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common'
import type { VideoFrames } from '@raven/core'
import { messageOf } from '@shared/server'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { packFrames, unpackFrames } from '@/frames/framePack'
import { FRAME_STEPS, type FrameStep, passOf } from '@/frames/framePlan'
import {
  type Reel,
  type SourceFile,
  frameOf,
  isHopeless,
  isWorthRetrying,
  newReel,
  withFrame,
} from '@/frames/reel'
import { MediaIndex } from '@/media/mediaIndex'
import { type OutputCache, createOutputCache } from '@/media/outputCache'
import { createOnce } from '@/once'
import { createTaskQueue } from '@/work/concurrency'

const EXTENSION = 'frames'

// The videos whose frames stay in memory, at a few megabytes each, for the TVs asking for them.
const REELS_KEPT = 6

// A TV asks again every few seconds while it waits for more; past this long, no one is waiting.
const LAPSE_MS = 60_000

type ReelProps = { file: SourceFile; reel: Reel }

type FrameProps = { file: SourceFile; index: number }

type MakeProps = ReelProps & { index: number; shouldTonemap: boolean }

type PassProps = ReelProps & { step: FrameStep }

type SwapProps = { file: SourceFile; from: Reel; to: Reel }

/**
 * The small frames a TV lays along the picture while left or right is held. A video's are made
 * when a TV that plays it first asks, never for a whole library: one at a time at the lowest CPU
 * priority, spread over the video first and then filled in, for as long as someone goes on
 * asking. Finished, they are one file, `<data>/frames/<mediaId>/<mtimeMs>.frames`, kept for the
 * next time up to `framesCacheBytes`; a file that changes gets new ones.
 */
@Injectable()
export class FramesService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(FramesService.name)
  private readonly cache: OutputCache
  private readonly reels = new Map<number, Reel>()
  // When each reel was last asked for, which is what keeps its making going.
  private readonly askedAt = new Map<number, number>()
  private readonly opening = createOnce<Reel>()
  private readonly queue = createTaskQueue({ concurrency: 1 })
  private isStopped = false

  constructor(
    @Inject(SERVER_CONFIG) config: ServerConfig,
    @Inject(FfmpegService) private readonly ffmpeg: Pick<FfmpegService, 'frame' | 'canTonemap'>,
    @Inject(MediaIndex) index: Pick<MediaIndex, 'fileOf'>,
  ) {
    this.cache = createOutputCache({
      root: join(config.dataDir, 'frames'),
      cap: config.framesCacheBytes,
      index,
      what: 'the film strips',
      logger: this.logger,
    })
  }

  onApplicationBootstrap(): void {
    this.cache.start()
  }

  onModuleDestroy(): void {
    this.isStopped = true
    this.cache.stop()
  }

  // Settles once no frame is being made or waiting to be.
  whenIdle(): Promise<void> {
    return this.queue.idle()
  }

  // Lets go of the frames of media that is gone; the cache's sweep removes their folders.
  forget(ids: readonly number[]): void {
    ids.forEach((id) => {
      this.queue.cancel(String(id))
      this.letGo(id)
    })
  }

  // Which of the file's frames are ready, having the rest made.
  async framesOf(file: SourceFile): Promise<VideoFrames> {
    const reel = await this.reelOf(file)
    this.askedAt.set(file.id, Date.now())
    if (!reel.isDone && !this.isStopped) {
      this.queue.push({ key: String(file.id), task: () => this.makeNext(file) })
    }
    const { interval, count, step, isDone } = reel
    return { version: String(file.mtimeMs), interval, count, step, isDone }
  }

  // One frame's JPEG, or null when there is none to show.
  async frame({ file, index }: FrameProps): Promise<Buffer | null> {
    return frameOf({ reel: await this.reelOf(file), index })
  }

  // The file's frames from memory, else from disk, else a new reel with none made yet.
  private async reelOf(file: SourceFile): Promise<Reel> {
    const reel = this.reels.get(file.id)
    if (reel && reel.mtimeMs === file.mtimeMs && !isWorthRetrying(reel)) {
      return this.keep({ file, reel })
    }
    return this.opening.run({ key: this.targetOf(file), make: () => this.open(file) })
  }

  private async open(file: SourceFile): Promise<Reel> {
    const target = this.targetOf(file)
    const reel = newReel({ file })
    const pack = await readFile(target).catch(() => null)
    const frames = pack && unpackFrames({ pack, count: reel.count })
    if (!frames) return this.keep({ file, reel })
    await this.cache.touch(target).catch(() => undefined)
    return this.keep({ file, reel: { ...reel, frames, step: 1, isDone: true } })
  }

  // Holds the reel as the latest asked for, letting go of the finished ones asked for longest ago.
  private keep({ file, reel }: ReelProps): Reel {
    this.reels.delete(file.id)
    this.reels.set(file.id, reel)
    Array.from(this.reels)
      .filter(([, { isDone }]) => isDone)
      .slice(0, -REELS_KEPT)
      .forEach(([id]) => this.letGo(id))
    return reel
  }

  private letGo(id: number): void {
    this.reels.delete(id)
    this.askedAt.delete(id)
  }

  private targetOf({ id, mtimeMs }: SourceFile): string {
    return this.cache.pathOf({ mediaId: id, name: `${mtimeMs}.${EXTENSION}` })
  }

  /**
   * Runs the next pass over the video, then queues the one after behind the passes waiting, so two
   * TVs' films come in side by side.
   */
  private async makeNext(file: SourceFile): Promise<void> {
    const reel = this.reels.get(file.id)
    if (reel === undefined || reel.mtimeMs !== file.mtimeMs || reel.isDone) return
    const step = FRAME_STEPS.find((each) => reel.step === null || each < reel.step)
    if (step === undefined) return
    const after = await this.runPass({ file, reel, step })
    if (after === null || after.isDone) return
    this.queue.again({ key: String(file.id), task: () => this.makeNext(file) })
  }

  // Makes the frames of one pass, answering the reel after it, or null once it was let go.
  private async runPass({ file, reel, step }: PassProps): Promise<Reel | null> {
    const shouldTonemap = file.hdr && (await this.ffmpeg.canTonemap())
    const made = await passOf({ count: reel.count, step }).reduce<Promise<Reel | null>>(
      async (before, index) => {
        const latest = await before
        return latest && this.make({ file, reel: latest, index, shouldTonemap })
      },
      Promise.resolve(reel),
    )
    if (made === null) return null
    if (isHopeless(made)) {
      this.logger.warn(`No film strip for media ${file.id}: too many of its frames failed`)
      return this.swap({ file, from: made, to: { ...made, isDone: true, gaveUpAt: Date.now() } })
    }
    const stepped = this.swap({ file, from: made, to: { ...made, step } })
    if (stepped === null || step !== 1) return stepped
    await this.save({ file, reel: stepped })
    return this.swap({ file, from: stepped, to: { ...stepped, isDone: true } })
  }

  // Tries one frame, answering the reel after it, or null once no one is waiting for it.
  private async make({ file, reel, index, shouldTonemap }: MakeProps): Promise<Reel | null> {
    if (!this.isCurrent({ file, reel })) return null
    if (this.hasLapsed(file.id)) {
      this.letGo(file.id)
      return null
    }
    if (isHopeless(reel)) return reel
    const frame = await this.ffmpeg
      .frame({ input: file.path, seconds: index * reel.interval, shouldTonemap })
      .catch(() => null)
    return this.swap({ file, from: reel, to: withFrame({ reel, index, frame }) })
  }

  // Puts the next reel in the last one's place, or answers null when that one was let go meanwhile.
  private swap({ file, from, to }: SwapProps): Reel | null {
    if (!this.isCurrent({ file, reel: from })) return null
    this.reels.set(file.id, to)
    return to
  }

  // Whether the reel is still the file's: not once the server stops, or the video has gone or changed.
  private isCurrent({ file, reel }: ReelProps): boolean {
    return !this.isStopped && this.reels.get(file.id) === reel
  }

  // Whether no one has asked for the video's frames in a while.
  private hasLapsed(id: number): boolean {
    return Date.now() - (this.askedAt.get(id) ?? 0) > LAPSE_MS
  }

  private async save({ file, reel }: ReelProps): Promise<void> {
    try {
      await this.cache.write({
        target: this.targetOf(file),
        version: `${file.mtimeMs}.`,
        extension: EXTENSION,
        run: (temp) => writeFile(temp, packFrames(reel)),
      })
    } catch (error) {
      this.logger.warn(`Could not keep the film strip of media ${file.id}: ${messageOf(error)}`)
    }
  }
}
