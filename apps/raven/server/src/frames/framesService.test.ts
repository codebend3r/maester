import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { VIDEO_CODECS } from '@raven/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readServerConfig } from '@/config'
import { FramesService } from '@/frames/framesService'

const FILM = {
  id: 7,
  path: '/films/Heat.mkv',
  mtimeMs: 1_700_000_000_000,
  duration: 100,
  videoCodec: VIDEO_CODECS.hevc,
  hdr: false,
}

type FrameAsk = { input: string; seconds: number; shouldTonemap: boolean }

describe('the frames of a film strip', () => {
  const state = { dir: '' }
  const opened: FramesService[] = []

  type ServiceProps = { frame?: (ask: FrameAsk) => Promise<Buffer>; canTonemap?: boolean }

  const serviceWith = ({
    frame = async ({ seconds }) => Buffer.from(`at ${seconds}`),
    canTonemap = true,
  }: ServiceProps = {}) => {
    const made = vi.fn(frame)
    const service = new FramesService(
      { ...readServerConfig({}), dataDir: state.dir },
      { frame: made, canTonemap: async () => canTonemap },
      { fileOf: () => null },
    )
    opened.push(service)
    return { service, made }
  }

  beforeEach(async () => {
    state.dir = await mkdtemp(join(tmpdir(), 'raven-frames-'))
  })

  afterEach(async () => {
    opened.splice(0).forEach((service) => service.onModuleDestroy())
    vi.useRealTimers()
    await rm(state.dir, { recursive: true, force: true })
  })

  it('makes them spread over the video first, then fills in between', async () => {
    const { service, made } = serviceWith()
    expect(await service.framesOf(FILM)).toEqual({
      version: '1700000000000',
      interval: 5,
      count: 20,
      step: null,
      isDone: false,
    })
    await service.whenIdle()
    expect(made.mock.calls.map(([{ seconds }]) => seconds)).toEqual([
      0, 40, 80, 20, 60, 10, 30, 50, 70, 90, 5, 15, 25, 35, 45, 55, 65, 75, 85, 95,
    ])
    expect(await service.framesOf(FILM)).toMatchObject({ step: 1, isDone: true })
    expect((await service.frame({ file: FILM, index: 8 }))?.toString()).toBe('at 40')
  })

  it('makes them once for two TVs that ask first at the same moment', async () => {
    const { service, made } = serviceWith()
    await Promise.all([service.framesOf(FILM), service.framesOf(FILM)])
    await service.whenIdle()
    expect(await service.framesOf(FILM)).toMatchObject({ step: 1, isDone: true })
    expect(made).toHaveBeenCalledTimes(20)
  })

  it('shows what is ready while the rest is being made', async () => {
    const gate = { open: (): void => undefined }
    const isOpen = new Promise<void>((resolve) => {
      gate.open = resolve
    })
    const { service } = serviceWith({
      frame: async ({ seconds }) => {
        if (seconds === 20) await isOpen
        return Buffer.from(`at ${seconds}`)
      },
    })
    await service.framesOf(FILM)
    await vi.waitFor(async () =>
      expect(await service.framesOf(FILM)).toMatchObject({ step: 8, isDone: false }),
    )
    expect(await service.frame({ file: FILM, index: 16 })).not.toBeNull()
    expect(await service.frame({ file: FILM, index: 1 })).toBeNull()
    gate.open()
    await service.whenIdle()
  })

  it('keeps them for the next time, and makes them again of a file that changed', async () => {
    const first = serviceWith()
    await first.service.framesOf(FILM)
    await first.service.whenIdle()

    const second = serviceWith()
    expect(await second.service.framesOf(FILM)).toMatchObject({ step: 1, isDone: true })
    expect((await second.service.frame({ file: FILM, index: 19 }))?.toString()).toBe('at 95')
    expect(second.made).not.toHaveBeenCalled()

    const changed = { ...FILM, mtimeMs: FILM.mtimeMs + 1 }
    expect(await second.service.framesOf(changed)).toMatchObject({ step: null, isDone: false })
    await second.service.whenIdle()
    expect(second.made).toHaveBeenCalledTimes(20)
    expect(await readdir(join(state.dir, 'frames', '7'))).toEqual(['1700000000001.frames'])
  })

  it('shows the frame before one that fails, and gives up on a file that gives none', async () => {
    const partly = serviceWith({
      frame: async ({ seconds }) => {
        if (seconds === 95) throw new Error('past the end')
        return Buffer.from(`at ${seconds}`)
      },
    })
    await partly.service.framesOf(FILM)
    await partly.service.whenIdle()
    expect(await partly.service.framesOf(FILM)).toMatchObject({ step: 1, isDone: true })
    expect((await partly.service.frame({ file: FILM, index: 19 }))?.toString()).toBe('at 90')
    expect(await partly.service.frame({ file: FILM, index: 20 })).toBeNull()

    const never = serviceWith({ frame: async () => Buffer.alloc(0) })
    const other = { ...FILM, id: 8 }
    await never.service.framesOf(other)
    await never.service.whenIdle()
    expect(await never.service.framesOf(other)).toMatchObject({ step: null, isDone: true })
    expect(never.made).toHaveBeenCalledTimes(3)
  })

  it('tries a file it gave up on again later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { service, made } = serviceWith({ frame: async () => Buffer.alloc(0) })
    await service.framesOf(FILM)
    await service.whenIdle()
    vi.setSystemTime(Date.now() + 11 * 60 * 1000)
    expect(await service.framesOf(FILM)).toMatchObject({ isDone: false })
    await service.whenIdle()
    expect(made).toHaveBeenCalledTimes(6)
  })

  it('stops once no one asks any more', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { service, made } = serviceWith({
      frame: async ({ seconds }) => {
        if (seconds === 40) vi.setSystemTime(Date.now() + 61_000)
        return Buffer.from('frame')
      },
    })
    await service.framesOf(FILM)
    await service.whenIdle()
    expect(made).toHaveBeenCalledTimes(2)
    expect(await service.frame({ file: FILM, index: 0 })).toBeNull()
  })

  it('makes none of a track, or of a video of unknown length', async () => {
    const { service, made } = serviceWith()
    const none = { count: 0, step: null, isDone: true }
    expect(await service.framesOf({ ...FILM, videoCodec: null })).toMatchObject(none)
    expect(await service.framesOf({ ...FILM, id: 9, duration: null })).toMatchObject(none)
    expect(made).not.toHaveBeenCalled()
  })

  it('tone maps an HDR film where ffmpeg can', async () => {
    const can = serviceWith()
    await can.service.framesOf({ ...FILM, hdr: true })
    await can.service.whenIdle()
    expect(can.made).toHaveBeenCalledWith(expect.objectContaining({ shouldTonemap: true }))

    const cannot = serviceWith({ canTonemap: false })
    await cannot.service.framesOf({ ...FILM, id: 8, hdr: true })
    await cannot.service.whenIdle()
    expect(cannot.made).toHaveBeenCalledWith(expect.objectContaining({ shouldTonemap: false }))
  })

  it('forgets media that is gone', async () => {
    const { service } = serviceWith()
    await service.framesOf(FILM)
    service.forget([FILM.id])
    await service.whenIdle()
    expect(await service.frame({ file: FILM, index: 0 })).toBeNull()
  })
})
