import { chmod, readFile, writeFile } from 'node:fs/promises'
import { eventually } from '@/test/app'

/**
 * Writes a stand-in for ffmpeg or ffprobe at `path` that never finishes a job, and keeps its
 * process id beside it. It answers the questions the server asks on boot at once.
 */
export const writeHangingTool = async (path: string): Promise<void> => {
  await writeFile(
    path,
    '#!/bin/sh\ncase "$*" in *-version*|*-filters*) exit 0 ;; esac\necho $$ > "$0.pid"\nexec sleep 30\n',
  )
  await chmod(path, 0o755)
}

// The process id of the job the tool at `path` is on, once it has started.
export const startedPid = async (path: string): Promise<number> =>
  Number(
    await eventually({
      read: () => readFile(`${path}.pid`, 'utf8').catch(() => ''),
      check: (text) => text.trim() !== '',
    }),
  )

export const isRunning = (pid: number): boolean => {
  try {
    // Signal 0 only asks whether the process is there.
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
