import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import {
  ALBUM_COVER_KINDS,
  type Account,
  type AlbumCoverOptions,
  MEMBER_STATUSES,
} from '@raven/core'
import { ALBUM_COPY, PLAYER_COPY } from '@raven/wren'
import { QueryClient } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppRoutes } from '@/AppRoutes'
import { api } from '@/lib/api'
import { albumPath } from '@/routes'
import { SIGNED_IN, fakeAuthClient } from '@/test/authClient'
import { OK_COMPUTER, OK_COMPUTER_PAGE, mockMusicAndWritesEach } from '@/test/music'
import { renderWithProviders, signedIn } from '@/test/render'
import { FORM_FACTORS } from '@/theme/formFactor'

const mocked = mockMusicAndWritesEach()

const [FOLDER, FRONT, STICKERED] = [
  { key: 'aaaa', kind: ALBUM_COVER_KINDS.folder, width: 600, height: 600, isClean: true },
  { key: 'bbbb', kind: ALBUM_COVER_KINDS.release, width: 3000, height: 3000, isClean: true },
  { key: 'cccc', kind: ALBUM_COVER_KINDS.otherRelease, width: null, height: null, isClean: false },
] as const

const COVERS: AlbumCoverOptions = {
  options: [FOLDER, FRONT, STICKERED],
  current: FRONT.key,
  best: FRONT.key,
  isChosen: false,
}

type Spies = {
  getMe: ReturnType<typeof spyOn<typeof api, 'getMe'>>
  list: ReturnType<typeof spyOn<typeof api, 'listAlbumCovers'>>
  set: ReturnType<typeof spyOn<typeof api, 'setAlbumCover'>>
}

const held: { spies: Spies | null } = { spies: null }

const spiesOf = (): Spies => {
  if (held.spies === null) throw new Error('the api is spied before each test')
  return held.spies
}

const accountOf = (isOwner: boolean): Account => ({
  id: SIGNED_IN.userId,
  email: 'owner@example.com',
  status: MEMBER_STATUSES.approved,
  isOwner,
})

beforeEach(() => {
  held.spies = {
    getMe: spyOn(api, 'getMe').mockResolvedValue(accountOf(true)),
    list: spyOn(api, 'listAlbumCovers').mockResolvedValue(COVERS),
    set: spyOn(api, 'setAlbumCover').mockResolvedValue(OK_COMPUTER_PAGE),
  }
})

afterEach(() => {
  Object.values(held.spies ?? {}).forEach((spy) => spy.mockRestore())
  held.spies = null
})

type RenderAlbumProps = { isOwner: boolean }

const renderAlbum = async ({ isOwner }: RenderAlbumProps) => {
  spiesOf().getMe.mockResolvedValue(accountOf(isOwner))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  signedIn({ client, auth: fakeAuthClient().client })
  renderWithProviders({
    ui: <AppRoutes />,
    route: albumPath(OK_COMPUTER.id),
    formFactor: FORM_FACTORS.tablet,
    authConfig: null,
    client,
  })
  await screen.findByRole('heading', { level: 1, name: OK_COMPUTER.title })
}

const openCovers = async () => {
  await userEvent.click(await screen.findByRole('button', { name: ALBUM_COPY.chooseCover }))
  return screen.findByRole('list', { name: ALBUM_COPY.coverTitle })
}

describe('Album cover', () => {
  it('shows the owner Choose cover after Queue', async () => {
    mocked()
    await renderAlbum({ isOwner: true })
    const choose = await screen.findByRole('button', { name: ALBUM_COPY.chooseCover })
    const queue = screen.getByRole('button', { name: PLAYER_COPY.queue })
    expect(queue.compareDocumentPosition(choose) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows anyone else nothing', async () => {
    await renderAlbum({ isOwner: false })
    await waitFor(() => expect(spiesOf().getMe).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: ALBUM_COPY.chooseCover })).toBeNull()
  })

  it('lays the covers out in a grid with where each comes from and its size, marking the one in use', async () => {
    await renderAlbum({ isOwner: true })
    const grid = await openCovers()
    expect(within(grid).getAllByRole('button')).toHaveLength(COVERS.options.length + 1)
    const worn = within(grid).getByRole('button', {
      name: ALBUM_COPY.coverOption({ option: FRONT, position: 2 }),
    })
    expect(worn).toHaveAttribute('aria-pressed', 'true')
    expect(worn).toHaveTextContent(ALBUM_COPY.coverWorn)
    expect(worn).toHaveTextContent(ALBUM_COPY.coverSize(FRONT))
    expect(worn.querySelector('img')).toHaveAttribute(
      'src',
      api.albumCoverOptionUrl({ albumId: OK_COMPUTER.id, key: FRONT.key }),
    )
    const passedOver = within(grid).getByRole('button', {
      name: ALBUM_COPY.coverOption({ option: STICKERED, position: 3 }),
    })
    expect(passedOver).toHaveTextContent(ALBUM_COPY.coverPassedOver)
    expect(passedOver).toHaveTextContent(ALBUM_COPY.coverSize(STICKERED))
    expect(within(grid).getByRole('button', { name: ALBUM_COPY.coverBest })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('sets the cover pressed and closes', async () => {
    await renderAlbum({ isOwner: true })
    const grid = await openCovers()
    await userEvent.click(
      within(grid).getByRole('button', {
        name: ALBUM_COPY.coverOption({ option: FOLDER, position: 1 }),
      }),
    )
    await waitFor(() =>
      expect(spiesOf().set).toHaveBeenCalledWith({ albumId: OK_COMPUTER.id, key: FOLDER.key }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('list', { name: ALBUM_COPY.coverTitle })).toBeNull(),
    )
  })

  it('goes back to the best automatic cover with null', async () => {
    spiesOf().list.mockResolvedValue({ ...COVERS, current: STICKERED.key, isChosen: true })
    await renderAlbum({ isOwner: true })
    const grid = await openCovers()
    const best = within(grid).getByRole('button', { name: ALBUM_COPY.coverBest })
    expect(best).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(best)
    await waitFor(() =>
      expect(spiesOf().set).toHaveBeenCalledWith({ albumId: OK_COMPUTER.id, key: null }),
    )
  })

  it('says when no cover was found', async () => {
    spiesOf().list.mockResolvedValue({ options: [], current: null, best: null, isChosen: false })
    await renderAlbum({ isOwner: true })
    await openCovers()
    expect(await screen.findByText(ALBUM_COPY.coverEmpty)).toBeInTheDocument()
  })

  it("says when the covers can't be loaded", async () => {
    spiesOf().list.mockRejectedValue(new Error('down'))
    await renderAlbum({ isOwner: true })
    await userEvent.click(await screen.findByRole('button', { name: ALBUM_COPY.chooseCover }))
    expect(await screen.findByText(ALBUM_COPY.coverFailed)).toBeInTheDocument()
  })
})
