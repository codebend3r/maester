import { existsSync } from 'node:fs'
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common'
import { type Chapter, ENCODER_KINDS, HW_ACCELS, type MediaStreams } from '@raven/core'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { SettingsRepository } from '@/settings/settingsRepository'
import { ScanControl } from '@/scanner/scanControl'
import { encoderTestArgs, frameArgs } from '@/ffmpeg/args'
import { parseChapters } from '@/ffmpeg/chapters'
import { SOFTWARE, type VideoEncoder, encoderCandidates } from '@/ffmpeg/encoder'
import { type HlsDialect, hlsDialectOf, toolMismatch } from '@/ffmpeg/ffmpegVersion'
import { parseKeyframes } from '@/ffmpeg/keyframes'
import { type PictureStat, parsePictureStats } from '@/ffmpeg/pictureStats'
import { type ProbeResult, parseProbe } from '@/ffmpeg/probe'
import { parseStreams } from '@/ffmpeg/streams'
import { type FfmpegStream, TOOLS, type Tool, ToolProcesses } from '@/ffmpeg/toolProcesses'
import { type FileTracks, parseTracks } from '@/ffmpeg/tracks'
import { messageOf } from '@shared/server'

type FfmpegServiceExecProps = { args: string[]; timeoutSeconds?: number }

type FfmpegServiceFingerprintProps = { path: string; start: number; seconds: number }

type FfmpegServicePictureStatsProps = { path: string; start: number }

type FfmpegServiceFrameProps = Parameters<typeof frameArgs>[0]

type FfmpegServiceAnalyseErrProps = { args: string[]; timeoutSeconds: number }

/**
 * A picture pass: one frame a second, keyframes only, scaled small, with
 * the mean saturation and the share of pixels darker than luma 32 printed
 * for each.
 */
const PICTURE_FILTERS =
  'fps=1,scale=320:-2,signalstats,blackframe=amount=0:threshold=32,metadata=mode=print:file=-'

// One small frame takes well under a second; a share that takes longer than this is not answering.
const FRAME_TIMEOUT_SECONDS = 20

// What one probe of a file reads: its facts, tracks, chapters and streams.
type ProbedFile = {
  probe: ProbeResult
  tracks: FileTracks
  chapters: Chapter[]
  streams: MediaStreams
}

// Everything that shells out to ffmpeg or ffprobe goes through here.
@Injectable()
export class FfmpegService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FfmpegService.name)
  private filters: Promise<ReadonlySet<string>> | null = null
  private encoder: Promise<VideoEncoder> | null = null
  private versionLine: Promise<string | null> | null = null
  private readonly processes: ToolProcesses

  constructor(
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
    @Inject(SettingsRepository) private readonly settings: Pick<SettingsRepository, 'playback'>,
    @Inject(ScanControl) private readonly scans: ScanControl,
  ) {
    this.processes = new ToolProcesses({
      ffmpeg: config.ffmpegPath,
      ffprobe: config.ffprobePath,
    })
  }

  // ffprobe's full `-show_format -show_streams -show_chapters` report, parsed but unchecked.
  async probeJson(path: string): Promise<unknown> {
    const { stdout } = await this.processes.run({
      tool: TOOLS.ffprobe,
      args: ['-v', 'error', '-show_format', '-show_streams', '-show_chapters', '-of', 'json', path],
      timeoutSeconds: this.config.ffmpegTimeoutSeconds,
      maxBuffer: 16 * 1024 * 1024,
    })
    const parsed: unknown = JSON.parse(stdout.toString())
    return parsed
  }

  /**
   * The seconds of the file's video keyframes, ascending and cut to three
   * decimals; `V` reads the real video, never cover art. ffprobe lists
   * packets without decoding them, but it still reads the whole file, so it
   * has its own time limit.
   */
  async probeKeyframes(path: string): Promise<number[]> {
    const { stdout } = await this.processes.run({
      tool: TOOLS.ffprobe,
      args: [
        '-v',
        'error',
        '-select_streams',
        'V:0',
        '-show_entries',
        'packet=pts_time,flags',
        '-of',
        'csv=p=0',
        path,
      ],
      timeoutSeconds: this.config.keyframeProbeTimeoutSeconds,
      maxBuffer: 256 * 1024 * 1024,
    })
    return parseKeyframes(stdout.toString())
  }

  /**
   * The Chromaprint points of the file's first audio track from `start`,
   * for `seconds`: ffmpeg's `chromaprint` muxer, raw, one 32 bit point per
   * `POINT_SECONDS`.
   */
  async fingerprint({ path, start, seconds }: FfmpegServiceFingerprintProps): Promise<number[]> {
    const out = await this.analyse([
      '-hide_banner',
      '-nostdin',
      '-v',
      'error',
      '-ss',
      String(start),
      '-t',
      String(seconds),
      '-i',
      path,
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-f',
      'chromaprint',
      '-fp_format',
      'raw',
      '-',
    ])
    return Array.from({ length: Math.floor(out.length / 4) }, (_, index) =>
      out.readUInt32LE(index * 4),
    )
  }

  /**
   * Each second of the file's first video track from `start` to its end,
   * read from keyframes only so a 4K film's last 15 minutes take a minute
   * rather than ten: its saturation and how dark it is (`parsePictureStats`).
   */
  async pictureStats({ path, start }: FfmpegServicePictureStatsProps): Promise<PictureStat[]> {
    const out = await this.analyse([
      '-hide_banner',
      '-nostdin',
      '-v',
      'error',
      '-skip_frame',
      'nokey',
      '-ss',
      String(start),
      '-i',
      path,
      '-map',
      '0:v:0',
      '-an',
      '-sn',
      '-vf',
      PICTURE_FILTERS,
      '-f',
      'null',
      '-',
    ])
    return parsePictureStats({ text: out.toString(), start })
  }

  /**
   * One small JPEG of the file, at the lowest CPU priority. It is made for someone watching that
   * very file, so it neither waits for their conversion, which lasts as long as they watch, nor
   * stops with the scans.
   */
  async frame(props: FfmpegServiceFrameProps): Promise<Buffer> {
    const { stdout } = await this.processes.run({
      tool: TOOLS.ffmpeg,
      args: frameArgs(props),
      timeoutSeconds: FRAME_TIMEOUT_SECONDS,
      maxBuffer: 4 * 1024 * 1024,
      isBackground: true,
    })
    return stdout
  }

  // Whether ffmpeg is converting a file for someone watching, which background analysis gives way to.
  isConverting(): boolean {
    return this.processes.isStreaming
  }

  /**
   * An ffmpeg run whose stdout is the answer, at the lowest CPU priority:
   * analysis is background work, and gives way to playback's own ffmpeg.
   */
  private async analyse(args: string[]): Promise<Buffer> {
    const { stdout } = await this.runAnalysis({
      args,
      timeoutSeconds: this.config.markerTimeoutSeconds,
    })
    return stdout
  }

  /**
   * An analysis whose answer ffmpeg prints to stderr, as a filter's summary
   * is (ebur128's), at the same lowest priority, within `timeoutSeconds`.
   */
  async analyseErr({ args, timeoutSeconds }: FfmpegServiceAnalyseErrProps): Promise<string> {
    const { stderr } = await this.runAnalysis({ args, timeoutSeconds })
    return stderr.toString()
  }

  private runAnalysis({
    args,
    timeoutSeconds,
  }: FfmpegServiceAnalyseErrProps): ReturnType<ToolProcesses['run']> {
    return this.processes.run({
      tool: TOOLS.ffmpeg,
      args,
      timeoutSeconds,
      maxBuffer: 64 * 1024 * 1024,
      signal: this.scans.signal,
      isBackground: true,
    })
  }

  // One ffprobe run, read three ways: what the index keeps, the file's tracks and its chapters.
  async probeFile(path: string): Promise<ProbedFile> {
    const output = await this.probeJson(path)
    const probe = parseProbe(output)
    if (!probe) throw new Error('No audio or video streams')
    return {
      probe,
      tracks: parseTracks(output),
      chapters: parseChapters(output),
      streams: parseStreams(output),
    }
  }

  /**
   * Starts ffmpeg writing to stdout, with no time limit: a stream lasts as
   * long as someone watches. The caller kills it when its reader goes
   * away; anything still running when the server stops is killed then.
   * A failure is logged with ffmpeg's own last line.
   */
  stream(args: string[]): FfmpegStream {
    return this.processes.spawn({ args, purpose: 'stream' })
  }

  /**
   * Starts an HLS segment run, which writes its segments to files and lists
   * each on stdout as it closes it. Like a stream it has no time limit, its
   * caller kills it, and the server kills what is left when it stops.
   */
  segment(args: string[]): FfmpegStream {
    return this.processes.spawn({ args, purpose: 'segment run' })
  }

  /**
   * Starts a conversion that writes a file and reports its `-progress` on stdout, for a
   * device download's MP4 copy. Its caller ends it, and the server kills what is left when
   * it stops.
   */
  convert(args: string[]): FfmpegStream {
    return this.processes.spawn({ args, purpose: 'device download' })
  }

  // How this ffmpeg takes an HLS run's version-dependent flags, from its version.
  async hlsDialect(): Promise<HlsDialect> {
    return hlsDialectOf(await this.version())
  }

  /**
   * Settles the encoder at start, so the log says which one transcodes will
   * use, and says when ffprobe and ffmpeg are different builds.
   */
  onApplicationBootstrap(): void {
    this.videoEncoder().catch((error: unknown) => this.logger.warn(messageOf(error)))
    this.warnOfMismatchedTools().catch((error: unknown) => this.logger.warn(messageOf(error)))
  }

  /**
   * A transcode seeks from the file's start time as ffprobe reads it, and
   * builds disagree on it: 5.1 and 6.1 put an AAC-primed file's at -0.023 s,
   * 9.0 at 0. Two different builds can cut a run off its plan.
   */
  async warnOfMismatchedTools(): Promise<void> {
    const [ffmpeg, ffprobe] = await Promise.all([this.version(), this.toolVersion(TOOLS.ffprobe)])
    const mismatch = toolMismatch({ ffmpeg, ffprobe })
    if (mismatch) this.logger.warn(mismatch)
  }

  /**
   * Kills every ffmpeg and ffprobe still running, which would otherwise
   * outlive the server, and starts no more. `AppModule` calls it, since the
   * order of the shutdown matters.
   */
  stop(): void {
    this.processes.stop()
  }

  /**
   * How transcodes encode: the first GPU encoder whose test encode works,
   * else libx264. Decided once per run, since the hardware does not change.
   */
  videoEncoder(): Promise<VideoEncoder> {
    this.encoder ??= this.chooseEncoder()
    return this.encoder
  }

  // Forgets the chosen encoder, so the next transcode chooses again under new settings.
  resetEncoder(): void {
    this.encoder = null
  }

  private async chooseEncoder(): Promise<VideoEncoder> {
    // The setting wins over HW_ACCEL, unless it leaves the choice to the machine.
    const preferred = this.settings.playback().hwAccel
    const candidates = encoderCandidates({
      hwAccel: preferred === HW_ACCELS.auto ? this.config.hwAccel : preferred,
      platform: process.platform,
      vaapiDevice: this.config.vaapiDevice,
      deviceExists: existsSync(this.config.vaapiDevice),
    })
    const working = await candidates.reduce<Promise<VideoEncoder | null>>(
      async (found, candidate) =>
        (await found) ?? ((await this.encodes(candidate)) ? candidate : null),
      Promise.resolve(null),
    )
    const chosen = working ?? SOFTWARE
    this.logger.log(
      `Transcodes encode with ${chosen.kind === ENCODER_KINDS.software ? 'libx264 on the CPU' : chosen.kind}`,
    )
    return chosen
  }

  private async encodes(encoder: VideoEncoder): Promise<boolean> {
    try {
      await this.processes.run({
        tool: TOOLS.ffmpeg,
        args: encoderTestArgs(encoder),
        timeoutSeconds: 30,
      })
      return true
    } catch (error) {
      this.logger.warn(`${encoder.kind} cannot encode here: ${messageOf(error)}`)
      return false
    }
  }

  /**
   * Runs ffmpeg to completion, rejecting with its own error line. It may take
   * `timeoutSeconds`, `FFMPEG_TIMEOUT_SECONDS` unless a run that reads a whole
   * file says otherwise.
   */
  async exec({
    args,
    timeoutSeconds = this.config.ffmpegTimeoutSeconds,
  }: FfmpegServiceExecProps): Promise<void> {
    await this.processes.run({
      tool: TOOLS.ffmpeg,
      args,
      timeoutSeconds,
      maxBuffer: 4 * 1024 * 1024,
    })
  }

  private availableFilters(): Promise<ReadonlySet<string>> {
    this.filters ??= this.processes
      .run({
        tool: TOOLS.ffmpeg,
        args: ['-hide_banner', '-filters'],
        maxBuffer: 4 * 1024 * 1024,
      })
      .then(
        ({ stdout }) =>
          new Set(
            stdout
              .toString()
              .split('\n')
              .map((line) => line.trim().split(/\s+/)[1] ?? ''),
          ),
      )
      .catch(() => new Set<string>())
    return this.filters
  }

  // Whether this ffmpeg can tone map HDR to SDR (it needs zscale from zimg).
  async canTonemap(): Promise<boolean> {
    const filters = await this.availableFilters()
    return filters.has('zscale') && filters.has('tonemap')
  }

  /**
   * ffmpeg's "ffmpeg version 7.1.1-1+b1" style first line, or null when it is missing. Asked once,
   * since each ask starts a process; one that found none is asked again.
   */
  version(): Promise<string | null> {
    this.versionLine ??= this.toolVersion(TOOLS.ffmpeg).then((line) => {
      if (line === null) this.versionLine = null
      return line
    })
    return this.versionLine
  }

  private async toolVersion(tool: Tool): Promise<string | null> {
    try {
      const { stdout } = await this.processes.run({ tool, args: ['-hide_banner', '-version'] })
      return stdout.toString().split('\n')[0]?.trim() ?? null
    } catch {
      return null
    }
  }
}
