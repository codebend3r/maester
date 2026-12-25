import { type MediaItem, STUDIOS_COPY, type ShowEntry, type StudioTitles } from '@raven/core'
import { type ReactNode, useId } from 'react'
import { PosterCard } from '@/components/PosterCard/PosterCard'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { ShowCard } from '@/components/ShowCard/ShowCard'
import { SkeletonCards } from '@/components/Skeleton/Skeleton'
import { CARD_PICTURES } from '@/lib/cardPictures'
import { POSTER_SIZES } from '@/lib/posters'
import type { FromStudioState } from '@/lib/studioVisit'
import { useDrawnFirst } from '@/lib/useDrawnFirst'
import styles from '@/pages/StudioPage/StudioShelves.module.scss'

type ShelfProps = { title: string; count: string; children: ReactNode }

const Shelf = ({ title, count, children }: ShelfProps) => {
  const id = useId()
  return (
    <section className={styles.shelf} aria-labelledby={id}>
      <SectionHeading id={id} aside={count}>
        {title}
      </SectionHeading>
      <ul className={styles.posters}>{children}</ul>
    </section>
  )
}

type ShowsShelfProps = { shows: readonly ShowEntry[]; from: FromStudioState }

const ShowsShelf = ({ shows, from }: ShowsShelfProps) => {
  const drawn = useDrawnFirst({ items: shows })
  return (
    <Shelf title={STUDIOS_COPY.shows} count={STUDIOS_COPY.showCount(shows.length)}>
      {drawn.map((entry) => (
        <ShowCard key={entry.show.id} entry={entry} sizes={POSTER_SIZES.grid} pageState={from} />
      ))}
    </Shelf>
  )
}

type MoviesShelfProps = { movies: readonly MediaItem[]; from: FromStudioState }

const MoviesShelf = ({ movies, from }: MoviesShelfProps) => {
  const drawn = useDrawnFirst({ items: movies })
  return (
    <Shelf title={STUDIOS_COPY.movies} count={STUDIOS_COPY.movieCount(movies.length)}>
      {drawn.map((media) => (
        <PosterCard key={media.id} media={media} sizes={POSTER_SIZES.grid} pageState={from} />
      ))}
    </Shelf>
  )
}

type StudioShelvesProps = { titles: StudioTitles }

// A studio's shows, then its movies, newest first, as posters that each open a page leading back here.
export const StudioShelves = ({ titles }: StudioShelvesProps) => {
  const { key, name, tint, logo } = titles.studio
  const from: FromStudioState = { fromStudio: { key, name, tint, logo } }
  return (
    <>
      {titles.shows.length > 0 && <ShowsShelf shows={titles.shows} from={from} />}
      {titles.movies.length > 0 && <MoviesShelf movies={titles.movies} from={from} />}
    </>
  )
}

// The shelves on their way: a row or two of posters in grey.
export const StudioShelvesSkeleton = () => (
  <ul className={styles.posters}>
    <SkeletonCards picture={CARD_PICTURES.poster} />
  </ul>
)
