import { PassThrough, type Readable } from 'node:stream'
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common'
import { CLOCK, type Clock } from '@/clock'
import { FFMPEG_SIGNALS, type FfmpegStream } from '@/ffmpeg/ffmpegService'
import { type WarmAsked, WarmHolds } from '@/playback/warmHolds'

// How much of a held stream is kept unread; past it ffmpeg waits for its player.
const HELD_STREAM_BYTES = 32 * 1024 * 1024

// A claimed stream: its ffmpeg, which its response kills, and what it wrote so far and writes on.
export type ClaimedStream = { child: FfmpegStream; output: Readable }

type HoldProps = WarmAsked & { child: FfmpegStream }

/**
 * Browser streams a warm-up started before Play was pressed, each an ffmpeg run whose output
 * waits, up to `HELD_STREAM_BYTES`, for the player whose first request claims it, so Play starts
 * on frames already cut. One nobody claims is killed, as `WarmHolds` says.
 */
@Injectable()
export class HeldStreams implements OnModuleDestroy {
  private readonly holds: WarmHolds<ClaimedStream>

  constructor(@Inject(CLOCK) clock: Clock) {
    this.holds = new WarmHolds<ClaimedStream>({
      clock,
      end: ({ child, output }) => {
        child.kill(FFMPEG_SIGNALS.kill)
        output.destroy()
      },
    })
  }

  hold({ child, ...asked }: HoldProps): void {
    const output = new PassThrough({ highWaterMark: HELD_STREAM_BYTES })
    child.stdout.pipe(output)
    this.holds.hold({ ...asked, value: { child, output } })
  }

  // The stream held under the ask's key, when the same account asks the same of the same media, once.
  claim(asked: WarmAsked): ClaimedStream | null {
    return this.holds.claim(asked)
  }

  onModuleDestroy(): void {
    this.holds.endAll()
  }
}
