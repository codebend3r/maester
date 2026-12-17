import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, fireEvent, waitFor } from '@testing-library/react'
import { ALBUM_COVER_LARGE_WIDTH } from '@raven/core'
import { AlbumCover } from '@/components/AlbumCover/AlbumCover'
import { api } from '@/lib/api'
import { POSTER_SIZES } from '@/lib/posters'
import { renderWithProviders } from '@/test/render'

const ALBUM = { id: 7, title: 'OK Computer', coverVersion: 'v1' }

const cover = { albumId: ALBUM.id, coverVersion: ALBUM.coverVersion }

// The cover's picture once it is near the screen, which is when it is asked for.
const imageOf = (container: HTMLElement): Promise<HTMLImageElement> =>
  waitFor(() => {
    const image = container.querySelector('img')
    if (image === null || !image.hasAttribute('src')) throw new Error('the cover is not asked for')
    return image
  })

describe('AlbumCover', () => {
  afterEach(cleanup)

  it('asks for the standard widths alone unless it is shown large', async () => {
    const { container } = renderWithProviders({
      ui: <AlbumCover album={ALBUM} sizes={POSTER_SIZES.album} />,
    })
    expect(await imageOf(container)).toHaveAttribute('src', api.albumCoverUrl(cover) ?? '')
    expect((await imageOf(container)).getAttribute('srcset')).not.toContain(
      `w=${ALBUM_COVER_LARGE_WIDTH}`,
    )
    fireEvent.error(await imageOf(container))
    expect(container.querySelector('img')).toBeNull()
  })

  it('gives way to the standard cover once when the large one fails, then to the initial', async () => {
    const { container } = renderWithProviders({
      ui: <AlbumCover album={ALBUM} sizes={POSTER_SIZES.album} isLarge />,
    })
    expect(await imageOf(container)).toHaveAttribute(
      'src',
      api.albumCoverUrl({ ...cover, isLarge: true }) ?? '',
    )
    expect((await imageOf(container)).getAttribute('srcset')).toContain(
      `w=${ALBUM_COVER_LARGE_WIDTH}`,
    )

    fireEvent.error(await imageOf(container))
    expect(await imageOf(container)).toHaveAttribute('src', api.albumCoverUrl(cover) ?? '')
    expect(await imageOf(container)).toHaveAttribute('srcset', api.albumCoverSrcSet(cover) ?? '')

    fireEvent.error(await imageOf(container))
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('O')
  })

  it('draws the initial for an album with no cover', () => {
    const { container } = renderWithProviders({
      ui: (
        <AlbumCover album={{ ...ALBUM, coverVersion: null }} sizes={POSTER_SIZES.album} isLarge />
      ),
    })
    expect(container.querySelector('img')).toBeNull()
  })
})
