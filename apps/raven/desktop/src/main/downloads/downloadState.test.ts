import { describe, expect, it } from 'bun:test'
import {
  AUTH_REFUSALS,
  DOWNLOAD_STATUS_KINDS,
  PICTURE_EXTENSIONS,
  FAIL_REASONS,
  PAUSE_REASONS,
  bytesOf,
} from '@raven/core'
import {
  DOWNLOADS_FILE,
  DOWNLOADS_VERSION,
  EMPTY_DOWNLOADS,
  advance,
  clearPending,
  entryById,
  entryByMedia,
  fail,
  finish,
  forgetServerPosition,
  FILING_KINDS,
  isAfterOutage,
  isDownloadEntry,
  isPictureFolder,
  libraryOfEntry,
  UNASKED_PICTURES,
  setFiling,
  setPictures,
  isDownloadsState,
  isWaitingOnOutage,
  noteWatched,
  notePending,
  pause,
  pauseEverything,
  pauseUnderWay,
  queue,
  remove,
  removeAll,
  resume,
  sameGroup,
  setAutoDelete,
  setAutoDeleteDefault,
  setSidecars,
  sortDownloads,
  start,
  type DownloadEntry,
  type DownloadsState,
  isPicturesComplete,
  PICTURES_KINDS,
  savedPicturesOf,
} from '@/main/downloads/downloadState'
import { entry, id, SERVER_A, SERVER_B, stateOf } from '@/main/test/downloadEntries'

const ID = id(1)

describe('the guards', () => {
  it('names the file', () => {
    expect(DOWNLOADS_FILE).toBe('downloads.json')
  })

  it('accepts the empty state and a full entry', () => {
    expect(isDownloadsState(EMPTY_DOWNLOADS)).toBe(true)
    const full = entry({
      sidecars: [{ trackId: 'external-3', title: 'English', language: 'en' }],
      status: { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 10, reason: PAUSE_REASONS.viewer },
      pending: { play: true, position: 12, furthest: 30, at: 5, accountId: null },
    })
    expect(isDownloadEntry(full)).toBe(true)
    expect(isDownloadsState(stateOf(full))).toBe(true)
  })

  it('accepts what removed downloads still owe their servers, and refuses an owed item of no server', () => {
    const pending = { play: true, position: 12, furthest: 30, at: 5, accountId: null }
    expect(
      isDownloadsState({ ...EMPTY_DOWNLOADS, owed: [{ serverId: SERVER_A, mediaId: 1, pending }] }),
    ).toBe(true)
    expect(
      isDownloadsState({ ...EMPTY_DOWNLOADS, owed: [{ serverId: 'vhagar', mediaId: 1, pending }] }),
    ).toBe(false)
    expect(EMPTY_DOWNLOADS.owed).toEqual([])
  })

  it('refuses a status kind it does not know', () => {
    expect(isDownloadEntry({ ...entry(), status: { kind: 'stalled', bytes: 1 } })).toBe(false)
    expect(isDownloadsState({ ...EMPTY_DOWNLOADS, version: DOWNLOADS_VERSION + 1 })).toBe(false)
  })

  it('keeps why a download stopped as a reason, never as the words the page shows', () => {
    const withStatus = (status: unknown) => ({ ...entry(), status })
    expect(
      isDownloadEntry(
        withStatus({
          kind: DOWNLOAD_STATUS_KINDS.paused,
          bytes: 1,
          reason: PAUSE_REASONS.relocked,
        }),
      ),
    ).toBe(true)
    expect(
      isDownloadEntry(
        withStatus({
          kind: DOWNLOAD_STATUS_KINDS.failed,
          bytes: 1,
          reason: FAIL_REASONS.other,
          message: 'x',
        }),
      ),
    ).toBe(true)
    expect(
      isDownloadEntry(withStatus({ kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 1, message: null })),
    ).toBe(false)
    // A reason no version of Raven pauses for.
    expect(
      isDownloadEntry(
        withStatus({ kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 1, reason: 'asleep' }),
      ),
    ).toBe(false)
    expect(
      isDownloadEntry(withStatus({ kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 1, message: 'x' })),
    ).toBe(false)
    expect(
      isDownloadEntry(
        withStatus({
          kind: DOWNLOAD_STATUS_KINDS.failed,
          bytes: 1,
          reason: PAUSE_REASONS.relocked,
          message: '',
        }),
      ),
    ).toBe(false)
  })

  it("takes a library's Watched at only as a whole percentage from 1 to 100, as core's guard does", () => {
    expect(isDownloadEntry(entry({ watchedPercent: 1 }))).toBe(true)
    expect(isDownloadEntry(entry({ watchedPercent: 100 }))).toBe(true)
    expect(isDownloadEntry(entry({ watchedPercent: 0 }))).toBe(false)
    expect(isDownloadEntry(entry({ watchedPercent: 101 }))).toBe(false)
    expect(isDownloadEntry(entry({ watchedPercent: 89.5 }))).toBe(false)
  })

  it('refuses a container or a track id that is not a safe path segment', () => {
    expect(isDownloadEntry(entry({ container: '../x' }))).toBe(false)
    expect(isDownloadEntry(entry({ container: 'MKV' }))).toBe(false)
    expect(isDownloadEntry(entry({ container: 'mkv' }))).toBe(true)
    const withTrack = (trackId: string) =>
      entry({ sidecars: [{ trackId, title: 'English', language: 'en' }] })
    expect(isDownloadEntry(withTrack('embedded-0'))).toBe(false)
    expect(isDownloadEntry(withTrack('external-../x'))).toBe(false)
    expect(isDownloadEntry(withTrack('external-2'))).toBe(true)
  })

  it('refuses a download id that is not opaque', () => {
    expect(isDownloadEntry(entry({ downloadId: 'one' }))).toBe(false)
  })

  it('takes a size only as a whole number of bytes above 0', () => {
    expect(isDownloadEntry(entry({ size: 1 }))).toBe(true)
    expect(isDownloadEntry(entry({ size: Number.MAX_SAFE_INTEGER }))).toBe(true)
    expect(isDownloadEntry(entry({ size: -1 }))).toBe(false)
    expect(isDownloadEntry(entry({ size: 0 }))).toBe(false)
    expect(isDownloadEntry(entry({ size: 1.5 }))).toBe(false)
    expect(isDownloadEntry(entry({ size: Number.MAX_SAFE_INTEGER + 1 }))).toBe(false)
  })
})

describe('the library and pictures an entry keeps', () => {
  const library = { id: 3, name: 'Movies', isPrivate: true }
  const art = { id: id(7), folder: 'item-12', extension: PICTURE_EXTENSIONS.jpg } as const
  const logo = { id: id(8), folder: 'item-12', extension: PICTURE_EXTENSIONS.png } as const

  it('accepts an entry filed or not, and one whose pictures are saved or not yet asked for', () => {
    expect(isDownloadEntry(entry())).toBe(true)
    expect(
      isDownloadEntry({
        ...entry(),
        filing: { kind: FILING_KINDS.filed, library, titleItemId: 12 },
        pictures: { kind: PICTURES_KINDS.asked, art, logo, isComplete: true },
      }),
    ).toBe(true)
    expect(
      isDownloadEntry({
        ...entry(),
        filing: { kind: FILING_KINDS.filed, library, titleItemId: null },
        pictures: { kind: PICTURES_KINDS.asked, art: null, logo: null, isComplete: false },
      }),
    ).toBe(true)
    const without = (field: string) =>
      Object.fromEntries(Object.entries(entry()).filter(([key]) => key !== field))
    expect(isDownloadEntry(without('filing'))).toBe(false)
    expect(isDownloadEntry(without('pictures'))).toBe(false)
    // Pictures as version 3 kept them, untagged, are read at the store's boundary, never here.
    expect(isDownloadEntry({ ...entry(), pictures: { art, logo, isComplete: true } })).toBe(false)
  })

  it('reads the saved pictures and whether they are settled, none before they were asked for', () => {
    expect(savedPicturesOf(UNASKED_PICTURES)).toEqual({ art: null, logo: null })
    expect(isPicturesComplete(UNASKED_PICTURES)).toBe(false)
    const asked = { kind: PICTURES_KINDS.asked, art, logo: null, isComplete: true } as const
    expect(savedPicturesOf(asked)).toMatchObject({ art, logo: null })
    expect(isPicturesComplete(asked)).toBe(true)
    expect(isPicturesComplete({ ...asked, isComplete: false })).toBe(false)
  })

  it('refuses a picture whose folder, id or extension could name another path', () => {
    const withArt = (changed: object) =>
      isDownloadEntry({
        ...entry(),
        pictures: {
          kind: PICTURES_KINDS.asked,
          art: { ...art, ...changed },
          logo: null,
          isComplete: true,
        },
      })
    expect(withArt({})).toBe(true)
    expect(withArt({ folder: '../11' })).toBe(false)
    expect(withArt({ folder: 'item-12/x' })).toBe(false)
    expect(withArt({ folder: 'album-07' })).toBe(false)
    expect(withArt({ id: 'poster' })).toBe(false)
    expect(withArt({ extension: 'svg' })).toBe(false)
    expect(isDownloadEntry({ ...entry(), pictures: { art, logo: null } })).toBe(false)
    const filedAs = (changed: object) =>
      isDownloadEntry({ ...entry(), filing: { kind: FILING_KINDS.filed, library, ...changed } })
    expect(filedAs({ titleItemId: 12 })).toBe(true)
    expect(filedAs({ library: { id: 3, name: 'Movies' }, titleItemId: 12 })).toBe(false)
    expect(filedAs({ titleItemId: 0 })).toBe(false)
    expect(isPictureFolder('item-12')).toBe(true)
    expect(isPictureFolder('album-7')).toBe(true)
    expect(isPictureFolder(12)).toBe(false)
  })

  it('files an entry under its library and its title, and no entry for an unknown id', () => {
    const state = stateOf(entry())
    const filing = { kind: FILING_KINDS.filed, library, titleItemId: 12 } as const
    const filed = setFiling({ state, downloadId: ID, filing })
    expect(entryById({ state: filed, downloadId: ID })).toMatchObject({ filing })
    expect(libraryOfEntry(entry({ filing }))).toEqual(library)
    expect(libraryOfEntry(entry())).toBeNull()
    expect(setFiling({ state, downloadId: id(9), filing })).toBe(state)
  })

  it("sets a title's pictures on each of its entries and leaves the rest", () => {
    const state = stateOf(
      entry(),
      entry({ downloadId: id(2), mediaId: 2 }),
      entry({ downloadId: id(3), mediaId: 3 }),
    )
    const pictures = { kind: PICTURES_KINDS.asked, art, logo, isComplete: true }
    const kept = setPictures({ state, downloadIds: [ID, id(2)], pictures })
    expect(kept.entries.map((each) => each.pictures)).toEqual([
      pictures,
      pictures,
      UNASKED_PICTURES,
    ])
    expect(setPictures({ state, downloadIds: [], pictures })).toBe(state)
  })
})

describe('lookups', () => {
  const state = stateOf(entry(), entry({ downloadId: id(2), serverId: SERVER_B, mediaId: 2 }))

  it('finds by download id, or null', () => {
    expect(entryById({ state, downloadId: id(2) })?.mediaId).toBe(2)
    expect(entryById({ state, downloadId: id(9) })).toBeNull()
  })

  it('finds by server and media, or null', () => {
    expect(entryByMedia({ state, serverId: SERVER_B, mediaId: 2 })?.downloadId).toBe(id(2))
    expect(entryByMedia({ state, serverId: SERVER_A, mediaId: 2 })).toBeNull()
  })
})

describe('queue', () => {
  it('appends in order', () => {
    const one = entry({ downloadId: id(1), mediaId: 1 })
    const two = entry({ downloadId: id(2), mediaId: 2 })
    expect(queue({ state: EMPTY_DOWNLOADS, entries: [one, two] }).entries).toEqual([one, two])
  })

  it('skips a server and media already there, and repeats inside the batch', () => {
    const one = entry({ downloadId: id(1), mediaId: 1 })
    const again = entry({ downloadId: id(2), mediaId: 1 })
    const other = entry({ downloadId: id(3), mediaId: 1, serverId: SERVER_B })
    const next = queue({
      state: stateOf(one),
      entries: [again, other, { ...other, downloadId: id(4) }],
    })
    expect(next.entries.map((each) => each.downloadId)).toEqual([id(1), id(3)])
  })

  it('returns the same state when nothing is new', () => {
    const state = stateOf(entry())
    expect(queue({ state, entries: [entry({ downloadId: id(2) })] })).toBe(state)
    expect(queue({ state, entries: [] })).toBe(state)
  })
})

describe('start', () => {
  it('moves a queued entry to downloading at 0 bytes', () => {
    const next = start({
      state: stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.queued } })),
      downloadId: ID,
    })
    expect(next.entries[0]?.status).toEqual({ kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 0 })
  })

  // A run that began for a queued file must not undo a pause or a failure that came meanwhile.
  it.each([
    ['paused', { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 40, reason: PAUSE_REASONS.noSpace }],
    [
      'failed',
      {
        kind: DOWNLOAD_STATUS_KINDS.failed,
        bytes: 70,
        reason: FAIL_REASONS.other,
        message: 'boom',
      },
    ],
    ['ready', { kind: DOWNLOAD_STATUS_KINDS.ready }],
    ['downloading', { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 5 }],
  ])('refuses %s with the same state', (_name, status) => {
    const state = stateOf(entry({ status }))
    expect(start({ state, downloadId: ID })).toBe(state)
  })
})

describe('advance', () => {
  it('moves the bytes of a downloading entry', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 5 } }))
    expect(advance({ state, downloadId: ID, bytes: 50 }).entries[0]?.status).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.downloading,
      bytes: 50,
    })
  })

  it('refuses any other status with the same state', () => {
    const state = stateOf(
      entry({
        status: { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 5, reason: PAUSE_REASONS.viewer },
      }),
    )
    expect(advance({ state, downloadId: ID, bytes: 50 })).toBe(state)
  })

  it('returns the same state for the bytes it already has', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 5 } }))
    expect(advance({ state, downloadId: ID, bytes: 5 })).toBe(state)
  })
})

describe('pause', () => {
  it('keeps the bytes and the reason', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 30 } }))
    expect(
      pause({ state, downloadId: ID, reason: PAUSE_REASONS.unreachable }).entries[0]?.status,
    ).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.paused,
      bytes: 30,
      reason: PAUSE_REASONS.unreachable,
    })
  })

  it('pauses a queued entry at zero bytes, for the viewer', () => {
    expect(
      pause({ state: stateOf(entry()), downloadId: ID, reason: PAUSE_REASONS.viewer }).entries[0]
        ?.status,
    ).toEqual({ kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 0, reason: PAUSE_REASONS.viewer })
  })

  it('refuses a ready entry with the same state', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.ready } }))
    expect(pause({ state, downloadId: ID, reason: PAUSE_REASONS.viewer })).toBe(state)
  })
})

describe('pauseUnderWay', () => {
  it('pauses only the queued and downloading entries', () => {
    const state = stateOf(
      entry({ downloadId: id(1), mediaId: 1, status: { kind: DOWNLOAD_STATUS_KINDS.queued } }),
      entry({
        downloadId: id(2),
        mediaId: 2,
        status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 9 },
      }),
      entry({ downloadId: id(3), mediaId: 3, status: { kind: DOWNLOAD_STATUS_KINDS.ready } }),
      entry({
        downloadId: id(4),
        mediaId: 4,
        status: {
          kind: DOWNLOAD_STATUS_KINDS.failed,
          bytes: 1,
          reason: FAIL_REASONS.other,
          message: 'x',
        },
      }),
    )
    const next = pauseUnderWay({ state, reason: PAUSE_REASONS.relocked })
    expect(next.entries.map((each) => each.status)).toEqual([
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 0, reason: PAUSE_REASONS.relocked },
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 9, reason: PAUSE_REASONS.relocked },
      { kind: DOWNLOAD_STATUS_KINDS.ready },
      { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 1, reason: FAIL_REASONS.other, message: 'x' },
    ])
  })

  it('returns the same state when nothing is touched', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.ready } }))
    expect(pauseUnderWay({ state, reason: PAUSE_REASONS.viewer })).toBe(state)
  })
})

describe('pauseEverything', () => {
  it('pauses what runs or waits, and what waits on an outage, for the viewer', () => {
    const state = stateOf(
      entry({ downloadId: id(1), mediaId: 1, status: { kind: DOWNLOAD_STATUS_KINDS.queued } }),
      entry({
        downloadId: id(2),
        mediaId: 2,
        status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 9 },
      }),
      entry({
        downloadId: id(3),
        mediaId: 3,
        status: { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 4, reason: PAUSE_REASONS.unreachable },
      }),
      entry({
        downloadId: id(4),
        mediaId: 4,
        status: { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 5, reason: FAIL_REASONS.unreachable },
      }),
      entry({
        downloadId: id(5),
        mediaId: 5,
        status: { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 6, reason: PAUSE_REASONS.relocked },
      }),
      entry({
        downloadId: id(6),
        mediaId: 6,
        status: { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 7, reason: FAIL_REASONS.changed },
      }),
      entry({ downloadId: id(7), mediaId: 7, status: { kind: DOWNLOAD_STATUS_KINDS.ready } }),
    )
    expect(pauseEverything(state).entries.map((each) => each.status)).toEqual([
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 0, reason: PAUSE_REASONS.viewer },
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 9, reason: PAUSE_REASONS.viewer },
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 4, reason: PAUSE_REASONS.viewer },
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 5, reason: PAUSE_REASONS.viewer },
      { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 6, reason: PAUSE_REASONS.relocked },
      { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 7, reason: FAIL_REASONS.changed },
      { kind: DOWNLOAD_STATUS_KINDS.ready },
    ])
  })

  it('returns the same state when nothing is touched', () => {
    const state = stateOf(
      entry({
        status: { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 1, reason: PAUSE_REASONS.viewer },
      }),
    )
    expect(pauseEverything(state)).toBe(state)
  })
})

describe('isWaitingOnOutage', () => {
  it('is true for a file paused or failed for an outage, and no other', () => {
    const of = (status: DownloadEntry['status']) => isWaitingOnOutage(entry({ status }))
    expect(
      of({ kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 0, reason: PAUSE_REASONS.unreachable }),
    ).toBe(true)
    expect(
      of({ kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 0, reason: FAIL_REASONS.unreachable }),
    ).toBe(true)
    expect(of({ kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 0, reason: PAUSE_REASONS.viewer })).toBe(
      false,
    )
    expect(of({ kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 0, reason: FAIL_REASONS.gone })).toBe(
      false,
    )
    expect(of({ kind: DOWNLOAD_STATUS_KINDS.queued })).toBe(false)
  })
})

describe('resume', () => {
  it.each([
    ['paused', { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 3, reason: PAUSE_REASONS.viewer }],
    [
      'failed',
      { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 3, reason: FAIL_REASONS.other, message: 'x' },
    ],
  ])('makes %s queued', (_name, status) => {
    expect(
      resume({ state: stateOf(entry({ status })), downloadId: ID, isRetryAfterOutage: false })
        .entries[0]?.status,
    ).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.queued,
    })
  })

  it('refuses a downloading entry with the same state', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 3 } }))
    expect(resume({ state, downloadId: ID, isRetryAfterOutage: false })).toBe(state)
  })

  it("marks what the outage retry requeues, until the viewer's own resume or its start", () => {
    const failed = entry({
      status: { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 3, reason: FAIL_REASONS.unreachable },
    })
    const retried = resume({ state: stateOf(failed), downloadId: ID, isRetryAfterOutage: true })
    const [requeued] = retried.entries
    expect(requeued?.status).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.queued,
      isRetryAfterOutage: true,
    })
    expect(requeued !== undefined && isAfterOutage(requeued)).toBe(true)
    expect(resume({ state: retried, downloadId: ID, isRetryAfterOutage: true })).toBe(retried)
    const viewers = resume({ state: retried, downloadId: ID, isRetryAfterOutage: false })
    expect(viewers.entries[0]?.status).toEqual({ kind: DOWNLOAD_STATUS_KINDS.queued })
    const started = start({ state: retried, downloadId: ID })
    expect(started.entries[0]?.status).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.downloading,
      bytes: 0,
    })
    expect(isAfterOutage(entry())).toBe(false)
  })
})

describe('fail and finish', () => {
  it('fail keeps the bytes, the reason and the words of an other failure', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 12 } }))
    expect(
      fail({ state, downloadId: ID, failure: { reason: FAIL_REASONS.other, message: 'write EIO' } })
        .entries[0]?.status,
    ).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.failed,
      bytes: 12,
      reason: FAIL_REASONS.other,
      message: 'write EIO',
    })
  })

  it('fail keeps no words for a reason that says it all', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 12 } }))
    expect(
      fail({ state, downloadId: ID, failure: { reason: FAIL_REASONS.noSpace } }).entries[0]?.status,
    ).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.failed,
      bytes: 12,
      reason: FAIL_REASONS.noSpace,
    })
  })

  it('fail keeps why the server refused the account', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 12 } }))
    const failure = { reason: FAIL_REASONS.account, refusal: AUTH_REFUSALS.revoked } as const
    expect(fail({ state, downloadId: ID, failure }).entries[0]?.status).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.failed,
      bytes: 12,
      ...failure,
    })
  })

  it('finish makes the entry ready', () => {
    const state = stateOf(
      entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 1000 } }),
    )
    expect(finish({ state, downloadId: ID }).entries[0]?.status).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.ready,
    })
  })

  it('a ready entry stays as it is', () => {
    const state = stateOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.ready } }))
    expect(fail({ state, downloadId: ID, failure: { reason: FAIL_REASONS.changed } })).toBe(state)
    expect(finish({ state, downloadId: ID })).toBe(state)
  })
})

describe('remove and removeAll', () => {
  const state = stateOf(
    entry({ downloadId: id(1), mediaId: 1 }),
    entry({ downloadId: id(2), mediaId: 2, serverId: SERVER_B }),
  )

  it('remove drops one entry', () => {
    expect(remove({ state, downloadId: id(1) }).entries.map((each) => each.downloadId)).toEqual([
      id(2),
    ])
  })

  it('removeAll drops every entry and keeps the default', () => {
    const next = removeAll({ ...state, autoDeleteDefault: true })
    expect(next.entries).toEqual([])
    expect(next.autoDeleteDefault).toBe(true)
  })

  it('removeAll of nothing returns the same state', () => {
    expect(removeAll(EMPTY_DOWNLOADS)).toBe(EMPTY_DOWNLOADS)
  })
})

describe('setSidecars', () => {
  const sidecars = [{ trackId: 'external-0', title: 'English', language: 'en' }]

  it('sets the subtitles kept beside the video', () => {
    expect(
      setSidecars({ state: stateOf(entry()), downloadId: ID, sidecars }).entries[0]?.sidecars,
    ).toEqual(sidecars)
  })

  it('returns the same state for no subtitles where there were none', () => {
    const state = stateOf(entry())
    expect(setSidecars({ state, downloadId: ID, sidecars: [] })).toBe(state)
  })
})

describe('auto-delete', () => {
  it('setAutoDelete sets one entry', () => {
    const next = setAutoDelete({
      state: stateOf(entry()),
      downloadId: ID,
      autoDelete: true,
      at: 500,
    })
    expect(next.entries[0]?.autoDelete).toBe(true)
  })

  it('setAutoDelete to the same value returns the same state', () => {
    const state = stateOf(entry({ autoDelete: true, watchedAt: 100 }))
    expect(setAutoDelete({ state, downloadId: ID, autoDelete: true, at: 500 })).toBe(state)
  })

  it('setAutoDelete moves an older watchedAt up to the switch when it is turned on', () => {
    const next = setAutoDelete({
      state: stateOf(entry({ watchedAt: 100 })),
      downloadId: ID,
      autoDelete: true,
      at: 500,
    })
    expect(next.entries[0]).toMatchObject({ autoDelete: true, watchedAt: 500 })
  })

  it('setAutoDelete leaves watchedAt when turned off, and a title not watched unwatched', () => {
    const off = setAutoDelete({
      state: stateOf(entry({ autoDelete: true, watchedAt: 100 })),
      downloadId: ID,
      autoDelete: false,
      at: 500,
    })
    expect(off.entries[0]).toMatchObject({ autoDelete: false, watchedAt: 100 })
    const unwatched = setAutoDelete({
      state: stateOf(entry()),
      downloadId: ID,
      autoDelete: true,
      at: 500,
    })
    expect(unwatched.entries[0]?.watchedAt).toBeNull()
  })

  it('setAutoDeleteDefault sets the default, and the same value changes nothing', () => {
    const on = setAutoDeleteDefault({ state: EMPTY_DOWNLOADS, autoDelete: true })
    expect(on.autoDeleteDefault).toBe(true)
    expect(setAutoDeleteDefault({ state: on, autoDelete: true })).toBe(on)
  })
})

describe('noteWatched', () => {
  const watch = (state: DownloadsState, position: number, duration: number | null = 200) =>
    noteWatched({ state, downloadId: ID, position, duration, at: 777 })

  it('sets watchedAt once the position reaches the percent', () => {
    expect(watch(stateOf(entry()), 180).entries[0]?.watchedAt).toBe(777)
  })

  it('does nothing before the percent', () => {
    const state = stateOf(entry())
    expect(watch(state, 179)).toBe(state)
  })

  it('keeps an earlier watchedAt', () => {
    const state = stateOf(entry({ watchedAt: 5 }))
    expect(watch(state, 200)).toBe(state)
  })

  it('uses the entry duration when the request has none', () => {
    expect(watch(stateOf(entry({ duration: 100 })), 90, null).entries[0]?.watchedAt).toBe(777)
  })

  it('sets nothing when both durations are null', () => {
    const state = stateOf(entry({ duration: null }))
    expect(watch(state, 500, null)).toBe(state)
  })

  it('prefers the request duration over the entry one', () => {
    const state = stateOf(entry({ duration: 100 }))
    expect(watch(state, 90, 1000)).toBe(state)
  })
})

describe('bytesOf', () => {
  it('is the size when ready, else the status bytes, else 0', () => {
    expect(bytesOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.ready } }))).toBe(1000)
    expect(bytesOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 7 } }))).toBe(
      7,
    )
    expect(
      bytesOf(
        entry({
          status: { kind: DOWNLOAD_STATUS_KINDS.paused, bytes: 8, reason: PAUSE_REASONS.viewer },
        }),
      ),
    ).toBe(8)
    expect(
      bytesOf(
        entry({
          status: { kind: DOWNLOAD_STATUS_KINDS.failed, bytes: 9, reason: FAIL_REASONS.gone },
        }),
      ),
    ).toBe(9)
    expect(bytesOf(entry({ status: { kind: DOWNLOAD_STATUS_KINDS.queued } }))).toBe(0)
  })
})

describe('sortDownloads', () => {
  const row = (n: number, key: string, order: number, createdAt: number): DownloadEntry =>
    entry({
      downloadId: id(n),
      mediaId: n,
      group: { kind: 'season', key, title: 'Severance', order },
      createdAt,
    })

  it('puts the newest first when no row is grouped', () => {
    const rows = [row(1, 'show:1', 0, 10), row(2, 'show:2', 0, 30), row(3, 'show:3', 0, 20)]
    expect(sortDownloads(rows).map((each) => each.mediaId)).toEqual([2, 3, 1])
  })

  it('keeps a group together in order, under its newest row, newest group first', () => {
    const rows = [
      row(1, 'show:4', 2, 50),
      row(2, 'movie:2', 0, 40),
      row(3, 'show:4', 1, 10),
      row(4, 'show:9', 0, 60),
      row(5, 'show:4', 3, 20),
    ]
    expect(sortDownloads(rows).map((each) => each.mediaId)).toEqual([4, 3, 1, 5, 2])
  })

  it('groups only within a server', () => {
    const rows = [
      row(1, 'show:4', 1, 10),
      entry({
        downloadId: id(2),
        mediaId: 2,
        serverId: SERVER_B,
        group: { kind: 'season', key: 'show:4', title: 'Severance', order: 0 },
        createdAt: 30,
      }),
      row(3, 'show:4', 2, 20),
    ]
    expect(sortDownloads(rows).map((each) => each.mediaId)).toEqual([2, 1, 3])
  })

  it('puts an episode downloaded alone with its season downloaded later', () => {
    const alone = entry({
      downloadId: id(1),
      mediaId: 1,
      group: { kind: 'episode', key: 'show:4', title: 'Severance', order: 10_002 },
      createdAt: 10,
    })
    const movie = row(2, 'movie:2', 0, 20)
    const first = row(3, 'show:4', 10_001, 30)
    const third = row(4, 'show:4', 10_003, 30)
    expect(sameGroup({ a: alone, b: first })).toBe(true)
    expect(sortDownloads([alone, movie, first, third]).map((each) => each.mediaId)).toEqual([
      3, 1, 4, 2,
    ])
  })

  it('keeps two shows of one name on one server apart', () => {
    const of = (n: number, key: string, order: number, createdAt: number) =>
      entry({
        downloadId: id(n),
        mediaId: n,
        group: { kind: 'show', key, title: 'The Office', order },
        createdAt,
      })
    const pilot = of(1, 'show:7', 10_001, 10)
    const remake = of(2, 'show:8', 10_001, 20)
    const second = of(3, 'show:7', 10_002, 30)
    expect(sameGroup({ a: pilot, b: remake })).toBe(false)
    expect(sortDownloads([pilot, remake, second]).map((each) => each.mediaId)).toEqual([1, 3, 2])
  })

  it('does not change its input', () => {
    const rows = [row(1, 'show:1', 0, 10), row(2, 'show:2', 0, 30)]
    sortDownloads(rows)
    expect(rows.map((each) => each.mediaId)).toEqual([1, 2])
  })
})

describe('sameGroup', () => {
  const of = (overrides: Partial<DownloadEntry>): DownloadEntry =>
    entry({
      group: { kind: 'season', key: 'show:4', title: 'Severance', order: 10_001 },
      ...overrides,
    })

  it('is true for one key on one server, whatever the kind, title or order', () => {
    expect(
      sameGroup({
        a: of({}),
        b: of({ group: { kind: 'episode', key: 'show:4', title: 'Renamed', order: 20_005 } }),
      }),
    ).toBe(true)
  })

  it('is false for another key or another server', () => {
    expect(
      sameGroup({
        a: of({}),
        b: of({ group: { kind: 'season', key: 'show:5', title: 'Severance', order: 10_001 } }),
      }),
    ).toBe(false)
    expect(sameGroup({ a: of({}), b: of({ serverId: SERVER_B }) })).toBe(false)
  })
})

describe('an unknown download id', () => {
  const state = stateOf(entry())
  const unknown = id(9)

  it.each([
    ['start', () => start({ state, downloadId: unknown })],
    ['advance', () => advance({ state, downloadId: unknown, bytes: 1 })],
    ['pause', () => pause({ state, downloadId: unknown, reason: PAUSE_REASONS.viewer })],
    ['resume', () => resume({ state, downloadId: unknown, isRetryAfterOutage: false })],
    ['fail', () => fail({ state, downloadId: unknown, failure: { reason: FAIL_REASONS.changed } })],
    ['finish', () => finish({ state, downloadId: unknown })],
    ['remove', () => remove({ state, downloadId: unknown })],
    ['setSidecars', () => setSidecars({ state, downloadId: unknown, sidecars: [] })],
    ['setAutoDelete', () => setAutoDelete({ state, downloadId: unknown, autoDelete: true, at: 1 })],
    [
      'noteWatched',
      () => noteWatched({ state, downloadId: unknown, position: 1, duration: 1, at: 1 }),
    ],
    [
      'notePending',
      () =>
        notePending({
          state,
          downloadId: unknown,
          play: true,
          position: 1,
          at: 1,
          accountId: null,
        }),
    ],
    ['forgetServerPosition', () => forgetServerPosition({ state, downloadId: unknown })],
    [
      'clearPending',
      () =>
        clearPending({
          state,
          downloadId: unknown,
          sentPlay: true,
          sentPosition: null,
          sentFurthest: null,
        }),
    ],
  ])('%s returns the same state', (_name, run) => {
    expect(run()).toBe(state)
  })
})
