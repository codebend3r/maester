/**
 * A run ended before the tool was done, which says nothing against the file:
 * callers retry later instead of recording a failure.
 */
export class FfmpegInterruptedError extends Error {}

type FfmpegTimeoutErrorProps = { tool: string; seconds: number }

/**
 * ffmpeg or ffprobe ran out of time. Almost always the share being slow to
 * read rather than anything wrong with the file.
 */
export class FfmpegTimeoutError extends FfmpegInterruptedError {
  constructor({ tool, seconds }: FfmpegTimeoutErrorProps) {
    super(`${tool} gave up after ${seconds}s; the file or the share is slow to read`)
    this.name = 'FfmpegTimeoutError'
  }
}

// The server is stopping: the run was killed for it, or never started.
export class FfmpegStoppedError extends FfmpegInterruptedError {
  constructor() {
    super('The server is stopping')
    this.name = 'FfmpegStoppedError'
  }
}
