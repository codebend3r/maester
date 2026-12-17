import { describe, expect, it, mock } from 'bun:test'
import { fireEvent } from '@testing-library/react'
import { ALBUM_COVER_LARGE_WIDTH } from '@raven/core'
import { useCovers } from '@/music/useCovers'
import { COVER_VERSION, OK_COMPUTER } from '@/test/music'
import { renderKitWithRoutes } from '@/test/render'
import { SIZES } from '@/theme/tokens'
import { AlbumArt } from '@/ui/AlbumArt/AlbumArt'

const COVERED = { ...OK_COMPUTER, coverVersion: COVER_VERSION }

describe('AlbumArt', () => {
  it("draws the server's cover, and none for an album without one", () => {
    const { coverOf } = useCovers()
    const cover = coverOf({ albumId: COVERED.id, coverVersion: COVERED.coverVersion })
    const { container } = renderKitWithRoutes(
      <>
        <AlbumArt cover={cover} size={SIZES.rowArt} />
        <AlbumArt cover={coverOf({ albumId: OK_COMPUTER.id, coverVersion: null })} />
      </>,
    )

    const pictures = container.querySelectorAll('img')
    expect(pictures).toHaveLength(1)
    expect(pictures[0]).toHaveAttribute('src', cover?.src ?? '')
    expect(cover?.src ?? '').toStartWith('/api/')
  })

  it('falls back to the note when a cover will not load', () => {
    const { container } = renderKitWithRoutes(<AlbumArt cover={{ src: '/api/pictures/gone' }} />)

    fireEvent.error(container.querySelector('img')!)

    expect(container.querySelector('img')).toBeNull()
  })

  it('gives way to the standard cover once when the large one will not load, then to the note', () => {
    const { coverOf, largeCoverOf } = useCovers()
    const album = { albumId: COVERED.id, coverVersion: COVERED.coverVersion }
    const standard = coverOf(album)
    const large = largeCoverOf(album)
    const { container } = renderKitWithRoutes(<AlbumArt cover={large} fallback={standard} />)
    expect(container.querySelector('img')?.getAttribute('src') ?? '').toContain(
      `w=${ALBUM_COVER_LARGE_WIDTH}`,
    )

    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toHaveAttribute('src', standard?.src ?? '')

    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
  })

  it('has no large cover for an album without one', () => {
    expect(useCovers().largeCoverOf({ albumId: OK_COMPUTER.id, coverVersion: null })).toBeNull()
  })

  it("opens its menu on a right click in the browser's menu's place, given one", () => {
    const onHold = mock()
    const { container } = renderKitWithRoutes(<AlbumArt cover={null} onHold={onHold} />)
    const cover = container.firstElementChild
    if (cover === null) throw new Error('the art is drawn')

    expect(fireEvent.contextMenu(cover)).toBe(false)
    expect(onHold).toHaveBeenCalledTimes(1)
  })

  it("leaves a cover with nothing to hold to the browser's own menu", () => {
    const { container } = renderKitWithRoutes(<AlbumArt cover={null} />)
    const cover = container.firstElementChild
    if (cover === null) throw new Error('the art is drawn')

    expect(fireEvent.contextMenu(cover)).toBe(true)
  })
})
