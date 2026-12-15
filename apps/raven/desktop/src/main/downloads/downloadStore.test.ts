import { AUTH_REFUSALS, DOWNLOAD_KINDS, DOWNLOAD_STATUS_KINDS, FAIL_REASONS } from '@raven/core'
import { describe, expect, it } from 'bun:test'
import {
  DOWNLOADS_VERSION,
  EMPTY_DOWNLOADS,
  FILING_KINDS,
  NO_PENDING,
  PICTURES_KINDS,
  UNASKED_PICTURES,
  queue,
  UNFILED,
} from '@/main/downloads/downloadState'
import { DOWNLOADS_DEBOUNCE_MS, loadDownloads } from '@/main/downloads/downloadStore'
import type { StateFs } from '@/main/stateStore'
import { entry } from '@/main/test/downloadEntries'
import { track } from '@/main/test/serverFakes'

const FILE = '/data/downloads.json'
const NOW = 1700000000000
const TRACK = track({ id: 31 })

const missing = (): Error => Object.assign(new Error('ENOENT'), { code: 'ENOENT' })

const createFakeFs = (initial: Record<string, string> = {}) => {
  const files = new Map(Object.entries(initial))
  const fs: StateFs = {
    readFile: async (path) => {
      const text = files.get(path)
      if (text === undefined) throw missing()
      return text
    },
    writeFile: async ({ path, data }) => {
      files.set(path, data)
    },
    rename: async ({ from, to }) => {
      const text = files.get(from)
      if (text === undefined) throw missing()
      files.delete(from)
      files.set(to, text)
    },
  }
  return { fs, files }
}

const load = (fs: StateFs) => loadDownloads({ fs, file: FILE, now: () => NOW })

describe('loadDownloads', () => {
  it('debounces writes by a second', () => {
    expect(DOWNLOADS_DEBOUNCE_MS).toBe(1000)
  })

  it('loads EMPTY_DOWNLOADS for a missing file, and set nothing aside', async () => {
    const { fs, files } = createFakeFs()
    expect(await load(fs)).toEqual({ state: EMPTY_DOWNLOADS, wasSetAside: false })
    expect(files.size).toBe(0)
  })

  it('keeps an unreadable file as .corrupt-<now>, loads empty and says it set one aside', async () => {
    const { fs, files } = createFakeFs({ [FILE]: '{"version":1,' })
    expect(await load(fs)).toEqual({ state: EMPTY_DOWNLOADS, wasSetAside: true })
    expect(files.has(FILE)).toBe(false)
    expect(files.get(`${FILE}.corrupt-${NOW}`)).toBe('{"version":1,')
  })

  it('keeps valid JSON of the wrong shape, and says it set one aside', async () => {
    const text = JSON.stringify({ version: 1, entries: [{ status: { kind: 'stalled' } }] })
    const { fs, files } = createFakeFs({ [FILE]: text })
    expect(await load(fs)).toEqual({ state: EMPTY_DOWNLOADS, wasSetAside: true })
    expect(files.get(`${FILE}.corrupt-${NOW}`)).toBe(text)
  })

  it('loads a valid file as written', async () => {
    const written = queue({
      state: EMPTY_DOWNLOADS,
      entries: [
        {
          downloadId: '00000000-0000-4000-8000-000000000001',
          serverId: '11111111-1111-4111-8111-111111111111',
          mediaId: 1,
          label: 'The Two Towers',
          group: { kind: 'movie', key: 'movie:1', title: 'The Two Towers', order: 0 },
          container: 'mkv',
          size: 1000,
          duration: null,
          watchedPercent: 90,
          sidecars: [],
          status: { kind: 'ready' },
          autoDelete: false,
          watchedAt: null,
          serverPosition: 0,
          pending: NO_PENDING,
          filing: UNFILED,
          pictures: UNASKED_PICTURES,
          createdAt: 1,
          track: undefined,
        },
      ],
    })
    const { fs } = createFakeFs({ [FILE]: JSON.stringify(written) })
    expect(await load(fs)).toEqual({ state: written, wasSetAside: false })
  })

  it("loads a track's entry with its `Track` and its group's id", async () => {
    const kept = {
      downloadId: '00000000-0000-4000-8000-000000000001',
      serverId: '11111111-1111-4111-8111-111111111111',
      mediaId: 31,
      label: 'Airbag',
      group: {
        kind: DOWNLOAD_KINDS.album,
        key: 'album:7',
        title: 'OK Computer',
        order: 0,
        cover: { albumId: 7, coverVersion: null },
        sourceId: 7,
      },
      container: 'flac',
      size: 1000,
      duration: 284,
      watchedPercent: 90,
      sidecars: [],
      status: { kind: DOWNLOAD_STATUS_KINDS.ready },
      autoDelete: false,
      watchedAt: null,
      serverPosition: 0,
      pending: NO_PENDING,
      filing: UNFILED,
      pictures: UNASKED_PICTURES,
      createdAt: 1,
      track: TRACK,
    }
    const written = { ...EMPTY_DOWNLOADS, entries: [kept] }
    const { fs } = createFakeFs({ [FILE]: JSON.stringify(written) })
    expect(await load(fs)).toEqual({
      state: { ...EMPTY_DOWNLOADS, entries: [kept] },
      wasSetAside: false,
    })
  })

  it('sets aside a file whose kept track is not a track', async () => {
    const notATrack = { ...entry(), track: { ...TRACK, disc: 'one' } }
    const text = JSON.stringify({ ...EMPTY_DOWNLOADS, entries: [notATrack] })
    const { fs } = createFakeFs({ [FILE]: text })
    expect(await load(fs)).toEqual({ state: EMPTY_DOWNLOADS, wasSetAside: true })
  })

  it('upgrades a version 1 file, whose pending and owed belong to no account', async () => {
    const SERVER_ID = '11111111-1111-4111-8111-111111111111'
    const notedBefore = { play: true, position: 120, furthest: 300, at: 5 }
    const entryV1 = {
      downloadId: '00000000-0000-4000-8000-000000000001',
      serverId: SERVER_ID,
      mediaId: 1,
      label: 'The Two Towers',
      group: { kind: DOWNLOAD_KINDS.movie, key: 'movie:1', title: 'The Two Towers', order: 0 },
      container: 'mkv',
      size: 1000,
      duration: null,
      watchedPercent: 90,
      sidecars: [],
      status: { kind: DOWNLOAD_STATUS_KINDS.ready },
      autoDelete: true,
      watchedAt: null,
      serverPosition: 0,
      pending: notedBefore,
      createdAt: 1,
    }
    const owedV1 = { serverId: SERVER_ID, mediaId: 2, pending: notedBefore }
    const text = JSON.stringify({
      version: 1,
      entries: [entryV1],
      autoDeleteDefault: true,
      owed: [owedV1],
    })
    const { fs, files } = createFakeFs({ [FILE]: text })
    const shared = { ...notedBefore, accountId: null }
    expect(await load(fs)).toEqual({
      state: {
        ...EMPTY_DOWNLOADS,
        entries: [
          {
            ...entryV1,
            pending: shared,
            track: undefined,
            filing: UNFILED,
            pictures: UNASKED_PICTURES,
          },
        ],
        autoDeleteDefault: true,
        owed: [{ ...owedV1, pending: shared }],
      },
      wasSetAside: false,
    })
    expect(EMPTY_DOWNLOADS.version).toBe(DOWNLOADS_VERSION)
    expect(files.get(FILE)).toBe(text)
  })

  it('upgrades a version 2 file, keeping of each failure only what its reason needs', async () => {
    // A version 2 entry kept no pictures before they were asked for.
    const { pictures: _pictures, ...queued } = entry()
    const failed = (fields: Record<string, string>) => ({
      ...queued,
      status: { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 4, ...fields },
    })
    // The raw failures as a version 2 file wrote them, each with a message whatever its reason.
    const V2_FAILURES = {
      changed: { reason: 'changed', message: '' },
      unauthorized: { reason: 'unauthorized', message: '' },
      other: { reason: 'other', message: 'Sign in to raven again' },
    }
    const changed = failed(V2_FAILURES.changed)
    const unauthorized = failed(V2_FAILURES.unauthorized)
    const other = failed(V2_FAILURES.other)
    const text = JSON.stringify({
      version: 2,
      entries: [queued, changed, unauthorized, other],
      autoDeleteDefault: false,
      owed: [],
    })
    const { fs, files } = createFakeFs({ [FILE]: text })
    const loaded = await load(fs)
    expect(loaded.wasSetAside).toBe(false)
    expect(loaded.state.version).toBe(DOWNLOADS_VERSION)
    expect(loaded.state.entries.map(({ status }) => status)).toEqual([
      queued.status,
      { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 4, reason: FAIL_REASONS.changed },
      {
        kind: DOWNLOAD_STATUS_KINDS.failed,
        bytes: 4,
        reason: FAIL_REASONS.account,
        refusal: AUTH_REFUSALS.signedOut,
      },
      {
        kind: DOWNLOAD_STATUS_KINDS.failed,
        bytes: 4,
        reason: FAIL_REASONS.other,
        message: 'Sign in to raven again',
      },
    ])
    // The file is written in the new shape only with the next change.
    expect(files.get(FILE)).toBe(text)
  })

  it('reads a file of this version as it is, and sets aside one whose failure lacks what it needs', async () => {
    const refused = {
      ...entry(),
      status: {
        kind: DOWNLOAD_STATUS_KINDS.failed,
        bytes: 0,
        reason: FAIL_REASONS.account,
        refusal: AUTH_REFUSALS.pending,
      },
    }
    const kept = { ...EMPTY_DOWNLOADS, entries: [refused] }
    expect((await load(createFakeFs({ [FILE]: JSON.stringify(kept) }).fs)).state).toEqual(kept)
    const outage = { ...refused, status: { ...refused.status, refusal: AUTH_REFUSALS.unavailable } }
    const text = JSON.stringify({ ...EMPTY_DOWNLOADS, entries: [outage] })
    expect(await load(createFakeFs({ [FILE]: text }).fs)).toEqual({
      state: EMPTY_DOWNLOADS,
      wasSetAside: true,
    })
  })

  it('upgrades a version 3 file, filing each entry by the library and pictures it kept', async () => {
    const library = { id: 3, name: 'Movies', isPrivate: false }
    const pictures = { art: null, logo: null, isComplete: true }
    const bare = (overrides: object) => {
      const { filing: _filing, pictures: _pictures, ...kept } = entry()
      return { ...kept, ...overrides }
    }
    const text = JSON.stringify({
      ...EMPTY_DOWNLOADS,
      version: 3,
      entries: [
        bare({ library, titleItemId: 12, pictures }),
        bare({ downloadId: '00000000-0000-4000-8000-000000000002', library }),
        bare({ downloadId: '00000000-0000-4000-8000-000000000003', titleItemId: null }),
      ],
    })
    const loaded = await load(createFakeFs({ [FILE]: text }).fs)
    expect(loaded.wasSetAside).toBe(false)
    expect(loaded.state.version).toBe(DOWNLOADS_VERSION)
    expect(loaded.state.entries.map((each) => [each.filing, each.pictures])).toEqual([
      [
        { kind: FILING_KINDS.filed, library, titleItemId: 12 },
        { kind: PICTURES_KINDS.asked, ...pictures },
      ],
      [{ kind: FILING_KINDS.filed, library, titleItemId: null }, UNASKED_PICTURES],
      [UNFILED, UNASKED_PICTURES],
    ])
  })

  it('reads a file queued by the outage retry as plainly queued, since the retry ended with the run', async () => {
    const retried = {
      ...entry(),
      status: { kind: DOWNLOAD_STATUS_KINDS.queued, isRetryAfterOutage: true },
    }
    const text = JSON.stringify({ ...EMPTY_DOWNLOADS, entries: [retried] })
    const loaded = await load(createFakeFs({ [FILE]: text }).fs)
    expect(loaded.state.entries.map(({ status }) => status)).toEqual([
      { kind: DOWNLOAD_STATUS_KINDS.queued },
    ])
  })
})
