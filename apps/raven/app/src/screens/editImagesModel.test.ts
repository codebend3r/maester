import { describe, expect, it } from 'bun:test'
import { IMAGE_SOURCES, ITEM_IMAGE_KINDS, type ImageOption } from '@raven/core'

import {
  cardFocusOf,
  choosableKindsOf,
  holdersOf,
  kindRowsOf,
  optionFactsOf,
  startingLibraryOf,
} from '@/screens/editImagesModel'
import { BUSBOYS, BUSBOYS_FILE, GOOD_NEWS_ABOUT_HELL, SEVERANCE_ONE } from '@/test/itemServer'

const TMDB_POSTER: ImageOption = {
  source: IMAGE_SOURCES.tmdb,
  ref: '/kp.jpg',
  width: 2000,
  height: 3000,
  language: 'en',
  current: false,
}

const LOCAL_POSTER: ImageOption = {
  source: IMAGE_SOURCES.local,
  ref: '/films/Busboys/poster.jpg',
  width: null,
  height: null,
  language: null,
  current: true,
}

const PICTURES = (libraryId: number) => ({
  libraryId,
  posterVersion: null,
  backdropVersion: null,
  logoVersion: null,
})

describe('optionFactsOf', () => {
  it("says where TMDB's picture comes from, its size and its language", () => {
    expect(optionFactsOf(TMDB_POSTER)).toBe('TMDB · 2000 by 3000 · English')
  })

  it('says a picture with no language has no text', () => {
    expect(optionFactsOf({ ...TMDB_POSTER, language: null })).toBe('TMDB · 2000 by 3000 · No text')
  })

  it('says only where a picture beside the files is, with no size or language', () => {
    expect(optionFactsOf(LOCAL_POSTER)).toBe('Beside the files')
  })
})

describe('choosableKindsOf', () => {
  it("offers a movie's three kinds, a season's poster and an episode's none", () => {
    expect(choosableKindsOf(BUSBOYS)).toEqual([
      ITEM_IMAGE_KINDS.poster,
      ITEM_IMAGE_KINDS.backdrop,
      ITEM_IMAGE_KINDS.logo,
    ])
    expect(choosableKindsOf(SEVERANCE_ONE)).toEqual([ITEM_IMAGE_KINDS.poster])
    expect(choosableKindsOf(GOOD_NEWS_ABOUT_HELL)).toEqual([])
  })
})

describe('startingLibraryOf', () => {
  const details = { ...BUSBOYS, libraryPictures: [PICTURES(1), PICTURES(3)] }

  it('starts on the library it was opened in while that one holds the title', () => {
    expect(startingLibraryOf({ holders: holdersOf(details), opened: 3 })).toBe(3)
  })

  it('starts on the first holder when it was opened elsewhere or nowhere', () => {
    expect(startingLibraryOf({ holders: holdersOf(details), opened: 9 })).toBe(1)
    expect(startingLibraryOf({ holders: holdersOf(details), opened: null })).toBe(1)
  })

  it('has none when no library the viewer sees holds the title', () => {
    expect(startingLibraryOf({ holders: [], opened: 3 })).toBeNull()
  })
})

describe('cardFocusOf', () => {
  const split = { ...BUSBOYS_FILE, id: 31, card: 'theatrical' }
  const details = { ...BUSBOYS, versions: [BUSBOYS_FILE, split] }

  it("chooses a split card's cover while its library is the one shown", () => {
    expect(cardFocusOf({ details, fileId: 31, libraryId: split.libraryId })).toEqual({
      file: 31,
      title: expect.any(String),
    })
  })

  it("chooses the title's pictures for a file on no split card or in another library", () => {
    expect(cardFocusOf({ details, fileId: BUSBOYS_FILE.id, libraryId: split.libraryId })).toBeNull()
    expect(cardFocusOf({ details, fileId: 31, libraryId: split.libraryId + 1 })).toBeNull()
    expect(cardFocusOf({ details, fileId: null, libraryId: split.libraryId })).toBeNull()
  })
})

describe('kindRowsOf', () => {
  it('lists each kind with the one in use picked out and a press choosing its option', () => {
    const chosen: unknown[] = []
    const [posters] = kindRowsOf({
      kinds: [ITEM_IMAGE_KINDS.poster],
      options: { poster: [TMDB_POSTER, LOCAL_POSTER], backdrop: [], logo: [] },
      pictureOf: ({ option }) => ({ uri: option.ref, headers: {} }),
      onChoose: (pick) => chosen.push(pick),
    })
    expect(posters?.heading).toBe('Posters')
    expect(posters?.options.map((card) => card.isCurrent)).toEqual([false, true])
    expect(posters?.inUse?.facts).toBe('Beside the files')
    expect(posters?.options[0]?.label).toBe('Poster: TMDB · 2000 by 3000 · English')
    posters?.options[0]?.onPress()
    expect(chosen).toEqual([{ kind: ITEM_IMAGE_KINDS.poster, option: TMDB_POSTER }])
  })
})
