import { NOTIFICATION_TONES } from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { COVER_REMATCHES, type CoverRematchOutcome } from '@/music/albumCoverOptions'
import { CoverRematch } from '@/music/coverRematch'
import { MUSICBRAINZ_ERROR_KINDS, MusicBrainzError } from '@/music/musicBrainzClient'
import { COVER_PICKS, COVER_SOURCES, MusicCoverStore } from '@/music/musicCoverStore'
import { testDatabase } from '@/test/database'
import { musicLibrary } from '@/test/musicLibrary'
import { TEST_ACCOUNTS, pictureVersionsOf } from '@/test/repositories'

// Enough albums for one note of how far the pass is, and a few past it.
const ALBUMS = 28

type Told = { message: string; tone: string }

type RematchOf = (id: number) => Promise<CoverRematchOutcome>

describe('CoverRematch', () => {
  const database = testDatabase('raven-cover-rematch-')
  const state: { library: number; albums: number[] } = { library: 0, albums: [] }
  const store = () => new MusicCoverStore(database.get(), pictureVersionsOf(database.get()))

  type RunProps = { rematch: RematchOf; signal?: AbortSignal }

  // One run of the job over the library, with what it told the account and how often it said the library changed.
  const run = async ({ rematch, signal = new AbortController().signal }: RunProps) => {
    const told: Told[] = []
    const changes: number[] = []
    const job = new CoverRematch(
      store(),
      { rematch },
      {
        notify: ({ message, tone }) => {
          told.push({ message, tone })
          return { id: told.length, message, tone, at: new Date().toISOString() }
        },
      },
      { libraryChanged: (libraryId) => changes.push(libraryId) },
      { signal },
    )
    await job.run({ libraryId: state.library, account: TEST_ACCOUNTS.a })
    return { told, changes, job }
  }

  beforeAll(async () => {
    await database.open()
    const { addLibrary, addTrack } = musicLibrary(database.get())
    state.library = addLibrary({ name: 'Music' })
    Array.from({ length: ALBUMS }, (_, at) =>
      addTrack({ libraryId: state.library, title: 'One', artist: 'Band', album: `Album ${at}` }),
    )
    state.albums = store()
      .albumsOf(state.library)
      .map(({ id }) => id)
    // An owner chose the first album's cover.
    store().pickCover({
      id: state.albums[0] ?? 0,
      cover: { source: COVER_SOURCES.file, ref: '/music/cover.jpg' },
      pick: COVER_PICKS.chosen,
    })
  })

  afterAll(database.close)

  it('looks at every album no owner chose, one at a time, and tells the counts and how far it is', async () => {
    const seen: number[] = []
    const outcomes = [COVER_REMATCHES.changed, COVER_REMATCHES.kept, COVER_REMATCHES.noneClean]
    const { told, changes, job } = await run({
      rematch: async (id) => {
        seen.push(id)
        // An album whose cover was chosen while the pass ran answers so, and one that fails keeps its cover.
        if (seen.length === 4) return COVER_REMATCHES.chosen
        if (seen.length === 5) throw new Error('The archive answered 500')
        return outcomes[seen.length % outcomes.length] ?? COVER_REMATCHES.kept
      },
    })
    expect(job.pending(state.library)).toBe(ALBUMS - 1)
    expect(seen).toEqual(state.albums.slice(1))
    expect(told).toEqual([
      {
        message: 'Rematching covers: 25 of 27 albums looked at, 8 changed so far.',
        tone: NOTIFICATION_TONES.info,
      },
      {
        message:
          'Covers are rematched: 9 changed, 10 kept, 8 with no clean cover found. Left with a cover chosen by hand: 1 album.',
        tone: NOTIFICATION_TONES.info,
      },
    ])
    // Once with the note of how far it is, and once at the end.
    expect(changes).toEqual([state.library, state.library])
  })

  it('stops at its next album when scans are stopped, saying how many it did not reach', async () => {
    const stop = new AbortController()
    const seen: number[] = []
    const { told } = await run({
      signal: stop.signal,
      rematch: async (id) => {
        seen.push(id)
        if (seen.length === 3) stop.abort()
        return COVER_REMATCHES.kept
      },
    })
    expect(seen).toHaveLength(3)
    expect(told).toEqual([
      {
        message:
          'Covers are rematched: 0 changed, 2 kept, 0 with no clean cover found. Left with a cover chosen by hand: 1 album. Not reached, and left as they are: 25 albums.',
        tone: NOTIFICATION_TONES.info,
      },
    ])
  })

  it('ends the pass when MusicBrainz goes away, with what it did by then', async () => {
    const seen: number[] = []
    const { told } = await run({
      rematch: async (id) => {
        seen.push(id)
        if (seen.length === 2) {
          throw new MusicBrainzError({
            kind: MUSICBRAINZ_ERROR_KINDS.unavailable,
            message: 'MusicBrainz answered 503.',
          })
        }
        return COVER_REMATCHES.changed
      },
    })
    expect(seen).toHaveLength(2)
    expect(told.map(({ message }) => message)).toEqual([
      'Covers are rematched: 1 changed, 0 kept, 0 with no clean cover found. Left with a cover chosen by hand: 1 album. Not reached, and left as they are: 26 albums.',
    ])
  })

  it('tells the account when the pass itself fails', async () => {
    const told: Told[] = []
    const job = new CoverRematch(
      {
        albumsOf: () => {
          throw new Error('The database is locked')
        },
      },
      { rematch: async () => COVER_REMATCHES.kept },
      {
        notify: ({ message, tone }) => {
          told.push({ message, tone })
          return { id: 1, message, tone, at: '' }
        },
      },
      { libraryChanged: () => undefined },
      { signal: new AbortController().signal },
    )
    await job.run({ libraryId: state.library, account: TEST_ACCOUNTS.a })
    expect(told).toEqual([
      {
        message: 'Rematching covers stopped: The database is locked',
        tone: NOTIFICATION_TONES.failure,
      },
    ])
  })
})
