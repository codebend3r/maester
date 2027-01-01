import { ITEM_IMAGE_KINDS, type ItemSummary } from '@raven/core'
import { api } from '@/lib/api'

/**
 * How wide a poster shows in each layout that lists them, as an `img`'s
 * `sizes`, so the browser fetches the narrowest of a poster's widths that
 * stays sharp. `auto` comes first: a browser that knows it sizes a lazy
 * picture by the width it is laid out at, which no media query can know, as
 * a grid's columns hang on the side menu's width. The rest is for the
 * browsers that do not, measured in Chrome from 320 to 1920 px wide with the
 * side menu open and collapsed: each is at least as wide as the poster ever
 * shows at that width, never narrower, so none is fetched too small. A
 * change to one of these layouts wants its line here measured again.
 */
export const POSTER_SIZES = {
  /**
   * `MediaGrid`'s posters, columns of 168 px at least with 16 px between,
   * 150 px under 64rem and 128 px under 48rem: a library's, a saga's, a
   * person's and the favourites'. Two columns that just miss fitting a third
   * are the widest it lays out, half a column and a gap wider than the
   * least: 200 px under 48rem, 233 px under 64rem and 260 px past it.
   */
  grid: 'auto, (max-width: 48rem) 12.5rem, (max-width: 64rem) 14.625rem, 16.25rem',
  /**
   * `CoverGrid`'s posters, and a wide timeline's, columns of 136 px at least with 8 px between, 104
   * px under 48rem. Two columns that just miss fitting a third are the
   * widest it lays out, half a column and a gap wider than the least: 160 px
   * under 48rem and 208 px past it.
   */
  cover: 'auto, (max-width: 48rem) 10rem, 13rem',
  // An album page's cover: the screen's width on a phone, 16rem beside the words past it.
  album: '(max-width: 40rem) calc(100vw - 2rem), 16rem',
  // The now-playing bar's cover, a control tall.
  bar: '3rem',
  // A title on a library's Downloads, 5rem wide.
  downloadedTitle: '5rem',
  // An album or playlist's cover on Downloads, a control tall.
  download: '3rem',
  // Now Playing's cover: most of a phone's width, 26.4rem past it.
  nowPlaying: '(max-width: 40rem) calc(100vw - 4rem), 26.4rem',
  // Home's rows: two, four, eight, ten, then twelve across the page's full width.
  row: 'auto, (max-width: 40rem) calc(50vw - 1.5rem), (max-width: 64rem) calc(23vw - 0.75rem), (max-width: 120rem) calc(12.5vw - 2rem), (max-width: 160rem) 10vw, 8.5vw',
  /**
   * Requests' posters (`poster-columns`): two across a phone, and 248 px at
   * least wherever two that wide fit. Two that just miss fitting a third are
   * the widest it lays out: 380 px.
   */
  request: 'auto, (max-width: 40rem) calc(50vw - 1.5rem), 23.75rem',
  // An upcoming title's own page: a column of `minmax(8rem, 12rem)`.
  upcomingTitle: 'auto, 12rem',
  // A saga's deck: 55% of its card, in a grid of `minmax(min(15rem, 100%), 1fr)`.
  deck: 'auto, (max-width: 40rem) calc(55vw - 1.75rem), (max-width: 48rem) 12rem, (max-width: 64rem) 16.5rem, 12rem',
  // A season in its show's row: `9rem`.
  season: '9rem',
  // A TV library's tile: `clamp(4rem, 14vw, 6rem)`.
  showTile: 'auto, 6rem',
  // A TV library's card, its poster beside its words: `6rem`.
  showCard: '6rem',
  // A Movies library's tile: `clamp(4.5rem, 40%, 7rem)` of the tile.
  movieTile: 'auto, 7rem',
  // A film on a saga's row: `5rem`, `4rem` under 48rem.
  sagaFilm: 'auto, 5rem',
  // A row of a Movies or TV library's list: `2.25rem`.
  list: '2.25rem',
  // A row of a person's timeline on a phone.
  timeline: '3rem',
  // A row of the Binge page's list: `4.5rem`, `3rem` on a phone.
  bingeRow: '(max-width: 30rem) 3rem, 4.5rem',
  // A movie on the Duplicates tab.
  duplicate: '(max-width: 30rem) 3.5rem, 5rem',
} as const

export type PosterSizes = (typeof POSTER_SIZES)[keyof typeof POSTER_SIZES]

// An `img`'s `src`, `srcSet` and `sizes`.
export type PosterSources = { src: string; srcSet: string; sizes: PosterSizes }

type PosterSourcesProps = {
  item: Pick<ItemSummary, 'id' | 'posterVersion'>
  sizes: PosterSizes
}

/**
 * An item's poster as an `img`'s `src`, `srcSet` and `sizes`, so the browser
 * picks the width `sizes` needs on a screen as dense as its own; null when it
 * has none.
 */
export const posterSources = ({ item, sizes }: PosterSourcesProps): PosterSources | null => {
  const poster = { id: item.id, kind: ITEM_IMAGE_KINDS.poster, version: item.posterVersion }
  const src = api.itemImageUrl(poster)
  const srcSet = api.itemImageSrcSet(poster)
  return src === null || srcSet === null ? null : { src, srcSet, sizes }
}
