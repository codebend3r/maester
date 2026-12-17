import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  ITEM_QUERY_PARAMS,
  ITEM_TYPES,
  type ItemImageOptions,
  type MatchItemType,
  type MediaItem,
  ROUTES,
  pathFor,
  pathWithQuery,
} from '@raven/core'
import { ImageEditor } from '@/components/ImageEditor/ImageEditor'
import { IMAGE_EDITOR_COPY } from '@/components/ImageEditor/copy'
import { api } from '@/lib/api'
import { COMMON_COPY } from '@/lib/copy'
import { itemDetails, library, matchedMovie } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

const OPTIONS: ItemImageOptions = {
  poster: [
    {
      source: 'local',
      ref: '/media/poster.jpg',
      width: null,
      height: null,
      language: null,
      current: true,
    },
    { source: 'tmdb', ref: '/p2.jpg', width: 2000, height: 3000, language: 'en', current: false },
  ],
  backdrop: [
    { source: 'tmdb', ref: '/b1.jpg', width: 3840, height: 2160, language: null, current: true },
  ],
  logo: [
    { source: 'tmdb', ref: '/l1.png', width: 1000, height: 400, language: 'en', current: true },
    { source: 'tmdb', ref: '/l2.png', width: 1200, height: 300, language: 'en', current: false },
  ],
}

describe('ImageEditor', () => {
  const spies = {
    options: spyOn(api, 'getItemImages'),
    choose: spyOn(api, 'chooseItemImage'),
  }
  type OpenProps = {
    overrides?: Parameters<typeof itemDetails>[0]
    itemKind?: MatchItemType
    card?: MediaItem
  }

  const open = ({ overrides = {}, itemKind = ITEM_TYPES.movie, card }: OpenProps = {}) => {
    spies.options.mockImplementation(async () => OPTIONS)
    spies.choose.mockImplementation(async () => itemDetails({ posterVersion: 'new' }))
    renderWithProviders({
      ui: (
        <ImageEditor
          details={itemDetails(overrides)}
          libraries={[library({ id: 2, name: 'Films' }), library({ id: 3, name: '4K Films' })]}
          libraryId={2}
          itemKind={itemKind}
          card={card}
        />
      ),
    })
  }

  afterEach(() => {
    cleanup()
    spies.options.mockReset()
    spies.choose.mockReset()
  })

  it('offers every poster and backdrop, marking the current ones', async () => {
    open()
    const local = await screen.findByRole('button', { name: 'Poster: Beside the files' })
    expect(local).toHaveAttribute('aria-pressed', 'true')
    expect(local).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Poster: TMDB, 2000 by 3000, English' }),
    ).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: /^Backdrop:/ })).toBeNull()
    const tabs = screen.getByRole('tablist', { name: 'Pictures' })
    expect(within(tabs).getByRole('tab', { name: 'Poster 2' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await userEvent.click(within(tabs).getByRole('tab', { name: 'Backdrop 1' }))
    expect(
      screen.getByRole('button', { name: 'Backdrop: TMDB, 3840 by 2160, No text' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: /^Poster:/ })).toBeNull()
  })

  it('chooses a picture of TMDB’s, and goes back to the one beside the files', async () => {
    open()
    // Once a choice is saved, the options are asked for again and say so.
    const chosen = { current: false }
    spies.options.mockImplementation(async () =>
      chosen.current
        ? {
            ...OPTIONS,
            poster: OPTIONS.poster.map((option) => ({
              ...option,
              current: option.source === IMAGE_SOURCES.tmdb,
            })),
          }
        : OPTIONS,
    )
    spies.choose.mockImplementation(async () => {
      chosen.current = true
      return itemDetails({ posterVersion: 'new' })
    })
    await userEvent.click(
      await screen.findByRole('button', { name: 'Poster: TMDB, 2000 by 3000, English' }),
    )
    await waitFor(() => expect(spies.choose).toHaveBeenCalledTimes(1))
    expect(spies.choose.mock.calls[0]?.[0]).toEqual({
      id: 40,
      kind: 'poster',
      libraryId: 2,
      choice: { source: 'tmdb', ref: '/p2.jpg' },
    })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Poster: Beside the files' })).toBeEnabled(),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Poster: Beside the files' }))
    await waitFor(() => expect(spies.choose).toHaveBeenCalledTimes(2))
    expect(spies.choose.mock.calls[1]?.[0]).toEqual({
      id: 40,
      kind: 'poster',
      libraryId: 2,
      choice: { source: 'local' },
    })
  })

  it("offers a movie's logos on a tab of their own, and chooses one", async () => {
    open()
    const tabs = await screen.findByRole('tablist', { name: 'Pictures' })
    await userEvent.click(within(tabs).getByRole('tab', { name: 'Logo 2' }))
    expect(
      screen.getByRole('button', { name: 'Logo: TMDB, 1000 by 400, English' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Logo: TMDB, 1200 by 300, English' }))
    await waitFor(() => expect(spies.choose).toHaveBeenCalledTimes(1))
    expect(spies.choose.mock.calls[0]?.[0]).toEqual({
      id: 40,
      kind: 'logo',
      libraryId: 2,
      choice: { source: 'tmdb', ref: '/l2.png' },
    })
  })

  it('steps between the tabs with the arrow keys, both ways', async () => {
    open()
    const tabs = await screen.findByRole('tablist', { name: 'Pictures' })
    within(tabs).getByRole('tab', { name: 'Poster 2' }).focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(within(tabs).getByRole('tab', { name: 'Logo 2' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await userEvent.keyboard('{ArrowRight}')
    expect(within(tabs).getByRole('tab', { name: 'Poster 2' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('has a logo tab for a show, as for a movie', async () => {
    open({ itemKind: ITEM_TYPES.show })
    const tabs = await screen.findByRole('tablist', { name: 'Pictures' })
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Poster2', 'Backdrop1', 'Logo2'])
  })

  it("asks which library's pictures to choose for a title several hold, and keeps to that one", async () => {
    open({
      overrides: {
        versions: [
          matchedMovie({ id: 1, libraryId: 2, fileName: 'Avatar (2009) Bluray-1080p.mkv' }),
          matchedMovie({ id: 2, libraryId: 3, fileName: 'Avatar (2009) Remux-2160p.mkv' }),
        ],
        libraryPictures: [
          { libraryId: 2, posterVersion: 'hd', backdropVersion: null, logoVersion: null },
          { libraryId: 3, posterVersion: 'uhd', backdropVersion: null, logoVersion: null },
        ],
      },
    })
    const menu = await screen.findByRole('combobox', { name: 'Pictures for' })
    expect(menu).toHaveValue('2')
    expect(spies.options.mock.calls[0]?.[0] ?? null).toEqual({ id: 40, libraryId: 2 })
    expect(screen.getByText('Avatar (2009) Bluray-1080p.mkv')).toBeInTheDocument()
    expect(screen.queryByText('Avatar (2009) Remux-2160p.mkv')).toBeNull()

    await userEvent.selectOptions(menu, '3')
    await waitFor(() =>
      expect(spies.options.mock.calls.map(([asked]) => asked)).toContainEqual({
        id: 40,
        libraryId: 3,
      }),
    )
    expect(await screen.findByText('Avatar (2009) Remux-2160p.mkv')).toBeInTheDocument()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Poster: TMDB, 2000 by 3000, English' }),
    )
    await waitFor(() => expect(spies.choose).toHaveBeenCalledTimes(1))
    expect(spies.choose.mock.calls[0]?.[0] ?? null).toMatchObject({ id: 40, libraryId: 3 })
  })

  it('lists the linked files that share the pictures', async () => {
    open({
      overrides: {
        versions: [
          matchedMovie({ id: 1, fileName: 'Avatar (2009) Remux-2160p.mkv', edition: null }),
          matchedMovie({
            id: 2,
            fileName: 'Avatar (2009) {edition-Extended} Remux-2160p.mkv',
            edition: 'Extended',
          }),
        ],
      },
    })
    expect(await screen.findByRole('heading', { name: 'Linked files' })).toBeInTheDocument()
    expect(screen.getByText('Avatar (2009) {edition-Extended} Remux-2160p.mkv')).toBeInTheDocument()
    expect(screen.getByText('Extended')).toBeInTheDocument()
    expect(screen.getByText('Standard')).toBeInTheDocument()
  })

  describe('opened from a split movie’s card', () => {
    const theatrical = matchedMovie({ id: 1, fileName: 'Doctor Sleep (2019).mkv' })
    const directors = matchedMovie({
      id: 2,
      fileName: 'Doctor Sleep Directors Cut (2019).mkv',
      card: 'cut:Director’s Cut',
      variant: 'Director’s Cut',
    })

    const cutHint = IMAGE_EDITOR_COPY.cardCover('Busboys (Director’s Cut)')
    const besideFiles = IMAGE_EDITOR_COPY.optionLabel({
      kind: IMAGE_EDITOR_COPY.kinds.poster,
      description: IMAGE_EDITOR_COPY.besideFiles,
    })

    it('chooses that card’s cover, saying which cut it is and listing its files alone', async () => {
      open({ overrides: { versions: [theatrical, directors] }, card: directors })
      expect(await screen.findByText(cutHint)).toBeInTheDocument()
      expect(spies.options).toHaveBeenCalledWith({ id: 40, libraryId: 2, file: 2 })
      expect(screen.getByRole('heading', { name: IMAGE_EDITOR_COPY.thisFile })).toBeInTheDocument()
      expect(screen.getByText('Doctor Sleep Directors Cut (2019).mkv')).toBeInTheDocument()
      expect(screen.queryByText('Doctor Sleep (2019).mkv')).toBeNull()
      // The poster beside the card's own files is asked for by a file on the card.
      const local = await screen.findByRole('button', { name: besideFiles })
      expect(local.querySelector('img')?.getAttribute('src')).toContain(
        pathWithQuery({
          path: pathFor({
            path: ROUTES.localItemImage.path,
            params: { id: 40, kind: ITEM_IMAGE_KINDS.poster },
          }),
          query: { [ITEM_QUERY_PARAMS.file]: String(directors.id) },
        }),
      )

      await userEvent.click(
        screen.getByRole('button', {
          name: IMAGE_EDITOR_COPY.optionLabel({
            kind: IMAGE_EDITOR_COPY.kinds.poster,
            description: [
              COMMON_COPY.tmdb,
              IMAGE_EDITOR_COPY.size({ width: 2000, height: 3000 }),
              'English',
            ].join(COMMON_COPY.listSeparator),
          }),
        }),
      )
      await waitFor(() => expect(spies.choose).toHaveBeenCalledTimes(1))
      expect(spies.choose.mock.calls[0]?.[0]).toEqual({
        id: 40,
        kind: ITEM_IMAGE_KINDS.poster,
        libraryId: 2,
        file: 2,
        choice: { source: IMAGE_SOURCES.tmdb, ref: '/p2.jpg' },
      })
    })

    it('edits the title’s pictures for a file on the movie’s own card, or once another library is picked', async () => {
      open({ overrides: { versions: [theatrical, directors] }, card: theatrical })
      await screen.findByRole('button', { name: besideFiles })
      expect(spies.options).toHaveBeenCalledWith({ id: 40, libraryId: 2 })
      expect(screen.queryByText(/^Choosing the cover of/)).toBeNull()
      cleanup()
      spies.options.mockClear()

      open({
        overrides: {
          versions: [directors, matchedMovie({ id: 3, libraryId: 3 })],
          libraryPictures: [
            { libraryId: 2, posterVersion: 'p', backdropVersion: null, logoVersion: null },
            { libraryId: 3, posterVersion: 'p', backdropVersion: null, logoVersion: null },
          ],
        },
        card: directors,
      })
      expect(await screen.findByText(cutHint)).toBeInTheDocument()
      await userEvent.selectOptions(screen.getByLabelText(IMAGE_EDITOR_COPY.picturesFor), '3')
      await waitFor(() => expect(spies.options).toHaveBeenLastCalledWith({ id: 40, libraryId: 3 }))
      expect(screen.queryByText(cutHint)).toBeNull()
    })
  })

  it('grows a pointed-at picture from the side that keeps it inside the grid', async () => {
    type Box = { left: number; right: number; top: number; bottom: number }

    const at = ({ left, right, top, bottom }: Box): DOMRect =>
      DOMRect.fromRect({ x: left, y: top, width: right - left, height: bottom - top })
    const rects = spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        if (this.tagName === 'UL') return at({ left: 0, right: 300, top: 0, bottom: 200 })
        // The second of three in the top row: neighbours on both sides, none above.
        return at({ left: 100, right: 200, top: 0, bottom: 100 })
      },
    )
    open()
    const option = await screen.findByRole('button', { name: /^Poster: TMDB/ })
    const item = option.closest('li')
    expect(item).toHaveAttribute('data-zoom-x', 'center')
    await userEvent.hover(option)
    expect(item).toHaveAttribute('data-zoom-x', 'center')
    expect(item).toHaveAttribute('data-zoom-y', 'start')
    rects.mockRestore()
  })
})
