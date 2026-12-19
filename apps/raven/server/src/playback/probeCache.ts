import { Inject, Injectable } from '@nestjs/common'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import type { MediaFile } from '@/media/mediaIndex'

// How many files' probes are kept; the least recently asked goes first.
export const PROBES_KEPT = 64

type ProbeRead = (path: string) => Promise<unknown>

type ProbeCacheProps = { read: ProbeRead }

type ProbeOfProps = { file: Pick<MediaFile, 'path' | 'mtimeMs'> }

/**
 * ffprobe's report of each file version, read once and kept: every HLS master and browser stream
 * asked for it, so a resume, a reopen or a step down probed the same file again before a frame
 * was cut. A file changed on disk has a new `mtimeMs` and is read afresh; a read that fails is not
 * kept, so the next ask tries again.
 */
export const probeCacheOf = ({ read }: ProbeCacheProps) => {
  const kept = new Map<string, Promise<unknown>>()
  const probeOf = ({ file }: ProbeOfProps): Promise<unknown> => {
    const key = `${Math.round(file.mtimeMs)}:${file.path}`
    const held = kept.get(key)
    if (held !== undefined) {
      // Asked again, it becomes the most recent.
      kept.delete(key)
      kept.set(key, held)
      return held
    }
    const probe = read(file.path)
    kept.set(key, probe)
    probe.catch(() => {
      if (kept.get(key) === probe) kept.delete(key)
    })
    const [oldest] = kept.keys()
    if (kept.size > PROBES_KEPT && oldest !== undefined) kept.delete(oldest)
    return probe
  }
  return { probeOf }
}

@Injectable()
export class ProbeCache {
  private readonly cache: ReturnType<typeof probeCacheOf>

  constructor(@Inject(FfmpegService) ffmpeg: FfmpegService) {
    this.cache = probeCacheOf({ read: (path) => ffmpeg.probeJson(path) })
  }

  probeOf(props: ProbeOfProps): Promise<unknown> {
    return this.cache.probeOf(props)
  }
}
