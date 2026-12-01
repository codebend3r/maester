import { describe, expect, it } from 'bun:test'
import { NO_PENDING, remove, type Owed, type Pending } from '@/main/downloads/downloadState'
import { settleWithin, SYNC_DEBOUNCE_MS, SYNC_RETRY_MS } from '@/main/downloads/sync'
import { CALL_NAMES } from '@/main/servers/allowlist'
import type { ServerCallResult } from '@/main/servers/serverCalls'
import { ticks } from '@/main/test/downloadFakes'
import { fakeTimers } from '@/main/test/playerFakes'
import { entryFor, gate, ID, NO_CONTENT, NOW, SERVER_ID, setupSync } from '@/main/test/syncWorld'

const OTHER_ID = '00000000-0000-4000-8000-0000000000a1'
const THIRD_ID = '00000000-0000-4000-8000-0000000000a2'
const OTHER_SERVER_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const UNREACHABLE: ServerCallResult = { ok: false, message: 'unreachable' }

describe('constants', () => {
  it("are the spec's", () => {
    expect(SYNC_DEBOUNCE_MS).toBe(2000)
    expect(SYNC_RETRY_MS).toBe(300_000)
  })
})

describe('touch', () => {
  it('sends nothing until the debounce has run, then the play and the position in that order', async () => {
    const world = setupSync()
    world.note({ play: true, position: 300 })
    await ticks(3)
    expect(world.log).toEqual([])
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
  })

  it('sends once with the newer position when it is touched again within the debounce', async () => {
    const world = setupSync()
    world.note({ play: true, position: 300 })
    world.note({ position: 450 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 450, audio: null },
    ])
    expect(world.pending.size).toBe(1)
  })

  it('sends no play for a position alone', async () => {
    const world = setupSync()
    world.note({ position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
  })

  it('clears both the play and the position once the server answers 2xx', async () => {
    const world = setupSync()
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
    expect(world.pending.size).toBe(1)
    world.fireAt(SYNC_RETRY_MS)
    await ticks(3)
    expect(world.pending.size).toBe(0)
    expect(world.log).toHaveLength(2)
  })

  it('keeps a position saved between the send and the answer, and sends it after a debounce', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = (call) =>
      call.name === 'saveProgress' ? held.answer : Promise.resolve(NO_CONTENT)
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    world.note({ position: 360 })
    held.open(NO_CONTENT)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: false,
      position: 360,
      furthest: 360,
      at: NOW,
      accountId: null,
    })
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log.slice(2)).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 360, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('sends a play flagged while the position is out on the next round', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = () => held.answer
    world.note({ position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(3)
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    world.note({ play: true, position: 360 })
    held.open(NO_CONTENT)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: true,
      position: 360,
      furthest: 360,
      at: NOW,
      accountId: null,
    })
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 360, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('starts no second send for a download whose calls are still out', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = () => held.answer
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(3)
    world.note({ position: 360 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(3)
    expect(world.log).toEqual([{ name: CALL_NAMES.recordPlay, mediaId: 11 }])
    held.open(UNREACHABLE)
    await ticks(5)
    expect(world.log).toHaveLength(1)
    /**
     * The position saved meanwhile owes a send of its own, which waits for the retry now that
     * the server could not be reached.
     */
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toHaveLength(1)
    world.fireAt(SYNC_RETRY_MS)
    await ticks(8)
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 360, audio: null },
    ])
  })

  it('sends no position when the play did not get through', async () => {
    const world = setupSync()
    world.server.answer = async (call) =>
      call.name === 'recordPlay' ? { ok: false, message: 'unreachable' } : NO_CONTENT
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toEqual([{ name: CALL_NAMES.recordPlay, mediaId: 11 }])
    expect(world.pendingOf()).toEqual({
      play: true,
      position: 300,
      furthest: 300,
      at: NOW,
      accountId: null,
    })
  })

  it('keeps the play when only the position fails, and does not send the play again', async () => {
    const world = setupSync()
    world.server.answer = async (call) =>
      call.name === 'saveProgress' ? { ok: false, message: 'unreachable' } : NO_CONTENT
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: false,
      position: 300,
      furthest: 300,
      at: NOW,
      accountId: null,
    })
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_RETRY_MS)
    await ticks(5)
    expect(world.log.slice(2)).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
  })
})

describe('a scrub back', () => {
  it('sends the play, then the furthest position, then the last, and clears them all', async () => {
    const world = setupSync()
    world.note({ play: true, position: 2850 })
    world.note({ position: 2100 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(8)
    expect(world.log).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2850, audio: null },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2100, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('sends no furthest call when the last position is the furthest', async () => {
    const world = setupSync()
    world.note({ position: 2100 })
    world.note({ position: 2850 })
    await world.sync.runAll()
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2850, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('keeps a furthest raised during the call, and sends it before the last on the next round', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = (call) =>
      call.name === 'saveProgress' && call.position === 2100
        ? held.answer
        : Promise.resolve(NO_CONTENT)
    world.note({ position: 2850 })
    world.note({ position: 2100 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(8)
    world.note({ position: 2950 })
    world.note({ position: 2200 })
    held.open(NO_CONTENT)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: false,
      position: 2200,
      furthest: 2950,
      at: NOW,
      accountId: null,
    })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(8)
    expect(world.log.slice(2)).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2950, audio: null },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2200, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('stops the round when the furthest call fails, and keeps both positions', async () => {
    const world = setupSync()
    world.server.answer = async (call) =>
      call.name === 'saveProgress' ? { ok: false, message: 'unreachable' } : NO_CONTENT
    world.note({ play: true, position: 2850 })
    world.note({ position: 2100 })
    await world.sync.runAll()
    expect(world.log).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2850, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: 2100,
      furthest: 2850,
      at: NOW,
      accountId: null,
    })
  })
})

describe('an answer that is no success', () => {
  it('keeps pending when the server is unreachable, and the retry timer sends it again', async () => {
    const world = setupSync()
    world.server.answer = async () => ({ ok: false, message: 'unreachable' })
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: true,
      position: 300,
      furthest: 300,
      at: NOW,
      accountId: null,
    })
    expect(world.warnings).toEqual([])
    expect([...world.pending.values()].map(({ ms }) => ms)).toEqual([SYNC_RETRY_MS])
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_RETRY_MS)
    await ticks(5)
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('tries again after the retry it was given in place of the five minutes', async () => {
    const world = setupSync({ retryMs: 7000 })
    world.server.answer = async () => UNREACHABLE
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect([...world.pending.values()].map(({ ms }) => ms)).toEqual([7000])
    world.server.answer = async () => NO_CONTENT
    world.fireAt(7000)
    await ticks(5)
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('arms the retry again while something is still pending after a retry', async () => {
    const world = setupSync()
    world.server.answer = async () => ({ ok: false, message: 'unreachable' })
    world.note({ position: 300 })
    world.fireAt(SYNC_RETRY_MS)
    await ticks(5)
    expect([...world.pending.values()].map(({ ms }) => ms)).toContain(SYNC_RETRY_MS)
  })

  it('keeps pending on a 404, logs it once by title, and sends again only on the next runAll', async () => {
    const world = setupSync()
    world.server.answer = async () => ({ ok: true, status: 404, body: '' })
    world.note({ position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.pendingOf()).toEqual({
      play: false,
      position: 300,
      furthest: 300,
      at: NOW,
      accountId: null,
    })
    expect(world.warnings).toHaveLength(1)
    expect(world.warnings[0]).toContain('S01E01 Good News')
    expect(world.warnings[0]).toContain('404')
    expect(world.warnings[0]).not.toContain('/api')
    await ticks(5)
    expect(world.log).toHaveLength(1)
    await world.sync.runAll()
    expect(world.log).toHaveLength(2)
    expect(world.warnings).toHaveLength(1)
  })

  it('logs a 403 once, and logs again after a success cleared the title', async () => {
    const world = setupSync()
    world.server.answer = async () => ({ ok: true, status: 403, body: '' })
    world.note({ position: 300 })
    await world.sync.runAll()
    await world.sync.runAll()
    expect(world.warnings).toHaveLength(1)
    world.server.answer = async () => NO_CONTENT
    await world.sync.runAll()
    world.note({ position: 400 })
    world.server.answer = async () => ({ ok: true, status: 403, body: '' })
    await world.sync.runAll()
    expect(world.warnings).toHaveLength(2)
  })

  it('forgets a logged download once it is gone, so a new one of the same id is logged', async () => {
    const world = setupSync()
    world.server.answer = async () => ({ ok: true, status: 404, body: '' })
    world.note({ position: 300 })
    await world.sync.runAll()
    expect(world.warnings).toHaveLength(1)
    world.store.update((state) => ({ ...state, entries: [] }))
    await world.sync.runAll()
    world.store.update((state) => ({ ...state, entries: [entryFor()] }))
    world.note({ position: 300 })
    await world.sync.runAll()
    expect(world.warnings).toHaveLength(2)
  })

  it.each([401, 423, 500])('keeps pending on a %i without a word', async (status) => {
    const world = setupSync()
    world.server.answer = async () => ({ ok: true, status, body: '' })
    world.note({ play: true, position: 300 })
    await world.sync.runAll()
    expect(world.pendingOf()).toEqual({
      play: true,
      position: 300,
      furthest: 300,
      at: NOW,
      accountId: null,
    })
    expect(world.warnings).toEqual([])
  })

  it('warns, without the error text of a path, when a call throws', async () => {
    const world = setupSync()
    world.server.answer = async () => {
      throw new Error('boom')
    }
    world.note({ position: 300 })
    await world.sync.runAll()
    expect(world.warnings).toHaveLength(1)
    expect(world.warnings[0]).toContain('S01E01 Good News')
    expect(world.pendingOf()).toEqual({
      play: false,
      position: 300,
      furthest: 300,
      at: NOW,
      accountId: null,
    })
  })
})

describe('after an unreachable answer', () => {
  it("holds the server's touches for the retry, until a success lets them send again", async () => {
    const world = setupSync()
    world.server.answer = async () => UNREACHABLE
    world.note({ play: true, position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toHaveLength(1)
    world.note({ position: 310 })
    world.note({ position: 320 })
    expect([...world.pending.values()].map(({ ms }) => ms)).toEqual([SYNC_RETRY_MS])
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_RETRY_MS)
    await ticks(8)
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 320, audio: null },
    ])
    world.note({ position: 330 })
    expect([...world.pending.values()].map(({ ms }) => ms)).toContain(SYNC_DEBOUNCE_MS)
  })

  it('holds every download until the retry', async () => {
    const other = entryFor({ downloadId: OTHER_ID, mediaId: 12 })
    const world = setupSync({ entries: [entryFor(), other] })
    world.server.answer = async () => UNREACHABLE
    world.note({ position: 300 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    world.server.answer = async () => NO_CONTENT
    world.note({ downloadId: OTHER_ID, position: 40 })
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log.slice(1)).toEqual([])
  })
})

describe('the launch and retry runs', () => {
  type PendingAtProps = { at: number; position: number }

  const pendingAt = ({ at, position }: PendingAtProps): Pending => ({
    play: false,
    position,
    furthest: position,
    at,
    accountId: null,
  })

  it('send one download at a time, oldest first, and never what another server is owed', async () => {
    const newer = entryFor({ pending: pendingAt({ at: NOW + 2, position: 300 }) })
    const older = entryFor({
      downloadId: OTHER_ID,
      mediaId: 12,
      pending: pendingAt({ at: NOW + 1, position: 40 }),
    })
    const elsewhere = entryFor({
      downloadId: THIRD_ID,
      serverId: OTHER_SERVER_ID,
      mediaId: 13,
      pending: pendingAt({ at: NOW + 3, position: 50 }),
    })
    const world = setupSync({ entries: [newer, older, elsewhere] })
    const held = gate()
    world.server.answer = (call) =>
      call.name === 'saveProgress' && call.mediaId === 12
        ? held.answer
        : Promise.resolve(NO_CONTENT)
    const running = world.sync.runAll()
    await ticks(5)
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 12, position: 40, audio: null },
    ])
    held.open(NO_CONTENT)
    await running
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
  })

  it('end the round at its first unreachable answer, and the retry sends the rest in order', async () => {
    const newer = entryFor({ pending: pendingAt({ at: NOW + 2, position: 300 }) })
    const older = entryFor({
      downloadId: OTHER_ID,
      mediaId: 12,
      pending: pendingAt({ at: NOW + 1, position: 40 }),
    })
    const world = setupSync({ entries: [newer, older] })
    world.server.answer = async () => UNREACHABLE
    await world.sync.runAll()
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 12, position: 40, audio: null },
    ])
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_RETRY_MS)
    await ticks(10)
    expect(world.log.slice(1)).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 12, position: 40, audio: null },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
  })
})

describe('runAll', () => {
  it('sends at once what every download has pending, and nothing for one with nothing pending', async () => {
    const other = entryFor({ downloadId: OTHER_ID, mediaId: 12 })
    const world = setupSync({ entries: [entryFor(), other] })
    world.note({ position: 300 })
    await world.sync.runAll()
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    expect(world.pendingOf()).toEqual({
      play: false,
      position: null,
      furthest: null,
      at: NOW,
      accountId: null,
    })
  })

  it('settles only after the answers are in', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = () => held.answer
    world.note({ position: 300 })
    const settled = { value: false }
    const running = (async () => {
      await world.sync.runAll()
      settled.value = true
    })()
    await ticks(5)
    expect(settled.value).toBe(false)
    held.open(NO_CONTENT)
    await running
    expect(settled.value).toBe(true)
    expect(world.pendingOf()?.position).toBeNull()
  })

  it('sends a download that is out once, however many times it is run', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = () => held.answer
    world.note({ position: 300 })
    const first = world.sync.runAll()
    const second = world.sync.runAll()
    await ticks(3)
    held.open(NO_CONTENT)
    await Promise.all([first, second])
    expect(world.log).toHaveLength(1)
  })

  it('runFor sends only the downloads it names', async () => {
    const other = entryFor({ downloadId: OTHER_ID, mediaId: 12 })
    const world = setupSync({ entries: [entryFor(), other] })
    world.note({ position: 300 })
    world.note({ downloadId: OTHER_ID, position: 40 })
    await world.sync.runFor({ downloadIds: [OTHER_ID] })
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 12, position: 40, audio: null },
    ])
  })

  it('sends nothing for a download deleted before its debounce ran', async () => {
    const world = setupSync()
    world.note({ position: 300 })
    world.store.update((state) => ({ ...state, entries: [] }))
    world.fireAt(SYNC_DEBOUNCE_MS)
    await ticks(5)
    expect(world.log).toEqual([])
  })
})

describe('what removed downloads owe', () => {
  const OWED_PENDING = { play: true, position: 300, furthest: 2900, at: NOW, accountId: null }
  const owedFor = (overrides: Partial<Owed> = {}): Owed => ({
    serverId: SERVER_ID,
    mediaId: 11,
    pending: OWED_PENDING,
    ...overrides,
  })

  it('sends the play, the furthest and the last position of an owed item, then drops it', async () => {
    const world = setupSync({ entries: [], owed: [owedFor()] })
    await world.sync.runAll()
    expect(world.log).toEqual([
      { name: CALL_NAMES.recordPlay, mediaId: 11 },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 2900, audio: null },
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    expect(world.store.read().owed).toEqual([])
  })

  it('keeps an owed item while its server is unreachable, and the retry sends it', async () => {
    const world = setupSync({ entries: [], owed: [owedFor()] })
    world.server.answer = async () => UNREACHABLE
    await world.sync.runAll()
    expect(world.store.read().owed).toEqual([owedFor()])
    expect([...world.pending.values()].map(({ ms }) => ms)).toEqual([SYNC_RETRY_MS])
    world.server.answer = async () => NO_CONTENT
    world.fireAt(SYNC_RETRY_MS)
    await ticks(10)
    expect(world.store.read().owed).toEqual([])
    expect(world.pending.size).toBe(0)
  })

  it('keeps what the server did not take yet, and sends no play twice', async () => {
    const world = setupSync({ entries: [], owed: [owedFor()] })
    world.server.answer = async (call) => (call.name === 'recordPlay' ? NO_CONTENT : UNREACHABLE)
    await world.sync.runAll()
    expect(world.store.read().owed).toEqual([
      owedFor({ pending: { ...OWED_PENDING, play: false } }),
    ])
    world.server.answer = async () => NO_CONTENT
    await world.sync.runAll()
    expect(world.log.filter(({ name }) => name === 'recordPlay')).toHaveLength(1)
    expect(world.store.read().owed).toEqual([])
  })

  it.each([403, 404])(
    'drops an owed item the server answers %i for, and says so once without a path',
    async (status) => {
      const world = setupSync({ entries: [], owed: [owedFor(), owedFor({ mediaId: 12 })] })
      world.server.answer = async (call) =>
        call.name === 'recordPlay' && call.mediaId === 11
          ? { ok: true, status, body: '' }
          : NO_CONTENT
      await world.sync.runAll()
      expect(world.store.read().owed).toEqual([])
      expect(world.log.filter((call) => 'mediaId' in call && call.mediaId === 11)).toEqual([
        { name: CALL_NAMES.recordPlay, mediaId: 11 },
      ])
      expect(world.warnings).toHaveLength(1)
      expect(world.warnings[0]).toContain(String(status))
      expect(world.warnings[0]).not.toContain('/api')
    },
  )

  it('keeps an owed item on a 500 without a word', async () => {
    const world = setupSync({ entries: [], owed: [owedFor()] })
    world.server.answer = async () => ({ ok: true, status: 500, body: '' })
    await world.sync.runAll()
    expect(world.store.read().owed).toEqual([owedFor()])
    expect(world.warnings).toEqual([])
  })

  it("sends a server's owed items and downloads one at a time, oldest pending first", async () => {
    const world = setupSync({
      entries: [
        entryFor({
          mediaId: 12,
          pending: { ...NO_PENDING, position: 40, furthest: 40, at: NOW + 2 },
        }),
      ],
      owed: [
        owedFor({
          mediaId: 13,
          pending: { ...NO_PENDING, position: 50, furthest: 50, at: NOW + 3 },
        }),
        owedFor({ pending: { ...NO_PENDING, position: 30, furthest: 30, at: NOW + 1 } }),
      ],
    })
    await world.sync.runAll()
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 30, audio: null },
      { name: CALL_NAMES.saveProgress, mediaId: 12, position: 40, audio: null },
      { name: CALL_NAMES.saveProgress, mediaId: 13, position: 50, audio: null },
    ])
  })

  it('clears what a send carried from the owed item when its download was removed meanwhile', async () => {
    const world = setupSync()
    const held = gate()
    world.server.answer = (call) =>
      call.name === 'recordPlay' ? held.answer : Promise.resolve(UNREACHABLE)
    world.note({ play: true, position: 300 })
    const running = world.sync.runFor({ downloadIds: [ID] })
    await ticks(3)
    world.store.update((state) => remove({ state, downloadId: ID }))
    expect(world.store.read().owed).toHaveLength(1)
    held.open(NO_CONTENT)
    await running
    expect(world.store.read().owed).toEqual([
      {
        serverId: SERVER_ID,
        mediaId: 11,
        pending: { play: false, position: 300, furthest: 300, at: NOW, accountId: null },
      },
    ])
  })

  it('runFor leaves owed items to the runs of every download', async () => {
    const world = setupSync({ owed: [owedFor({ mediaId: 12 })] })
    world.note({ position: 300 })
    await world.sync.runFor({ downloadIds: [ID] })
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    expect(world.store.read().owed).toHaveLength(1)
  })
})

describe('dispose', () => {
  it('clears the debounce and the retry timers, and starts nothing after', async () => {
    const world = setupSync()
    world.note({ position: 300 })
    expect(world.pending.size).toBe(2)
    world.sync.dispose()
    expect(world.pending.size).toBe(0)
    world.sync.touch({ downloadId: ID })
    await world.sync.runAll()
    expect(world.pending.size).toBe(0)
    expect(world.log).toEqual([])
  })

  it("lets a send already out finish, but starts no later download's send in its round", async () => {
    const pendingAt = (at: number): Pending => ({
      play: false,
      position: 300,
      furthest: 300,
      at,
      accountId: null,
    })
    const world = setupSync({
      entries: [
        entryFor({ pending: pendingAt(NOW + 1) }),
        entryFor({ downloadId: OTHER_ID, mediaId: 12, pending: pendingAt(NOW + 2) }),
      ],
    })
    const held = gate()
    world.server.answer = () => held.answer
    const running = world.sync.runAll()
    await ticks(3)
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    world.sync.dispose()
    held.open(NO_CONTENT)
    await running
    expect(world.log).toEqual([
      { name: CALL_NAMES.saveProgress, mediaId: 11, position: 300, audio: null },
    ])
    expect(world.pendingOf()?.position).toBeNull()
    expect(world.pendingOf(OTHER_ID)?.position).toBe(300)
  })
})

describe('settleWithin', () => {
  const setupWait = () => {
    const { timers, pending } = fakeTimers()
    const warnings: string[] = []
    const wait = (work: Promise<void>) =>
      settleWithin({ work, timers, ms: 2000, warn: (message) => warnings.push(message) })
    return { wait, pending, warnings }
  }

  it('settles when the work does, and clears its timer', async () => {
    const world = setupWait()
    await world.wait(Promise.resolve())
    expect(world.pending.size).toBe(0)
  })

  it('settles when the wait is over, though the work never does', async () => {
    const world = setupWait()
    const waiting = world.wait(new Promise(() => undefined))
    const [timer] = [...world.pending.values()]
    expect(timer?.ms).toBe(2000)
    timer?.run()
    await waiting
  })

  it('settles, and warns without a title, when the work rejects', async () => {
    const world = setupWait()
    await world.wait(Promise.reject(new Error('boom')))
    expect(world.warnings).toHaveLength(1)
    expect(world.warnings[0]).toContain('boom')
    expect(world.pending.size).toBe(0)
  })
})
