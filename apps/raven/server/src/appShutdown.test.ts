import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '@/app'
import { DatabaseService } from '@/db/database'
import { FfmpegStoppedError } from '@/ffmpeg/ffmpegErrors'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { TranscodeCache } from '@/music/transcodeCache'
import { ScanControl } from '@/scanner/scanControl'
import { ScannerService } from '@/scanner/scannerService'
import { NOT_WATCHING, adminCookie, testConfig } from '@/test/app'
import { encodeClip } from '@/test/clips'
import { isRunning, startedPid, writeHangingTool } from '@/test/hangingTool'
import { apiFor } from '@/test/server'

describe('stopping the server while ffmpeg works', () => {
  const state: { root: string; tool: string; app: NestFastifyApplication | null } = {
    root: '',
    tool: '',
    app: null,
  }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }

  beforeEach(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-shutdown-'))
    state.tool = join(state.root, 'hangs')
    await writeHangingTool(state.tool)
    state.app = await createApp({
      config: {
        ...testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
        ffmpegPath: state.tool,
      },
      quiet: true,
      watch: NOT_WATCHING,
    })
    await state.app.init()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true, maxRetries: 5 })
  })

  // The cache waits for its encodes as it is destroyed, so ffmpeg has to be stopped before it is.
  it('kills a transcode the shutdown would otherwise wait out', async () => {
    const made = expect(
      app()
        .get(TranscodeCache)
        .fileFor({ mediaId: 1, path: '/m/a.flac', mtimeMs: 1, durationSeconds: 60, kbps: 128 }),
    ).rejects.toBeInstanceOf(FfmpegStoppedError)
    const pid = await startedPid(state.tool)
    const scans = app().get(ScanControl)

    await app().close()
    state.app = null

    await made
    expect(isRunning(pid)).toBe(false)
    expect(scans.isStopped).toBe(true)
  })

  it('leaves a file unprobed, not failed, when the server stops under its probe', async () => {
    const films = join(state.root, 'films')
    await encodeClip({ path: join(films, 'Alpha (2001).mp4'), seconds: 1 })
    const probe = vi
      .spyOn(app().get(FfmpegService), 'probeFile')
      .mockRejectedValue(new FfmpegStoppedError())
    const library = await apiFor({ app: app(), cookie: await adminCookie(app()) }).createLibrary({
      name: 'Films',
      paths: [films],
    })
    await app().get(ScannerService).whenIdle(library.id)

    expect(probe).toHaveBeenCalled()
    expect(
      app().get(DatabaseService).db.prepare('SELECT probed, probe_error FROM media').all(),
    ).toEqual([{ probed: 0, probe_error: null }])
  })
})
