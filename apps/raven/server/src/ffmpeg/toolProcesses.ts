import { type ChildProcess, type ChildProcessByStdio, execFile, spawn } from 'node:child_process'
import { setPriority } from 'node:os'
import type { Readable } from 'node:stream'
import { promisify } from 'node:util'
import { Logger } from '@nestjs/common'
import { messageOf } from '@shared/server'
import { FfmpegStoppedError, FfmpegTimeoutError } from '@/ffmpeg/ffmpegErrors'

const execTool = promisify(execFile)

// The tools Raven runs, as a timeout names them.
export const TOOLS = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' } as const

export type Tool = (typeof TOOLS)[keyof typeof TOOLS]

// The signals Raven sends an ffmpeg it started.
export const FFMPEG_SIGNALS = { kill: 'SIGKILL' } as const satisfies Record<string, NodeJS.Signals>

// The events an ffmpeg child process and its output streams raise.
export const PROCESS_EVENTS = { data: 'data', error: 'error', close: 'close' } as const

// A running ffmpeg whose output is read as it is written.
export type FfmpegStream = ChildProcessByStdio<null, Readable, Readable>

// `nice`'s lowest priority.
const LOWEST_PRIORITY = 19

type ToolProcessesRunProps = {
  tool: Tool
  args: string[]
  // No time limit when left out.
  timeoutSeconds?: number
  // The most the tool may print.
  maxBuffer?: number
  signal?: AbortSignal
  // At the lowest CPU priority, which gives way to playback's own ffmpeg.
  isBackground?: boolean
}

// What a finished run printed.
type ToolOutput = { stdout: Buffer; stderr: Buffer }

type ToolProcessesSpawnProps = { args: string[]; purpose: string }

type ToolProcessesTrackProps = { child: ChildProcess; among: Set<ChildProcess> }

// The last line a tool printed before failing, which is usually the reason.
const lastLine = (text: string): string | null =>
  text
    .split('\n')
    .findLast((line) => line.trim() !== '')
    ?.trim() ?? null

// execFile marks a run it killed for exceeding `timeout` with `killed: true`.
const wasKilled = (error: unknown): boolean =>
  error instanceof Error && 'killed' in error && !!error.killed

const failureText = (error: unknown): string => {
  const said =
    error instanceof Error && 'stderr' in error && Buffer.isBuffer(error.stderr)
      ? lastLine(error.stderr.toString())
      : null
  return said ?? messageOf(error)
}

const lowerPriority = (pid: number): void => {
  try {
    setPriority(pid, LOWEST_PRIORITY)
  } catch {
    // A platform that will not lower it runs the tool at normal priority.
  }
}

/**
 * Every ffmpeg and ffprobe the server has running. Each is started here and
 * kept until it exits, so `stop` can kill them all: a child process otherwise
 * outlives the server.
 */
export class ToolProcesses {
  private readonly logger = new Logger(ToolProcesses.name)
  private readonly runs = new Set<ChildProcess>()
  private readonly streams = new Set<ChildProcess>()
  private isStopped = false

  constructor(private readonly paths: Record<Tool, string>) {}

  // Whether an ffmpeg that `spawn` started is still going.
  get isStreaming(): boolean {
    return this.streams.size > 0
  }

  // Kills everything running, and starts no more.
  stop(): void {
    this.isStopped = true
    const running = [...this.runs, ...this.streams]
    running.forEach((child) => child.kill(FFMPEG_SIGNALS.kill))
  }

  /**
   * One run of `tool` to its end. A run the server's stop ended is a
   * `FfmpegStoppedError` and one killed for its time a `FfmpegTimeoutError`;
   * any other failure says the last line the tool printed.
   */
  async run({
    tool,
    args,
    timeoutSeconds,
    maxBuffer,
    signal,
    isBackground = false,
  }: ToolProcessesRunProps): Promise<ToolOutput> {
    this.refuseOnceStopped()
    const running = execTool(this.paths[tool], args, {
      encoding: 'buffer',
      timeout: (timeoutSeconds ?? 0) * 1000,
      maxBuffer,
      signal,
    })
    const { child } = running
    this.track({ child, among: this.runs })
    if (isBackground && child.pid !== undefined) lowerPriority(child.pid)
    try {
      return await running
    } catch (error) {
      this.refuseOnceStopped()
      if (timeoutSeconds !== undefined && wasKilled(error)) {
        throw new FfmpegTimeoutError({ tool, seconds: timeoutSeconds })
      }
      throw new Error(failureText(error), { cause: error })
    }
  }

  /**
   * Starts ffmpeg writing to stdout, with no time limit. A failure is logged
   * with ffmpeg's own last line, and `purpose` to say what it was for.
   */
  spawn({ args, purpose }: ToolProcessesSpawnProps): FfmpegStream {
    this.refuseOnceStopped()
    const child = spawn(this.paths.ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    this.track({ child, among: this.streams })
    const stderr = { tail: '' }
    child.stderr.on(PROCESS_EVENTS.data, (chunk: Buffer) => {
      stderr.tail = (stderr.tail + chunk.toString()).slice(-4096)
    })
    child.on(PROCESS_EVENTS.error, (error) =>
      this.logger.warn(`ffmpeg did not start: ${error.message}`),
    )
    child.on(PROCESS_EVENTS.close, (code, signal) => {
      if (code !== 0 && signal == null) {
        this.logger.warn(
          `ffmpeg ${purpose} failed (${code}): ${lastLine(stderr.tail) ?? 'ffmpeg failed'}`,
        )
      }
    })
    return child
  }

  private refuseOnceStopped(): void {
    if (this.isStopped) throw new FfmpegStoppedError()
  }

  // Keeps a child until it exits. One that never started has no pid.
  private track({ child, among }: ToolProcessesTrackProps): void {
    if (child.pid === undefined) return
    among.add(child)
    child.once(PROCESS_EVENTS.close, () => among.delete(child))
  }
}
