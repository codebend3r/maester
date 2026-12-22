import type { ReactNode } from 'react'

import type { HeroSlide } from '@/queries/heroSlides'
import type { RouteTarget } from '@/routes'

// How long each title holds before the next takes its place, as the web's hero.
export const HERO_MS = 7000

// The hero's words, and what its controls are called aloud.
export const HERO_COPY = {
  featured: 'Featured',
  play: 'Play',
  details: 'Details',
  separator: '  ·  ',
  playTitle: (title: string) => `Play ${title}`,
  detailsOf: (title: string) => `Details for ${title}`,
  // A title's piece of the TV's bar, which brings it up.
  show: (title: string) => `Show ${title}`,
} as const

// Which slide is up, and the one it took over from, whose backdrop fades out.
export type HeroTurn = { at: number; from: number | null }

type NextTurnProps = { at: number; count: number }

// The turn after the slide at `at`, round to the first past the last.
export const nextTurn = ({ at, count }: NextTurnProps): HeroTurn => ({
  at: (at + 1) % count,
  from: at,
})

type IsBackdropDrawnProps = { index: number; turn: HeroTurn; count: number }

/**
 * Which backdrops the TV's hero draws: the one up, the one it took over from, fading out, and the
 * next, loading unseen so it is there by its turn.
 */
export const isBackdropDrawn = ({ index, turn, count }: IsBackdropDrawnProps): boolean =>
  index === turn.at || index === turn.from || index === (turn.at + 1) % count

// How big a title is set: as the web's, smaller for a long title or a long word.
export const TITLE_SIZES = { display: 'display', long: 'long', longest: 'longest' } as const

export type TitleSize = (typeof TITLE_SIZES)[keyof typeof TITLE_SIZES]

export const titleSizeOf = (title: string): TitleSize => {
  if (title.length > 36) return TITLE_SIZES.longest
  return title.length > 16 || title.split(' ').some((word) => word.length > 9)
    ? TITLE_SIZES.long
    : TITLE_SIZES.display
}

export type HomeHeroProps = {
  slides: readonly HeroSlide[]
  onOpen: (target: RouteTarget) => void
  // Whether Play takes the remote's focus as Home opens.
  isPreferred: boolean
}

// Home's hero, which each platform draws its own way.
export type HeroKit = {
  HomeHero: (props: HomeHeroProps) => ReactNode
  // Whether it draws each title's own art, which Home then reads for it.
  hasTitleArt: boolean
}

// Where a page sits: a slide's own, or the copy standing before the first or after the last.
const PAGE_PLACES = { before: 'before', own: 'own', after: 'after' } as const

// A page of the loop; a copy is hidden from the screen reader, which reaches its slide itself.
type LoopPage<T> = { key: string; slide: T; isCopy: boolean }

type LoopPagesOfProps<T> = { slides: readonly T[] }

type PagePlace = (typeof PAGE_PLACES)[keyof typeof PAGE_PLACES]

type Keyed = { key: string }

type PageOfProps<T> = { slide: T; place: PagePlace }

const pageOf = <T extends Keyed>({ slide, place }: PageOfProps<T>): LoopPage<T> => ({
  key: `${place}:${slide.key}`,
  slide,
  isCopy: place !== PAGE_PLACES.own,
})

/**
 * The pages the list scrolls through: the slides with a copy of the last before the first and a
 * copy of the first after the last, so a swipe past either end shows the slide round the corner,
 * and the list then hops onto that slide itself without a jump the viewer can see.
 */
export const loopPagesOf = <T extends Keyed>({ slides }: LoopPagesOfProps<T>): LoopPage<T>[] => {
  const own = slides.map((slide) => pageOf({ slide, place: PAGE_PLACES.own }))
  const first = slides.at(0)
  const last = slides.at(-1)
  if (first === undefined || last === undefined || slides.length < 2) return own
  return [
    pageOf({ slide: last, place: PAGE_PLACES.before }),
    ...own,
    pageOf({ slide: first, place: PAGE_PLACES.after }),
  ]
}

type SlideOfPageProps = { page: number; count: number }

// The slide a page shows: the copies at either end stand for the slide round the corner.
export const slideOfPage = ({ page, count }: SlideOfPageProps): number =>
  (((page - 1) % count) + count) % count
