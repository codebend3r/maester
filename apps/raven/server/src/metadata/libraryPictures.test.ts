import { ITEM_IMAGE_KINDS } from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaIndex } from '@/media/mediaIndex'
import { STORED_IMAGE_SOURCES } from '@/metadata/itemImagesRepository'
import { BLANK_ITEM } from '@/metadata/tmdbShapes'
import { testDatabase } from '@/test/database'
import { TEST_ACCOUNTS, repositories } from '@/test/repositories'

type LibraryPicturesState = { uhd: number; hd: number; itemId: number; own: string | null }

// One movie, a file of it in each of two libraries, as a 4K and a 1080p library hold the same title.
describe("a title's pictures in each library holding it", () => {
  const database = testDatabase('raven-library-pictures-')
  const state: LibraryPicturesState = { uhd: 0, hd: 0, itemId: 0, own: null }
  const stores = () => repositories(database.get())
  const posterIn = (libraryId: number): string | null =>
    stores()
      .media.list({ libraryId, account: TEST_ACCOUNTS.a })
      .find((media) => media.item?.id === state.itemId)?.item?.posterVersion ?? null
  // The title's own poster, the one both libraries show before either chooses.
  const ownPoster = (): string | null => state.own

  beforeAll(async () => {
    await database.open()
    const libraries = new LibrariesRepository(database.get())
    state.uhd = libraries.create({ name: '4K Movies', paths: ['/uhd'] }).id
    state.hd = libraries.create({ name: 'Movies', paths: ['/hd'] }).id
    const { metadata } = stores()
    state.itemId = metadata.save({
      item: {
        ...BLANK_ITEM,
        type: 'movie',
        tmdbId: '1',
        number: null,
        title: 'Disclosure Day',
        images: { ...BLANK_ITEM.images, poster: '/own.jpg', backdrop: '/own-backdrop.jpg' },
      },
    })
    const index = new MediaIndex(database.get())
    const files = [
      { libraryId: state.uhd, root: '/uhd' },
      { libraryId: state.hd, root: '/hd' },
    ].map(({ libraryId, root }) =>
      index.insert({
        libraryId,
        kind: 'movies',
        file: { path: `${root}/Disclosure Day.mkv`, root, size: 1, mtimeMs: 1 },
      }),
    )
    metadata.link({ mediaIds: files, itemIds: [state.itemId] })
    state.own = posterIn(state.uhd)
  })

  afterAll(database.close)

  it('starts with the same poster in both', () => {
    expect(posterIn(state.uhd)).toEqual(expect.any(String))
    expect(posterIn(state.uhd)).toBe(posterIn(state.hd))
  })

  it('changes the poster of the library it was chosen in alone', () => {
    const before = posterIn(state.hd)
    stores().images.chooseImage({
      itemId: state.itemId,
      kind: ITEM_IMAGE_KINDS.poster,
      libraryId: state.uhd,
      ref: '/uhd.jpg',
    })
    expect(posterIn(state.uhd)).not.toBe(before)
    expect(posterIn(state.hd)).toBe(before)
    expect(
      stores().images.image({
        itemId: state.itemId,
        kind: ITEM_IMAGE_KINDS.poster,
        libraryId: state.uhd,
      }),
    ).toEqual({ source: STORED_IMAGE_SOURCES.chosen, ref: '/uhd.jpg' })
    expect(
      stores().images.image({
        itemId: state.itemId,
        kind: ITEM_IMAGE_KINDS.poster,
        libraryId: null,
      }),
    ).toEqual({
      source: STORED_IMAGE_SOURCES.tmdb,
      ref: '/own.jpg',
    })
  })

  it("lets the other library choose its own, and each address finds its library's picture", () => {
    stores().images.chooseImage({
      itemId: state.itemId,
      kind: ITEM_IMAGE_KINDS.poster,
      libraryId: state.hd,
      ref: '/hd.jpg',
    })
    expect(posterIn(state.hd)).not.toBe(posterIn(state.uhd))
    const candidates = stores().images.candidates({
      itemId: state.itemId,
      kind: ITEM_IMAGE_KINDS.poster,
    })
    // The title's own, and each library's choice: an address finds the picture it names.
    expect(candidates.map((candidate) => candidate.version).toSorted()).toEqual(
      [posterIn(state.uhd), posterIn(state.hd), ownPoster()].toSorted(),
    )
    expect(
      candidates.find((candidate) => candidate.version === posterIn(state.hd))?.image ?? null,
    ).toEqual({ source: 'chosen', ref: '/hd.jpg' })
  })

  it("gives the item's page each library's pictures, the backdrop untouched by a poster's choice", () => {
    const pictures = stores().metadata.libraryPictures({
      id: state.itemId,
      libraryIds: [state.uhd, state.hd],
    })
    expect(pictures.map((entry) => entry.posterVersion)).toEqual([
      posterIn(state.uhd),
      posterIn(state.hd),
    ])
    expect(new Set(pictures.map((entry) => entry.backdropVersion)).size).toBe(1)
  })

  it('goes back to the title’s own poster in one library alone', () => {
    const chosenHd = posterIn(state.hd)
    stores().images.chooseImage({
      itemId: state.itemId,
      kind: ITEM_IMAGE_KINDS.poster,
      libraryId: state.uhd,
      ref: null,
    })
    expect(
      stores().images.image({
        itemId: state.itemId,
        kind: ITEM_IMAGE_KINDS.poster,
        libraryId: state.uhd,
      }),
    ).toEqual({ source: STORED_IMAGE_SOURCES.tmdb, ref: '/own.jpg' })
    expect(posterIn(state.hd)).toBe(chosenHd)
  })

  it('shows a library’s choice where no library is named, as on Binge', () => {
    const named = () =>
      stores()
        .metadata.summaries({ ids: [state.itemId], libraryId: null })
        .get(state.itemId)?.posterVersion ?? null
    expect(named()).toBe(posterIn(state.hd))
    expect(named()).not.toBe(posterIn(state.uhd))
  })

  it('gives a split card a cover of its own in its library alone, and takes it back', () => {
    const { db } = database.get()
    const card = { libraryId: state.uhd, itemId: state.itemId, card: 'cut:Extended' }
    db.prepare('UPDATE media SET split = ? WHERE library_id = ?').run(card.card, state.uhd)
    const titles = { uhd: posterIn(state.uhd), hd: posterIn(state.hd) }

    stores().images.cards.choose({ ...card, ref: '/extended.jpg' })

    expect(posterIn(state.uhd)).not.toBe(titles.uhd)
    expect(posterIn(state.hd)).toBe(titles.hd)
    expect(stores().images.cards.image(card)).toEqual({
      source: STORED_IMAGE_SOURCES.chosen,
      ref: '/extended.jpg',
    })
    // The title's own picture in that library is untouched: only the card shows the cover.
    expect(
      stores()
        .images.versions({
          ids: [state.itemId],
          kind: ITEM_IMAGE_KINDS.poster,
          libraryId: state.uhd,
        })
        .get(state.itemId) ?? null,
    ).toBe(titles.uhd)
    expect(
      stores()
        .images.candidates({ itemId: state.itemId, kind: ITEM_IMAGE_KINDS.poster })
        .find((candidate) => candidate.version === posterIn(state.uhd))?.image ?? null,
    ).toEqual({ source: STORED_IMAGE_SOURCES.chosen, ref: '/extended.jpg' })
    // A backdrop has no card of its own.
    expect(
      stores()
        .images.candidates({ itemId: state.itemId, kind: ITEM_IMAGE_KINDS.backdrop })
        .map((candidate) => candidate.image.ref),
    ).toEqual(['/own-backdrop.jpg'])

    stores().images.cards.choose({ ...card, ref: null })
    expect(posterIn(state.uhd)).toBe(titles.uhd)
    db.prepare('UPDATE media SET split = NULL WHERE library_id = ?').run(state.uhd)
  })

  it('shows the poster beside a card’s own files until one is chosen for it, and sweeps a card that is gone', () => {
    const { db } = database.get()
    const card = { libraryId: state.hd, itemId: state.itemId, card: 'cut:Theatrical' }
    db.prepare('UPDATE media SET split = ? WHERE library_id = ?').run(card.card, state.hd)
    const title = posterIn(state.hd)

    stores().images.cards.replaceBeside({
      itemId: state.itemId,
      pictures: [
        { libraryId: state.hd, card: card.card, ref: '/hd/Disclosure Day-poster.jpg' },
        { libraryId: state.hd, card: card.card, ref: '/hd/second-poster.jpg' },
      ],
    })
    const beside = posterIn(state.hd)
    expect(beside).not.toBe(title)
    expect(stores().images.cards.image(card)).toEqual({
      source: STORED_IMAGE_SOURCES.card,
      ref: '/hd/Disclosure Day-poster.jpg',
    })

    stores().images.cards.choose({ ...card, ref: '/theatrical.jpg' })
    expect(posterIn(state.hd)).not.toBe(beside)
    expect(stores().images.cards.imageFrom({ ...card, source: STORED_IMAGE_SOURCES.card })).toBe(
      '/hd/Disclosure Day-poster.jpg',
    )
    // The sweep keeps the chosen cover's file while its card stands, and the title's own choices.
    expect(stores().metadata.clearUp().tmdbPaths.has('/theatrical.jpg')).toBe(true)
    expect(stores().images.cards.all(state.itemId)).toHaveLength(2)

    // A card nothing sits on any more never resolves, and its rows go with the next sweep.
    db.prepare('UPDATE media SET split = NULL WHERE library_id = ?').run(state.hd)
    expect(posterIn(state.hd)).toBe(title)
    expect(stores().metadata.clearUp().tmdbPaths.has('/theatrical.jpg')).toBe(false)
    expect(stores().images.cards.all(state.itemId)).toEqual([])
  })
})
