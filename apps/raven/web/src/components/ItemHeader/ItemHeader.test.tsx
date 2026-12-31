import { describe, expect, it } from 'bun:test'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  ItemHeader,
  ITEM_HEADER_VARIANTS,
  PICTURE_SHAPES,
} from '@/components/ItemHeader/ItemHeader'
import styles from '@/components/ItemHeader/ItemHeader.module.scss'
import { studio } from '@/test/fixtures'

const header = (logo: string | null, isPulledUp = false) => (
  <MemoryRouter>
    <ItemHeader
      titleId="title"
      title="Saving Private Ryan"
      byline={null}
      contentRating={null}
      facts={[]}
      ratings={[]}
      backdrop={null}
      logo={logo}
      variant={isPulledUp ? ITEM_HEADER_VARIANTS.pulledUp : ITEM_HEADER_VARIANTS.standard}
      back={{ to: '/libraries/4', label: '4k Movies' }}
    />
  </MemoryRouter>
)

// What a picture says of its video: how far through it is, and whether it is watched.
type PictureState = { progress?: number; isWatched?: boolean }

describe('ItemHeader', () => {
  it('shows the logo in place of the title, still named by the title', () => {
    render(header('/api/pictures/items/835/logo/l1'))
    const heading = screen.getByRole('heading', { level: 1, name: 'Saving Private Ryan' })
    expect(heading.querySelector('img')).toHaveAttribute('src', '/api/pictures/items/835/logo/l1')
  })

  it('credits the director and the writer as rows of links to each person', () => {
    render(
      <MemoryRouter>
        <ItemHeader
          titleId="title"
          title="The Matrix"
          byline={null}
          credits={[
            {
              job: 'director',
              people: [{ personId: 1, name: 'Lana Wachowski', department: 'directing' }],
            },
            {
              job: 'writer',
              people: [{ personId: 2, name: 'Lilly Wachowski', department: 'writing' }],
            },
          ]}
          contentRating={null}
          facts={[]}
          ratings={[]}
          backdrop={null}
          back={{ to: '/libraries/4', label: '4k Movies' }}
        />
      </MemoryRouter>,
    )
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Director',
      'Writer',
    ])
    expect(screen.getByRole('link', { name: 'Lana Wachowski' })).toHaveAttribute(
      'href',
      '/people/1?credits=directing',
    )
    expect(screen.getByRole('link', { name: 'Lilly Wachowski' })).toHaveAttribute(
      'href',
      '/people/2?credits=writing',
    )
  })

  it('pulls movie and show content closer to the way back when requested', () => {
    render(header(null, true))
    expect(screen.getByRole('banner')).toHaveClass(styles.pullUp)
  })

  it('falls back to the words when the logo will not load', () => {
    render(header('/api/pictures/items/835/logo/l1'))
    fireEvent.error(screen.getByRole('img', { name: 'Saving Private Ryan' }))
    const heading = screen.getByRole('heading', { level: 1, name: 'Saving Private Ryan' })
    expect(heading.querySelector('img')).toBeNull()
    expect(heading).toHaveTextContent('Saving Private Ryan')
  })

  it('lays the way back over the top of the backdrop', () => {
    render(
      <MemoryRouter>
        <ItemHeader
          titleId="title"
          title="Saving Private Ryan"
          byline={null}
          contentRating={null}
          facts={[]}
          ratings={[]}
          backdrop={{
            type: 'picture',
            url: '/api/pictures/items/835/backdrop/b1',
            srcSet: null,
          }}
          back={{ to: '/libraries/4', label: '4k Movies' }}
        />
      </MemoryRouter>,
    )
    const back = screen.getByRole('link', { name: '4k Movies' })
    expect(back).toHaveAttribute('href', '/libraries/4')
    expect(back.closest('header')).toBe(screen.getByRole('banner'))
  })

  it('leaves the way up to its library, and keeps its Back for the studio it was opened from', () => {
    const library = { to: '/libraries/4', label: '4k Movies' }
    const headerFrom = (state: unknown) => {
      const { unmount } = render(
        <MemoryRouter initialEntries={[{ pathname: '/movies/1', state }]}>
          <ItemHeader
            titleId="title"
            title="The Matrix"
            byline={null}
            contentRating={null}
            facts={[]}
            ratings={[]}
            backdrop={null}
            back={library}
            library={library}
          />
        </MemoryRouter>,
      )
      const isLedByLibrary = screen
        .getByRole('banner')
        .classList.contains(styles.ledByLibrary ?? '')
      unmount()
      return isLedByLibrary
    }
    expect(headerFrom(null)).toBe(true)
    expect(headerFrom({ fromStudio: studio() })).toBe(false)
  })

  it('writes the title out when there is no logo', () => {
    render(header(null))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Saving Private Ryan')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('says what the item is over its title, how far through it is, and its actions in two rows', () => {
    render(
      <MemoryRouter>
        <ItemHeader
          titleId="title"
          eyebrow={['Saga', '3 movies']}
          title="The Lord of the Rings Collection"
          byline={null}
          contentRating="PG-13"
          facts={['2001 to 2003', '8h 54m in all']}
          ratings={[]}
          backdrop={null}
          progress={{ fraction: 2 / 3, label: '2 of 3 watched' }}
          back={{ to: '/libraries/4/sagas', label: 'Sagas' }}
          manage={<button type="button">Edit backdrop</button>}
        >
          <button type="button">Play all</button>
        </ItemHeader>
      </MemoryRouter>,
    )
    expect(screen.getByText('Saga')).toBeInTheDocument()
    expect(screen.getByText('3 movies')).toBeInTheDocument()
    expect(screen.getByText('PG-13')).toHaveTextContent('Rated PG-13')
    expect(screen.getByText('8h 54m in all')).toBeInTheDocument()
    expect(screen.getByText('2 of 3 watched')).toBeInTheDocument()
    const play = screen.getByRole('button', { name: 'Play all' })
    const edit = screen.getByRole('button', { name: 'Edit backdrop' })
    expect(play.parentElement).not.toBe(edit.parentElement)
    expect(play.parentElement?.parentElement).toBe(edit.parentElement?.parentElement)
  })

  it("draws how far through its video along the picture's foot, and a check once it is watched", () => {
    const pictured = (picture: PictureState) => (
      <MemoryRouter>
        <ItemHeader
          titleId="title"
          title="Low Tide"
          byline={null}
          contentRating={null}
          facts={[]}
          ratings={[]}
          backdrop={null}
          picture={{ shape: PICTURE_SHAPES.still, url: '/still.jpg', srcSet: null, ...picture }}
          back={{ to: '/shows/2', label: 'Lantern Bay' }}
        />
      </MemoryRouter>
    )
    const { container, rerender } = render(pictured({ progress: 0.454 }))
    expect(container.querySelector(`.${styles.pictureTrack} .${styles.fill}`)).toHaveStyle({
      width: '45%',
    })
    expect(container.querySelector(`.${styles.watchedMark}`)).toBeNull()
    rerender(pictured({ isWatched: true }))
    expect(container.querySelector(`.${styles.pictureTrack}`)).toBeNull()
    expect(container.querySelector(`.${styles.watchedMark}`)).not.toBeNull()
  })
})
