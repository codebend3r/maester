import {
  BUTTON_TONES,
  Button,
  ButtonLink,
  FactParts,
  classNames,
  useAsksForLessMotion,
} from '@raven/ui'
import { Fragment, type KeyboardEvent, type TouchEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FEATURED_SHAPES, type Featured, type FeaturedShape } from '@/pages/HomePage/featured'
import { HOME_COPY } from '@/pages/HomePage/copy'
import styles from '@/pages/HomePage/HomeHero.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { notesPainted } from '@/lib/homePictures'
import { HOME_PICTURE_SECTIONS } from '@/stores/pictureMemory'

// How long each arrival holds before the next takes its place.
export const HERO_MS = 7000

// The sizes a title is set at, from the hero's own down.
const TITLE_SIZE_NAMES = { display: 'display', long: 'long', longest: 'longest' } as const

type TitleSize = (typeof TITLE_SIZE_NAMES)[keyof typeof TITLE_SIZE_NAMES]

const TITLE_SIZES = {
  [TITLE_SIZE_NAMES.display]: undefined,
  [TITLE_SIZE_NAMES.long]: styles.long,
  [TITLE_SIZE_NAMES.longest]: styles.longest,
} as const satisfies Record<TitleSize, string | undefined>

/**
 * How big a title is set: as big as it goes while it is short, a size down
 * past 16 characters or for a word of more than 9, and down again past 36,
 * so every title stays two or three lines tall and its words fit the
 * column whole. The arrivals change in place, so their titles keep near
 * one height.
 */
export const titleSize = (title: string): TitleSize => {
  if (title.length > 36) return TITLE_SIZE_NAMES.longest
  return title.length > 16 || title.split(' ').some((word) => word.length > 9)
    ? TITLE_SIZE_NAMES.long
    : TITLE_SIZE_NAMES.display
}

// A poster's place in the fan: on top, tilted out to either side, or tucked away behind.
const FAN_PLACES = { front: 'front', next: 'next', previous: 'previous', away: 'away' } as const

type FanPlace = (typeof FAN_PLACES)[keyof typeof FAN_PLACES]

const FAN = {
  [FAN_PLACES.front]: styles.front,
  [FAN_PLACES.next]: styles.next,
  [FAN_PLACES.previous]: styles.previous,
  [FAN_PLACES.away]: styles.away,
} as const satisfies Record<FanPlace, string | undefined>

// The class each picture's shape adds to a poster's: none for a poster, square for an album's cover.
const SHAPES = {
  [FEATURED_SHAPES.poster]: undefined,
  [FEATURED_SHAPES.square]: styles.square,
} as const satisfies Record<FeaturedShape, string | undefined>

// How far past the front a poster is still fetched: the next, and the one after it.
const FAN_LOADED = 2

type FanPlaceProps = { offset: number; count: number }

const fanPlace = ({ offset, count }: FanPlaceProps): FanPlace => {
  if (offset === 0) return FAN_PLACES.front
  if (offset === 1) return FAN_PLACES.next
  return offset === count - 1 ? FAN_PLACES.previous : FAN_PLACES.away
}

type IsInWashProps = {
  index: number
  at: number
  from: number | null
  count: number
}

/**
 * Which backdrops the wash lays out: the one up, the one it took over from,
 * fading out, and the next, loading unseen so it is there by its turn.
 */
const isInWash = ({ index, at, from, count }: IsInWashProps): boolean =>
  index === at || index === from || index === (at + 1) % count

/**
 * The wash's width: `min(47.5rem, 100%)` of the hero, which is never wider
 * than the screen. Not lazy, as the one up is the largest picture above the
 * fold, so `auto` would not apply.
 */
export const WASH_SIZES = '(max-width: 47.5rem) 100vw, 47.5rem'

/**
 * A fan poster's width: `--widest`, 56% of its column, which is the hero's narrower one past 64rem
 * and the whole hero under it. The posters behind are the same file scaled down.
 */
const FAN_SIZES = '(max-width: 64rem) 56vw, 24vw'

// The posters noted for the next visit, which opens on the first title with the second beside it.
const FAN_NOTED = 2

const noteHero = notesPainted(HOME_PICTURE_SECTIONS.hero)

const STEPS: Readonly<Partial<Record<string, number>>> = { ArrowLeft: -1, ArrowRight: 1 }

// How far a finger travels sideways across the hero before it counts as a swipe, in CSS pixels.
const SWIPE_DISTANCE = 48

type DotsProps = { count: number; at: number }

// Which arrival is up, as a row of dots over the picture's foot; a phone's in place of Previous and Next.
const Dots = ({ count, at }: DotsProps) => (
  <span className={styles.dots} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <span key={index} className={classNames([styles.dot, index === at && styles.dotUp])} />
    ))}
  </span>
)

/**
 * Whether `node` has the pointer over it or the focus inside it, followed
 * as they come and go. A focus moving between controls inside it stays.
 */
const useAttention = (node: HTMLElement | null): boolean => {
  const [isPointedAt, setPointedAt] = useState(false)
  const [isFocused, setFocused] = useState(false)
  useEffect(() => {
    if (!node) return undefined
    const enter = () => setPointedAt(true)
    const leave = () => setPointedAt(false)
    const focusIn = () => setFocused(true)
    const focusOut = (event: FocusEvent) => {
      const { relatedTarget } = event
      if (!(relatedTarget instanceof Node && node.contains(relatedTarget))) setFocused(false)
    }
    node.addEventListener('pointerenter', enter)
    node.addEventListener('pointerleave', leave)
    node.addEventListener('focusin', focusIn)
    node.addEventListener('focusout', focusOut)
    return () => {
      node.removeEventListener('pointerenter', enter)
      node.removeEventListener('pointerleave', leave)
      node.removeEventListener('focusin', focusIn)
      node.removeEventListener('focusout', focusOut)
    }
  }, [node])
  return isPointedAt || isFocused
}

type SlideProps = {
  entry: Featured
  // "2 of 5".
  place: string
  isCurrent: boolean
}

/**
 * One arrival's words: where it came, its title and line, Play, the way to
 * its page and what it is. Every arrival's are laid out in one cell, so the
 * hero stays as tall as the tallest and nothing under it jumps as they
 * change; all but the current one are hidden, from sight, the focus and a
 * screen reader alike.
 */
const Slide = ({ entry, place, isCurrent }: SlideProps) => (
  <article
    className={isCurrent ? `${styles.slide} ${styles.current}` : styles.slide}
    aria-roledescription={HOME_COPY.slide}
    aria-label={place}
    aria-hidden={!isCurrent}
    inert={!isCurrent}
  >
    <p className={styles.eyebrow}>{entry.eyebrow}</p>
    <h2 className={classNames([styles.title, TITLE_SIZES[titleSize(entry.title)]])}>
      <Link to={entry.details} className={styles.titleLink}>
        {entry.title}
      </Link>
    </h2>
    <p className={styles.line}>{entry.line}</p>
    <div className={styles.actions}>
      <div className={styles.buttons}>
        {entry.play && (
          <ButtonLink
            tone={BUTTON_TONES.primary}
            size="large"
            icon="play"
            to={entry.play.to}
            state={entry.play.state}
            aria-label={HOME_COPY.playTitle(entry.title)}
          >
            {COMMON_COPY.play}
          </ButtonLink>
        )}
        <ButtonLink
          size="large"
          to={entry.details}
          className={entry.play ? styles.besidePlay : undefined}
        >
          {HOME_COPY.details}
        </ButtonLink>
      </div>
      <p className={styles.facts}>
        {entry.facts.map((fact, index) => (
          <Fragment key={fact}>
            {index > 0 && <span aria-hidden="true">{COMMON_COPY.separator}</span>}
            {fact}
          </Fragment>
        ))}
        {entry.picture.length > 0 && (
          <>
            {entry.facts.length > 0 && <span aria-hidden="true">{COMMON_COPY.separator}</span>}
            <FactParts parts={entry.picture} />
          </>
        )}
      </p>
    </div>
  </article>
)

type HomeHeroProps = { featured: Featured[] }

/**
 * Home's hero: the newest arrivals in turn, each with its title, its line,
 * Play and a way to its page, beside a fan of the posters before and after
 * it, its backdrop washing the ground behind. It moves on every few seconds,
 * holding still while it is pointed at or holds the focus, and for a
 * browser that asks for less motion. Previous and Next, or the arrow keys on
 * them, step through by hand, and a screen reader hears where it landed.
 */
export const HomeHero = ({ featured }: HomeHeroProps) => {
  const count = featured.length
  const [turn, setTurn] = useState<{ index: number; from: number | null }>({
    index: 0,
    from: null,
  })
  const [node, setNode] = useState<HTMLElement | null>(null)
  const isAttendedTo = useAttention(node)
  const isStill = useAsksForLessMotion()
  const at = turn.index % count
  const isHeld = isStill || isAttendedTo || count < 2

  useEffect(() => {
    if (isHeld) return undefined
    const timer = window.setTimeout(() => setTurn({ index: (at + 1) % count, from: at }), HERO_MS)
    return () => window.clearTimeout(timer)
  }, [isHeld, at, count])

  const current = featured[at]

  const step = (by: number) => setTurn({ index: (at + by + count) % count, from: at })
  const touchStart = useRef<number | null>(null)
  const onTouchStart = (event: TouchEvent) => {
    touchStart.current = event.touches[0]?.clientX ?? null
  }
  // A swipe left brings the next arrival in, a swipe right the one before, as the phone app's does.
  const onTouchEnd = (event: TouchEvent) => {
    const from = touchStart.current
    const to = event.changedTouches[0]?.clientX ?? null
    touchStart.current = null
    if (from === null || to === null || count < 2) return
    const travel = to - from
    if (Math.abs(travel) < SWIPE_DISTANCE) return
    step(travel < 0 ? 1 : -1)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const by = STEPS[event.key]
    if (by == null) return
    event.preventDefault()
    step(by)
  }

  return (
    <section
      ref={setNode}
      className={styles.hero}
      aria-roledescription={HOME_COPY.carousel}
      aria-label={HOME_COPY.featured}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={styles.wash} aria-hidden="true">
        {featured
          .map((entry, index) => ({ entry, index }))
          .filter(({ index }) => isInWash({ index, at, from: turn.from, count }))
          .map(({ entry: { key, backdrop, backdropSrcSet }, index }) => (
            <img
              key={key}
              className={index === at ? `${styles.backdrop} ${styles.shown}` : styles.backdrop}
              src={backdrop}
              srcSet={backdropSrcSet ?? undefined}
              sizes={backdropSrcSet == null ? undefined : WASH_SIZES}
              alt=""
              decoding="async"
              fetchPriority={index === at ? 'high' : 'auto'}
              onLoad={index === 0 ? noteHero : undefined}
            />
          ))}
      </div>

      <div className={styles.slides}>
        {featured.map((entry, index) => (
          <Slide
            key={entry.key}
            entry={entry}
            place={HOME_COPY.place({ at: index + 1, count })}
            isCurrent={index === at}
          />
        ))}
      </div>

      {count > 1 && (
        <div className={styles.controls}>
          <Button
            tone={BUTTON_TONES.pill}
            icon="back"
            aria-label={HOME_COPY.previous}
            onClick={() => step(-1)}
            onKeyDown={onKeyDown}
          />
          <Button
            tone={BUTTON_TONES.pill}
            icon="next"
            aria-label={HOME_COPY.next}
            onClick={() => step(1)}
            onKeyDown={onKeyDown}
          />
          <span className={styles.count} aria-hidden="true">
            {HOME_COPY.counter({ at: at + 1, count })}
          </span>
        </div>
      )}
      {count > 1 && <Dots count={count} at={at} />}
      <p className="visually-hidden" aria-live={isHeld ? 'polite' : 'off'}>
        {HOME_COPY.announcement({ title: current?.title ?? '', at: at + 1, count })}
      </p>

      <div className={styles.stack} aria-hidden="true">
        <div className={styles.fan}>
          {featured
            .map((entry, index) => ({ entry, index, offset: (index - at + count) % count }))
            // Only the posters in view, and the one the next turn brings in, are fetched.
            .filter(({ offset }) => offset <= FAN_LOADED || offset === count - 1)
            .map(({ entry: { key, poster, posterSrcSet, shape }, index, offset }) => (
              <img
                key={key}
                className={classNames([
                  styles.poster,
                  SHAPES[shape],
                  FAN[fanPlace({ offset, count })],
                ])}
                src={poster}
                srcSet={posterSrcSet ?? undefined}
                sizes={posterSrcSet === null ? undefined : FAN_SIZES}
                alt=""
                decoding="async"
                fetchPriority={offset === 0 ? 'high' : 'auto'}
                onLoad={index < FAN_NOTED ? noteHero : undefined}
              />
            ))}
        </div>
      </div>
    </section>
  )
}
