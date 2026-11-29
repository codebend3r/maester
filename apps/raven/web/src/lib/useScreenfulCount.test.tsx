import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { act, waitFor } from '@testing-library/react'
import { sizeWindow } from '@tooling/web/viewport'
import { ShowGridSkeleton } from '@/components/ShowCard/ShowCard'
import { renderWithProviders } from '@/test/render'

const WINDOW = { width: window.innerWidth, height: window.innerHeight }

type LayoutProps = { listTop: number; rowHeight: number; columns: string; rowGap: string }

/** happy-dom lays nothing out, so the list's top, a card's height and the grid's tracks are given. */
const layOut = ({ listTop, rowHeight, columns, rowGap }: LayoutProps) => {
  const rects = spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function rectOf(this: HTMLElement) {
      const isList = this.tagName === 'UL'
      return DOMRect.fromRect({ x: 0, y: isList ? listTop : 0, height: isList ? 0 : rowHeight })
    },
  )
  const realStyle = window.getComputedStyle.bind(window)
  const styles = spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    if (!(element instanceof HTMLUListElement)) return realStyle(element)
    // A computed style is read-only, so the list's comes from a detached element's own style.
    const style = document.createElement('div').style
    style.gridTemplateColumns = columns
    style.rowGap = rowGap
    return style
  })
  return () => {
    rects.mockRestore()
    styles.mockRestore()
  }
}

describe('useScreenfulCount', () => {
  const restores: (() => void)[] = []

  afterEach(() => {
    restores.splice(0).forEach((restore) => restore())
    sizeWindow(WINDOW)
  })

  it('draws enough rows of stand-ins to reach the window bottom', async () => {
    sizeWindow({ width: 1440, height: 1300 })
    restores.push(
      layOut({
        listTop: 830,
        rowHeight: 200,
        columns: '340px 340px 340px 340px 340px',
        rowGap: '20px',
      }),
    )
    const { container, unmount } = renderWithProviders({ ui: <ShowGridSkeleton /> })
    // 470 pixels left under the list's top: three rows of 200 with 20 between, and one more, five to a row.
    await waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(20))
    unmount()
  })

  it('draws again for a window resized taller', async () => {
    sizeWindow({ width: 1440, height: 1300 })
    restores.push(layOut({ listTop: 100, rowHeight: 100, columns: '300px 300px', rowGap: '0px' }))
    const { container, unmount } = renderWithProviders({ ui: <ShowGridSkeleton /> })
    await waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(26))
    act(() => {
      sizeWindow({ width: 1440, height: 2100 })
      window.dispatchEvent(new Event('resize'))
    })
    await waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(42))
    unmount()
  })
})
