import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { ALBUM_COVER_KINDS, type AlbumCoverOption, type AlbumCoverOptions } from '@raven/core'
import { AlbumCoverDialog } from '@/components/AlbumCoverDialog/AlbumCoverDialog'
import { ALBUM_COVER_DIALOG_COPY } from '@/components/AlbumCoverDialog/copy'
import { COMMON_COPY } from '@/lib/copy'
import { api } from '@/lib/api'
import { albumDetails } from '@/test/music'
import { renderWithProviders } from '@/test/render'

const COPY = ALBUM_COVER_DIALOG_COPY

const FOLDER = {
  key: 'folder1',
  kind: ALBUM_COVER_KINDS.folder,
  width: 600,
  height: 600,
  isClean: true,
} as const satisfies AlbumCoverOption
const FRONT = {
  key: 'front1',
  kind: ALBUM_COVER_KINDS.release,
  width: 3000,
  height: 3000,
  isClean: true,
} as const satisfies AlbumCoverOption
const STICKER = {
  key: 'sticker1',
  kind: ALBUM_COVER_KINDS.otherRelease,
  width: 4000,
  height: 4000,
  isClean: false,
} as const satisfies AlbumCoverOption
const TAGGED = {
  key: 'tagged1',
  kind: ALBUM_COVER_KINDS.embedded,
  width: null,
  height: null,
  isClean: true,
} as const satisfies AlbumCoverOption

const COVERS: AlbumCoverOptions = {
  options: [FOLDER, FRONT, STICKER, TAGGED],
  current: FOLDER.key,
  best: FRONT.key,
  isChosen: false,
}

type Sized = { kind: AlbumCoverOption['kind']; width: number; height: number }

type LabelProps = { option: Sized; mark: string }

// A cover's label as the dialog says it: where it comes from, its size, then its mark.
const labelOf = ({ option, mark }: LabelProps): string =>
  COPY.optionLabel({
    description: [COPY.kinds[option.kind], COPY.size(option)].join(COMMON_COPY.listSeparator),
    marks: [mark],
  })

describe('AlbumCoverDialog', () => {
  const spies = {
    list: spyOn(api, 'listAlbumCovers'),
    choose: spyOn(api, 'setAlbumCover'),
  }

  afterEach(() => {
    cleanup()
    spies.list.mockReset()
    spies.choose.mockReset()
  })

  const open = (covers: AlbumCoverOptions = COVERS) => {
    spies.list.mockImplementation(async () => covers)
    spies.choose.mockImplementation(async () => albumDetails())
    const onClose = mock()
    renderWithProviders({ ui: <AlbumCoverDialog album={{ id: 7 }} onClose={onClose} /> })
    return { onClose }
  }

  it('lists every cover with where it comes from, its size and its marks', async () => {
    open()
    const dialog = await screen.findByRole('dialog', { name: COPY.title })
    const worn = await within(dialog).findByRole('button', {
      name: labelOf({ option: FOLDER, mark: COPY.current }),
    })
    expect(worn).toHaveAttribute('aria-pressed', 'true')
    expect(worn).toBeDisabled()
    expect(worn.querySelector('img')).toHaveAttribute(
      'src',
      api.albumCoverOptionUrl({ albumId: 7, key: FOLDER.key }),
    )
    expect(
      within(dialog).getByRole('button', {
        name: labelOf({ option: FRONT, mark: COPY.best }),
      }),
    ).toBeEnabled()
    expect(
      within(dialog).getByRole('button', {
        name: labelOf({ option: STICKER, mark: COPY.passedOver }),
      }),
    ).toBeEnabled()
    expect(
      within(dialog).getByRole('button', {
        name: [COPY.kinds[TAGGED.kind], COPY.unknownSize].join(COMMON_COPY.listSeparator),
      }),
    ).toBeEnabled()
    expect(dialog).toHaveTextContent(COPY.automaticHint)
  })

  it('sets the cover picked and closes', async () => {
    const { onClose } = open()
    fireEvent.click(
      await screen.findByRole('button', {
        name: labelOf({ option: STICKER, mark: COPY.passedOver }),
      }),
    )
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(spies.choose).toHaveBeenCalledWith({ albumId: 7, key: STICKER.key })
  })

  it('goes back to the best automatic cover, saying a hand choice stays until then', async () => {
    const { onClose } = open({ ...COVERS, current: STICKER.key, isChosen: true })
    const dialog = await screen.findByRole('dialog', { name: COPY.title })
    fireEvent.click(await within(dialog).findByRole('button', { name: COPY.backToBest }))
    expect(dialog).toHaveTextContent(COPY.chosenHint)
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(spies.choose).toHaveBeenCalledWith({ albumId: 7, key: null })
  })

  it('says why a pick was refused, and stays open', async () => {
    const { onClose } = open()
    spies.choose.mockImplementation(() => Promise.reject(new Error('The archive is away')))
    fireEvent.click(
      await screen.findByRole('button', { name: labelOf({ option: FRONT, mark: COPY.best }) }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      COPY.couldNotChange('The archive is away'),
    )
    expect(onClose).not.toHaveBeenCalled()
  })

  it('draws the Raven while the covers are gathered', () => {
    spies.list.mockImplementation(() => new Promise(() => undefined))
    renderWithProviders({ ui: <AlbumCoverDialog album={{ id: 7 }} onClose={mock()} /> })
    expect(screen.getByText(COPY.gathering)).toBeInTheDocument()
  })

  it('says when there is no cover to choose', async () => {
    open({ options: [], current: null, best: null, isChosen: false })
    expect(await screen.findByText(COPY.none)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: COPY.backToBest })).toBeNull()
  })

  it('says why the covers could not be listed', async () => {
    spies.list.mockImplementation(() => Promise.reject(new Error('No such album')))
    renderWithProviders({ ui: <AlbumCoverDialog album={{ id: 7 }} onClose={mock()} /> })
    expect(await screen.findByRole('alert')).toHaveTextContent(COPY.failed('No such album'))
  })
})
