import { type AppPath, type FilmographyEntry, itemPath } from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { useState } from 'react'
import { CardLink } from '@/components/CardLink/CardLink'
import { TmdbImage } from '@/components/TmdbImage/TmdbImage'
import { api } from '@/lib/api'
import { type PosterSizes, type PosterSources, posterSources } from '@/lib/posters'
import { tmdbTitleUrl } from '@/lib/tmdbLinks'
import { PERSON_COPY } from '@/pages/PersonPage/copy'
import styles from '@/pages/PersonPage/FilmographyEntry.module.scss'
import { FilmographyRequest } from '@/pages/PersonPage/FilmographyRequest'

// What a poster shows: Raven's own picture where it holds the title, else TMDB's, else the title's initial.
const POSTER_KEYS = { own: 'own', tmdb: 'tmdb', initial: 'initial' } as const

type OwnPictureProps = { poster: PosterSources; onError: () => void }

const OwnPicture = ({ poster, onError }: OwnPictureProps) => (
  <img
    className={styles.image}
    {...poster}
    alt=""
    loading="lazy"
    decoding="async"
    onError={onError}
  />
)

type TmdbPictureProps = {
  // TMDB's poster path.
  poster: string
  sizes: PosterSizes
  onError: () => void
}

const TmdbPicture = ({ poster, sizes, onError }: TmdbPictureProps) => (
  <TmdbImage
    className={styles.image}
    sources={api.tmdbPosterSources(poster)}
    sizes={sizes}
    onError={onError}
  />
)

type InitialProps = { title: string }

const Initial = ({ title }: InitialProps) => (
  <span className={styles.placeholder}>{title.slice(0, 1)}</span>
)

type PosterViewProps = {
  [POSTER_KEYS.own]: OwnPictureProps
  [POSTER_KEYS.tmdb]: TmdbPictureProps
  [POSTER_KEYS.initial]: InitialProps
}

const POSTER_VIEWS = {
  [POSTER_KEYS.own]: OwnPicture,
  [POSTER_KEYS.tmdb]: TmdbPicture,
  [POSTER_KEYS.initial]: Initial,
} as const satisfies ViewsOf<PosterViewProps>

type EntryPosterProps = { entry: FilmographyEntry; sizes: PosterSizes }

type PosterViewOfProps = EntryPosterProps & {
  hasFailed: boolean
  onError: () => void
}

const posterViewOf = ({
  entry: { item, poster, title },
  sizes,
  hasFailed,
  onError,
}: PosterViewOfProps): ViewOf<PosterViewProps> => {
  const initial = { key: POSTER_KEYS.initial, props: { title } }
  if (hasFailed) return initial
  const own = item ? posterSources({ item, sizes }) : null
  if (own !== null) return { key: POSTER_KEYS.own, props: { poster: own, onError } }
  if (poster == null) return initial
  return { key: POSTER_KEYS.tmdb, props: { poster, sizes, onError } }
}

// A title's poster, as wide as its place, or its initial; the name beside it says what it is, so it is hidden.
export const EntryPoster = ({ entry, sizes }: EntryPosterProps) => {
  const [hasFailed, setHasFailed] = useState(false)
  return (
    <span className={styles.frame} aria-hidden="true">
      <KeyedView<PosterViewProps>
        views={POSTER_VIEWS}
        view={posterViewOf({ entry, sizes, hasFailed, onError: () => setHasFailed(true) })}
      />
    </span>
  )
}

// Whether Raven holds a title, so its name leads to Raven's page or to TMDB's.
const HOLDING_KEYS = { held: 'held', missing: 'missing' } as const

type HeldTitleProps = { entry: FilmographyEntry; page: AppPath }

const HeldTitle = ({ entry, page }: HeldTitleProps) => (
  <CardLink to={page} className={styles.title}>
    {entry.title}
  </CardLink>
)

type EntryProps = { entry: FilmographyEntry }

const MissingTitle = ({ entry }: EntryProps) => (
  <a href={tmdbTitleUrl(entry)} target="_blank" rel="noreferrer" className={styles.title}>
    {entry.title}
    <span className="visually-hidden">{PERSON_COPY.onTmdb}</span>
  </a>
)

type TitleViewProps = {
  [HOLDING_KEYS.held]: HeldTitleProps
  [HOLDING_KEYS.missing]: EntryProps
}

const TITLE_VIEWS = {
  [HOLDING_KEYS.held]: HeldTitle,
  [HOLDING_KEYS.missing]: MissingTitle,
} as const satisfies ViewsOf<TitleViewProps>

const titleViewOf = (entry: FilmographyEntry): ViewOf<TitleViewProps> => {
  const page = entry.item ? itemPath(entry.item) : null
  if (page) return { key: HOLDING_KEYS.held, props: { entry, page } }
  return { key: HOLDING_KEYS.missing, props: { entry } }
}

/**
 * A title's name as the link to its page. The link covers the whole of the nearest `.film`
 * around it, poster and all, so a press anywhere on a film opens it.
 */
export const EntryTitle = ({ entry }: EntryProps) => (
  <KeyedView<TitleViewProps> views={TITLE_VIEWS} view={titleViewOf(entry)} />
)

// For a title Raven does not hold, where its request stands or the way to ask for it; nothing for one it does.
export const EntryMark = ({ entry }: EntryProps) =>
  entry.item === null && (
    <span className={styles.mark}>
      <FilmographyRequest entry={entry} />
    </span>
  )
