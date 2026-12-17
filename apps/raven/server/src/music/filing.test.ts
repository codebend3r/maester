import { ALBUM_TYPES } from '@raven/core'
import { describe, expect, it } from 'vitest'
import type { AudioTags } from '@/music/audioReader'
import {
  FALLBACK_ARTISTS,
  albumTypeOf,
  discOfPath,
  filingOf,
  nameKeyOf,
  takesCover,
} from '@/music/filing'
import { COVER_PICKS, COVER_SOURCES } from '@/music/musicCoverStore'

const NO_TAGS: AudioTags = {
  title: null,
  artists: [],
  album: null,
  albumArtists: [],
  trackNumber: null,
  disc: null,
  year: null,
  originalYear: null,
  releaseDate: null,
  genres: [],
  isCompilation: false,
  label: null,
  isrc: null,
  recordingMbid: null,
  releaseMbid: null,
  releaseGroupMbid: null,
  artistMbids: [],
  albumArtistMbids: [],
  releaseTypes: [],
  replayGain: { trackGain: null, trackPeak: null, albumGain: null, albumPeak: null },
  hasCover: false,
}

describe('takesCover', () => {
  const embedded = { source: COVER_SOURCES.embedded, ref: '7' }
  const folder = { source: COVER_SOURCES.file, ref: '/music/Blur/cover.jpg' }

  it('takes a cover for an album with none, the same picture again, and a folder picture over an embedded one', () => {
    const auto = { pick: COVER_PICKS.auto }
    expect(takesCover({ current: { source: null, ref: null, ...auto }, found: embedded })).toBe(
      true,
    )
    expect(takesCover({ current: { ...embedded, ...auto }, found: embedded })).toBe(true)
    expect(takesCover({ current: { ...embedded, ...auto }, found: folder })).toBe(true)
    expect(takesCover({ current: { ...folder, ...auto }, found: embedded })).toBe(false)
  })

  it('holds a cover a rematch or an owner picked: only its own stamp is read again', () => {
    const picks = [COVER_PICKS.best, COVER_PICKS.chosen, 'a pick a newer release wrote']
    expect(
      picks.map((pick) => takesCover({ current: { ...embedded, pick }, found: folder })),
    ).toEqual([false, false, false])
    expect(
      picks.map((pick) => takesCover({ current: { ...embedded, pick }, found: embedded })),
    ).toEqual([true, true, true])
    const archive = { source: COVER_SOURCES.coverArtArchive, ref: 'release/7.jpg' }
    expect(takesCover({ current: { ...archive, pick: COVER_PICKS.best }, found: folder })).toBe(
      false,
    )
    expect(takesCover({ current: { ...archive, pick: COVER_PICKS.best }, found: null })).toBe(false)
    // A held cover whose file went has no source left, so the next file's cover is taken.
    expect(
      takesCover({ current: { source: null, ref: null, pick: COVER_PICKS.auto }, found: folder }),
    ).toBe(true)
  })
})

describe('nameKeyOf', () => {
  it('finds a name again whatever its case, accents and spacing', () => {
    expect(nameKeyOf('Björk')).toBe('bjork')
    expect(nameKeyOf('  THE  Beatles ')).toBe('the beatles')
    expect(nameKeyOf('Sigur Rós')).toBe(nameKeyOf('sigur ros'))
  })
})

describe('albumTypeOf', () => {
  it('reads the strongest release type, and a compilation flag with no types', () => {
    expect(albumTypeOf({ releaseTypes: ['album', 'soundtrack'], isCompilation: false })).toBe(
      ALBUM_TYPES.soundtrack,
    )
    expect(albumTypeOf({ releaseTypes: ['album', 'live'], isCompilation: false })).toBe(
      ALBUM_TYPES.live,
    )
    expect(albumTypeOf({ releaseTypes: ['ep'], isCompilation: false })).toBe(ALBUM_TYPES.ep)
    expect(albumTypeOf({ releaseTypes: [], isCompilation: true })).toBe(ALBUM_TYPES.compilation)
    expect(albumTypeOf({ releaseTypes: [], isCompilation: false })).toBe(ALBUM_TYPES.album)
  })
})

describe('filingOf', () => {
  const path = '/music/Radiohead/Radiohead - OK Computer (1997)/02 - Paranoid Android.flac'

  it('files a tagged file by its folder, under its album artist', () => {
    const filing = filingOf({
      tags: {
        ...NO_TAGS,
        title: 'Paranoid Android',
        artists: ['Radiohead'],
        album: 'OK Computer',
        albumArtists: ['Radiohead'],
        releaseMbid: 'rel-1',
        artistMbids: ['art-1'],
      },
      path,
    })
    expect(filing).toEqual({
      albumKey: 'folder:/music/Radiohead/Radiohead - OK Computer (1997)',
      albumTitle: 'OK Computer',
      albumArtists: [{ name: 'Radiohead', mbid: null }],
      isAlbumCredited: true,
      trackArtists: [{ name: 'Radiohead', mbid: 'art-1' }],
      trackTitle: 'Paranoid Android',
    })
  })

  it('files a file with no ids by its album artist and album, and the track under the album artists when it names none of its own', () => {
    const filing = filingOf({
      tags: { ...NO_TAGS, album: 'OK Computer', albumArtists: ['Radiohead'] },
      path,
    })
    expect(filing.albumKey).toBe('folder:/music/Radiohead/Radiohead - OK Computer (1997)')
    expect(filing.trackArtists).toEqual([{ name: 'Radiohead', mbid: null }])
    expect(filing.trackTitle).toBe('02 - Paranoid Android')
  })

  it('files a file with no album tag by its folder: the folder is the album, the one above the artist', () => {
    const filing = filingOf({ tags: NO_TAGS, path })
    expect(filing).toEqual({
      albumKey: 'folder:/music/Radiohead/Radiohead - OK Computer (1997)',
      albumTitle: 'Radiohead - OK Computer (1997)',
      albumArtists: [{ name: 'Radiohead', mbid: null }],
      isAlbumCredited: false,
      trackArtists: [{ name: 'Radiohead', mbid: null }],
      trackTitle: '02 - Paranoid Android',
    })
  })

  it('files a compilation with no album artist under Various Artists, keeping each track its own', () => {
    const filing = filingOf({
      tags: { ...NO_TAGS, album: 'Now 40', artists: ['Blur'], isCompilation: true },
      path: '/music/Now 40/01 - Song 2.mp3',
    })
    expect(filing.albumArtists).toEqual([{ name: FALLBACK_ARTISTS.various, mbid: null }])
    expect(filing.trackArtists).toEqual([{ name: 'Blur', mbid: null }])
    expect(filing.albumKey).toBe('folder:/music/Now 40')
  })

  it('keeps three discs together despite conflicting titles, credits and release ids', () => {
    const files = [1, 2, 3].map((disc) =>
      filingOf({
        path: `/music/Band/Album/CD${disc}/01.flac`,
        tags: {
          ...NO_TAGS,
          album: `Album (CD${disc})`,
          releaseMbid: `release-${disc}`,
          albumArtists: [`Credit ${disc}`],
        },
      }),
    )
    expect(new Set(files.map(({ albumKey }) => albumKey))).toEqual(
      new Set(['folder:/music/Band/Album']),
    )
    expect(files.map(({ albumTitle }) => albumTitle)).toEqual(['Album', 'Album', 'Album'])
    const deluxe = filingOf({
      path: '/music/Band/Album Deluxe/01.flac',
      tags: { ...NO_TAGS, album: 'Album', releaseMbid: 'release-1' },
    })
    expect(deluxe.albumKey).not.toBe(files[0]?.albumKey)
  })

  it('reads a store\'s "Digital Media 01" folders as discs of the album above them', () => {
    const discs = ['Digital Media 01', 'Digital Media 02'].map((folder) =>
      filingOf({ path: `/music/Queen/Live at Wembley/${folder}/01.flac`, tags: NO_TAGS }),
    )
    expect(new Set(discs.map(({ albumKey }) => albumKey))).toEqual(
      new Set(['folder:/music/Queen/Live at Wembley']),
    )
    expect(discOfPath('/music/Queen/Live at Wembley/Digital Media 02/01.flac')).toBe(2)
  })

  it('pairs ids with names only when the tags list as many of each', () => {
    const filing = filingOf({
      tags: { ...NO_TAGS, artists: ['A', 'B'], artistMbids: ['a-1'] },
      path: '/music/x.mp3',
    })
    expect(filing.trackArtists).toEqual([
      { name: 'A', mbid: null },
      { name: 'B', mbid: null },
    ])
  })

  it('keeps an artist id lowercase, as MusicBrainz and ListenBrainz send it', () => {
    const filing = filingOf({
      tags: {
        ...NO_TAGS,
        artists: ['Muse'],
        artistMbids: ['9C9F1380-2516-4FC9-A3E6-F9F61941D090'],
      },
      path: '/music/x.mp3',
    })
    expect(filing.trackArtists).toEqual([
      { name: 'Muse', mbid: '9c9f1380-2516-4fc9-a3e6-f9f61941d090' },
    ])
  })
})
