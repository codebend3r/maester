import {
  type AlbumSummary,
  type ItemSummary,
  type JumpField,
  type JumpMark,
  type JumpStrip,
  type MediaItem,
  type MediaSort,
  RATING_SOURCES,
  type RatingSource,
  SORT_DIRECTIONS,
  SORT_FIELD_NAMES,
  type ShowEntry,
  type SortDirection,
} from '@/contract'
import { albumEntryKey, mediaEntryKey, showEntryKey } from '@/entryKeys'
import { SCORE_WRITING, pickScore } from '@/items'
import { LETTERS, type Letter, SPECIAL_LETTERS, letterOf, mediaLetter, showLetter } from '@/letters'
import { RESOLUTIONS, type Resolution, resolutionLabel } from '@/media'
import { releaseYearOf } from '@/musicDates'
import { MUSIC_SORTS, type MusicSort } from '@/musicListQuery'
import { sortTitle } from '@/naming/titles'
import { sortParts } from '@/sortFields'

// One step of the jump strip, before it knows where in a listing its first entry is.
type ScaleMark = Omit<JumpMark, 'at'>

/**
 * The strip for a listing in one order: what it jumps by, the unit its
 * numbers count in, its marks in the order the listing runs, and the
 * entries under each, by `entryKey`. A mark no entry falls under is kept,
 * so the strip keeps its shape, but cannot be pressed.
 */
export type JumpScale = {
  field: JumpField
  unit: string | null
  marks: ScaleMark[]
  entries: ReadonlyMap<string, ReadonlySet<string>>
}

// A listing's entry as the strip reads it: the values each sort goes by.
type Entry = {
  key: string
  letter: Letter
  bitrate: number | null
  size: number | null
  resolution: Resolution | null
  // The day the release sorts go by, or its year alone: a show's newest episode's, a title's own.
  released: string | null
  // The day a show first aired, or a title's own, or its year alone.
  firstAired: string | null
  // Out of 10, as every source is kept.
  score: number | null
  added: string | null
  changed: string | null
}

/**
 * What the strip reads of a video: the values its sorts go by, as a
 * `MediaItem` holds them or as the server's listing reads them, with the
 * score already picked from the library's source.
 */
export type MediaJumpKeys = Pick<
  MediaItem,
  'title' | 'year' | 'bitrate' | 'size' | 'width' | 'height' | 'addedAt' | 'changedAt'
> & {
  key: string
  item: (Pick<ItemSummary, 'title' | 'year' | 'released'> & { score: number | null }) | null
}

type ReleaseDayOfProps = Pick<ItemSummary, 'year' | 'released'>

// The day a title came out, else its year alone, which reads as the start of that year, as the server sorts it.
export const releaseDayOf = ({ released, year }: ReleaseDayOfProps): string | null =>
  released ?? (year === null ? null : String(year))

// A video as the strip reads it.
export const mediaJumpEntry = (keys: MediaJumpKeys): Entry => {
  const released = releaseDayOf({
    released: keys.item?.released ?? null,
    year: keys.item?.year ?? keys.year,
  })
  return {
    key: keys.key,
    letter: mediaLetter(keys),
    bitrate: keys.bitrate,
    size: keys.size,
    resolution: resolutionLabel(keys),
    released,
    firstAired: released,
    score: keys.item?.score ?? null,
    added: keys.addedAt,
    changed: keys.changedAt,
  }
}

/**
 * What the strip reads of a show: its title, the day it first aired or that
 * year alone, the day its newest episode aired, its files' mean bitrate, when its newest file came
 * and its score from the library's source.
 */
export type ShowJumpKeys = Pick<ItemSummary, 'title' | 'year' | 'released'> &
  Pick<ShowEntry, 'bitrate' | 'addedAt'> & {
    key: string
    latestAired: string | null
    score: number | null
  }

// A show as the strip reads it.
export const showJumpEntry = (keys: ShowJumpKeys): Entry => ({
  key: keys.key,
  letter: showLetter(keys),
  bitrate: keys.bitrate,
  size: null,
  resolution: null,
  released: keys.latestAired ?? releaseDayOf(keys),
  firstAired: releaseDayOf(keys),
  score: keys.score,
  added: keys.addedAt,
  changed: null,
})

type MediaItemJumpEntryProps = { media: MediaItem; source: RatingSource }

// A video read whole as the strip reads it, its score picked from the library's `source`.
export const mediaItemJumpEntry = ({ media, source }: MediaItemJumpEntryProps): Entry =>
  mediaJumpEntry({
    ...media,
    key: mediaEntryKey(media),
    item: media.item && {
      title: media.item.title,
      year: media.item.year,
      released: media.item.released,
      score: pickScore({ ratings: media.item.ratings, source })?.value ?? null,
    },
  })

type FromShowProps = { entry: ShowEntry; source: RatingSource }

const fromShow = ({ entry, source }: FromShowProps): Entry =>
  showJumpEntry({
    key: showEntryKey(entry.show),
    title: entry.show.title,
    year: entry.show.year,
    released: entry.show.released,
    latestAired: entry.latestAired,
    bitrate: entry.bitrate,
    addedAt: entry.addedAt,
    score: pickScore({ ratings: entry.show.ratings, source })?.value ?? null,
  })

const UNKNOWN: ScaleMark = { key: '?', label: '?', name: 'Not known yet' }

// The least and the most of the values a strip is laid along.
type Range = { low: number; high: number }

// A range cut into marks, each an index: the one a value falls under, and what each shows.
type Cut = {
  of: (value: number) => number
  face: (index: number) => Omit<ScaleMark, 'key'>
}

/**
 * How the strip lays out one field: the unit its numbers count in, the
 * number an entry has on it (null for none yet), and how the range of
 * those numbers is cut into marks. A `full` range lays out every mark
 * whatever the entries hold, as the letters and the resolutions do.
 */
type Ruler = {
  unit: string | null
  value: (entry: Entry) => number | null
  full?: Range
  // Widens the entries' range before it is cut, as album years reach to this year.
  reach?: (known: Range) => Range
  // The most marks the strip draws of it, the rest folded into them; every mark when left out.
  most?: number
  cut: (range: Range) => Cut
}

type NiceStepProps = { span: number; most: number }

/**
 * The step a number scale climbs by: one, two or five times a power of
 * ten, the smallest that cuts `span` into at most `most` steps.
 */
export const niceStep = ({ span, most }: NiceStepProps): number => {
  if (span <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(span / most))
  return [1, 2, 5, 10].map((n) => n * power).find((step) => span / step <= most) ?? 10 * power
}

// How many marks a number scale reaches for at most, so the strip fits any screen.
const MOST_STEPS = 16

type StepsProps = {
  unit: string
  value: (entry: Entry) => number | null
  step: number | null
}

// Round steps of `unit`, by `step` or else by what fits the strip.
const steps = ({ unit, value, step: fixed }: StepsProps): Ruler => ({
  unit,
  value,
  cut: ({ low, high }) => {
    const step = fixed ?? niceStep({ span: high - low, most: MOST_STEPS })
    // As many decimals as the step needs, rounded then read back, so 3 is `3` and 3.5 is `3.5`.
    const decimals = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))
    const show = (index: number) => String(Number((index * step).toFixed(decimals)))
    return {
      of: (number) => Math.floor(number / step),
      face: (index) => ({
        label: show(index),
        name: `${show(index)} to ${show(index + 1)} ${unit}`,
      }),
    }
  },
})

type ListedProps<T extends string> = {
  list: readonly T[]
  item: (entry: Entry) => T | null
  face: (each: T) => Omit<ScaleMark, 'key'>
}

// Every one of `list` in its order, whatever the entries hold; an entry's value is its place in it.
const listed = <T extends string>({ list, item, face }: ListedProps<T>): Ruler => ({
  unit: null,
  value: (entry) => {
    const each = item(entry)
    return each == null ? null : list.indexOf(each)
  },
  full: { low: 0, high: list.length - 1 },
  cut: () => ({ of: (index) => index, face: (index) => face(list[index]) }),
})

// In UTC, as the grouped view reads months, so the strip and the buckets agree.
const MONTH_LABEL = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const MONTH_NAME = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

// Months counted from year 0, so two months a year apart are 12 apart.
const BY_MONTH: Cut = {
  of: (time) => {
    const date = new Date(time)
    return date.getUTCFullYear() * 12 + date.getUTCMonth()
  },
  face: (index) => {
    const month = Date.UTC(Math.floor(index / 12), index % 12, 1)
    return { label: MONTH_LABEL.format(month), name: MONTH_NAME.format(month) }
  },
}

const BY_YEAR: Cut = {
  of: (time) => new Date(time).getUTCFullYear(),
  face: (year) => ({ label: String(year), name: String(year) }),
}

// How many years apart a listing's first and last dates stand before its strip shows years alone.
const YEARS_ALONE_FROM = 10

type YearsOnProps = Pick<Range, 'low'>

const yearsOn = ({ low }: YearsOnProps): number => {
  const date = new Date(low)
  return date.setUTCFullYear(date.getUTCFullYear() + YEARS_ALONE_FROM)
}

/**
 * How many dates a strip draws: with the mark for those not known, as many as the alphabet, which
 * every client's strip fits down its screen.
 */
const MOST_DATES = LETTERS.length - 1

/**
 * When entries came, changed or were released: every mark a month and its year while the first
 * and the last are under ten years apart, else every mark a year, never the two on one strip.
 */
const dates = (at: (entry: Entry) => string | null): Ruler => ({
  unit: null,
  most: MOST_DATES,
  value: (entry) => {
    const time = Date.parse(at(entry) ?? '')
    return Number.isNaN(time) ? null : time
  },
  cut: ({ low, high }) => (high < yearsOn({ low }) ? BY_MONTH : BY_YEAR),
})

// Scores in whole points out of 10, a perfect 10 its own, written as the library's source writes them.
const scores = (source: RatingSource): Ruler => {
  const { unit, span } = SCORE_WRITING[source]
  const percent = unit ?? ''
  return {
    unit,
    value: (entry) => entry.score,
    cut: () => ({
      of: (score) => Math.min(Math.floor(score), 10),
      face: (point) => {
        const [from, to] = span(point)
        return { label: from, name: `${from}${percent} to ${to}${percent}` }
      },
    }),
  }
}

/**
 * Album years, always as whole years counted back from `thisYear`, so this year is the newest
 * mark whatever the albums hold, and the steps reach back past the oldest album in as few round
 * runs of years (one, two, five, ten, twenty...) as fit the strip. A year after this one (a
 * pre-order) sits under this year's mark.
 */
const albumYears = (thisYear: number): Ruler => ({
  unit: null,
  value: (entry) => firstYear(entry.released),
  reach: ({ low }) => ({ low: Math.min(low, thisYear), high: thisYear }),
  cut: ({ low, high }) => {
    // Whole years only: a short span would otherwise step by fifths of a year.
    const step = Math.max(1, niceStep({ span: high - low, most: MOST_STEPS }))
    return {
      of: (year) => -Math.floor((high - Math.min(year, high)) / step),
      face: (index) => {
        const latest = high + index * step
        const name = step === 1 ? String(latest) : `${latest - step + 1} to ${latest}`
        return { label: String(latest), name }
      },
    }
  },
})

// A TV library's bitrate step, the same whatever its shows run to.
const SHOW_BITRATE_STEP = 5

type RulersProps = {
  source: RatingSource
  hasShows: boolean
}

// Each field's ruler, for a library whose scores come from `source` and which may list shows.
const rulers = ({ source, hasShows }: RulersProps): Record<JumpField, Ruler> => ({
  title: listed({
    list: LETTERS,
    item: (entry) => entry.letter,
    face: (letter) => ({
      label: letter,
      name: letter === SPECIAL_LETTERS.numbers ? 'Numbers and symbols' : letter,
    }),
  }),
  added: dates((entry) => entry.added),
  changed: dates((entry) => entry.changed),
  size: steps({
    unit: 'GB',
    value: (entry) => (entry.size == null ? null : entry.size / 1_000_000_000),
    step: null,
  }),
  bitrate: steps({
    unit: 'Mb/s',
    value: (entry) => (entry.bitrate == null ? null : entry.bitrate / 1_000_000),
    step: hasShows ? SHOW_BITRATE_STEP : null,
  }),
  resolution: listed({
    list: Object.values(RESOLUTIONS),
    item: (entry) => entry.resolution,
    face: (resolution) => ({ label: resolution.replace(/p$/, ''), name: resolution }),
  }),
  release: dates((entry) => entry.released),
  firstAired: dates((entry) => entry.firstAired),
  rating: scores(source),
})

// A mark on its way to the strip, with the entries under it.
type HeldMark = ScaleMark & { under: ReadonlySet<string> }

type LighterOfProps = { marks: readonly HeldMark[]; best: number; at: number }

/**
 * Whichever of the marks at `best` and `at` holds fewer entries, or of two that hold as many, the
 * one whose neighbour before it does, so folds spread along the strip.
 */
const lighterOf = ({ marks, best, at }: LighterOfProps): number => {
  const held = (place: number) => marks[place]?.under.size ?? 0
  const lighter = held(at) - held(best) || held(at) + held(at - 1) - (held(best) + held(best - 1))
  return lighter < 0 ? at : best
}

/**
 * `marks`, in the listing's order, with the lightest between the first and the last folded into
 * the one before it, whose run of cards then goes on through its own.
 */
const foldedOnce = (marks: readonly HeldMark[]): readonly HeldMark[] => {
  const folded = marks
    .slice(1, -1)
    .reduce((best, _, index) => lighterOf({ marks, best, at: index + 1 }), 1)
  const [into, gone] = [marks[folded - 1], marks[folded]]
  if (into === undefined || gone === undefined) return marks
  return [
    ...marks.slice(0, folded - 1),
    { ...into, under: new Set([...into.under, ...gone.under]) },
    ...marks.slice(folded + 1),
  ]
}

type FoldedToProps = { marks: readonly HeldMark[]; most: number }

// `marks` folded until at most `most` are left, the first and the last always among them.
const foldedTo = ({ marks, most }: FoldedToProps): readonly HeldMark[] =>
  Array.from({ length: Math.max(0, marks.length - most) }).reduce<readonly HeldMark[]>(
    foldedOnce,
    marks,
  )

const NO_ENTRIES: ReadonlySet<string> = new Set()

type ScaleOfProps = {
  field: JumpField
  direction: SortDirection
  ruler: Ruler
  entries: readonly Entry[]
}

// The strip for `entries` laid along `ruler`, its marks in the listing's `direction`.
const scaleOf = ({ field, direction, ruler, entries }: ScaleOfProps): JumpScale | null => {
  const values = entries.map((entry) => ({ key: entry.key, value: ruler.value(entry) }))
  const known = values.flatMap(({ value }) => value ?? [])
  const spread = known.length === 0 ? null : { low: Math.min(...known), high: Math.max(...known) }
  const range = ruler.full ?? (spread && (ruler.reach?.(spread) ?? spread))
  if (!range) return null
  const { of, face } = ruler.cut(range)
  const first = of(range.low)
  const marks = Array.from({ length: of(range.high) - first + 1 }, (_, at) => ({
    key: String(first + at),
    ...face(first + at),
  }))
  const under = values.reduce((found, { key, value }) => {
    const mark = value == null ? UNKNOWN.key : String(of(value))
    return found.set(mark, (found.get(mark) ?? new Set<string>()).add(key))
  }, new Map<string, Set<string>>())
  // In the listing's direction, those for entries with no value last, as the server sorts them.
  const ordered = direction === SORT_DIRECTIONS.descending ? marks.toReversed() : marks
  const held = foldedTo({
    marks: ordered.map((mark) => ({ ...mark, under: under.get(mark.key) ?? NO_ENTRIES })),
    most: ruler.most ?? ordered.length,
  })
  const unknown = under.get(UNKNOWN.key)
  return {
    field,
    unit: ruler.unit,
    marks: [
      ...held.map(({ key, label, name }) => ({ key, label, name })),
      ...(unknown === undefined ? [] : [UNKNOWN]),
    ],
    entries: new Map([
      ...held.flatMap(({ key, under: keys }) => (keys.size === 0 ? [] : [[key, keys] as const])),
      ...(unknown === undefined ? [] : [[UNKNOWN.key, unknown] as const]),
    ]),
  }
}

type JumpScaleOfProps = {
  sort: MediaSort
  // The listing's entries, its shows before its files, as `mediaJumpEntry` and `showJumpEntry` read them.
  entries: readonly Entry[]
  // Whether the listing holds shows, which step bitrate by a fixed step and have no changed date.
  hasShows: boolean
  source: RatingSource
}

/**
 * The jump strip for a listing in `sort` order, from what its entries are
 * sorted by: letters for titles, round steps of bitrate or size,
 * resolutions, whole scores, and for dates months with their year under ten
 * years of them, else years. None for a random order, which has nothing to jump
 * by, nor for a TV library's order by when files changed, which its shows
 * do not have.
 */
export const jumpScaleOf = ({
  sort,
  entries,
  hasShows,
  source,
}: JumpScaleOfProps): JumpScale | null => {
  const { field, direction } = sortParts(sort)
  if (field === SORT_FIELD_NAMES.random || (hasShows && field === SORT_FIELD_NAMES.changed))
    return null
  return scaleOf({ field, direction, ruler: rulers({ source, hasShows })[field], entries })
}

type JumpScaleProps = {
  sort: MediaSort
  files: readonly MediaItem[]
  shows?: readonly ShowEntry[]
  source: RatingSource
}

// The jump strip for a listing read whole: its shows, then its files, as `jumpScaleOf` lays it out.
export const jumpScale = ({ sort, files, shows = [], source }: JumpScaleProps): JumpScale | null =>
  jumpScaleOf({
    sort,
    hasShows: shows.length > 0,
    source,
    entries: [
      ...shows.map((entry) => fromShow({ entry, source })),
      ...files.map((media) => mediaItemJumpEntry({ media, source })),
    ],
  })

type JumpStripOfProps = {
  scale: JumpScale
  // The listing's entry keys, in its order.
  order: readonly string[]
}

/**
 * The strip a listing's index answers: each mark of `scale` with the place
 * in `order` of the first entry under it, so a client can jump to a card it
 * has not read; null for a mark no entry is under.
 */
export const jumpStripOf = ({ scale, order }: JumpStripOfProps): JumpStrip => {
  const places = new Map(order.map((key, place) => [key, place]))
  const firstOf = (keys: ReadonlySet<string>): number | null =>
    [...keys].reduce<number | null>((first, key) => {
      const place = places.get(key)
      if (place === undefined) return first
      return first === null ? place : Math.min(first, place)
    }, null)
  return {
    field: scale.field,
    unit: scale.unit,
    marks: scale.marks.map((mark) => {
      const keys = scale.entries.get(mark.key)
      return { ...mark, at: keys ? firstOf(keys) : null }
    }),
  }
}

// How the strip runs under each sort; null for one with nothing to jump by.
const ALBUM_SCALES = {
  [MUSIC_SORTS.title]: { field: SORT_FIELD_NAMES.title, by: 'title' },
  [MUSIC_SORTS.artist]: { field: SORT_FIELD_NAMES.title, by: 'artist' },
  [MUSIC_SORTS.year]: { field: SORT_FIELD_NAMES.release, by: 'year' },
  [MUSIC_SORTS.release]: { field: SORT_FIELD_NAMES.release, by: 'release' },
  [MUSIC_SORTS.added]: { field: SORT_FIELD_NAMES.added, by: 'added' },
  [MUSIC_SORTS.modified]: { field: SORT_FIELD_NAMES.changed, by: 'modified' },
  [MUSIC_SORTS.played]: null,
  [MUSIC_SORTS.plays]: null,
  [MUSIC_SORTS.random]: null,
  [MUSIC_SORTS.size]: null,
} as const satisfies Record<MusicSort, object | null>

type AlbumEntryProps = {
  album: AlbumSummary
  by: NonNullable<(typeof ALBUM_SCALES)[MusicSort]>['by']
}

const firstYear = (date: string | null): number | null => {
  const year = Number.parseInt(date?.slice(0, 4) ?? '', 10)
  return Number.isNaN(year) ? null : year
}

const yearText = (year: number | null): string | null => (year === null ? null : String(year))

// An album as the strip reads it: the letter, year or date its sort goes by.
const fromAlbum = ({ album, by }: AlbumEntryProps): Entry => ({
  key: albumEntryKey(album),
  letter: letterOf(by === 'artist' ? sortTitle(album.artists[0]?.name ?? '') : album.sortTitle),
  bitrate: null,
  size: null,
  resolution: null,
  released: yearText(
    releaseYearOf(by === 'release' ? (firstYear(album.releaseDate) ?? album.year) : album.year),
  ),
  firstAired: null,
  score: null,
  added: album.addedAt,
  changed: album.modifiedAt ?? null,
})

type AlbumJumpScaleProps = {
  sort: MusicSort
  direction: SortDirection
  albums: readonly AlbumSummary[]
  // The year the strip counts back from, its newest mark under a year or release sort.
  thisYear: number
}

/**
 * The jump strip for albums listed by `sort`: letters of the title or of
 * the first artist's sort name, whole years counted back from this year for
 * the year and the release date (a year no release can have counts as not
 * known), months or years for when albums came. None for the sorts
 * that run on the account's plays, at random or on the files' size, which
 * have nothing to jump by.
 */
export const albumJumpScale = ({
  sort,
  direction,
  albums,
  thisYear,
}: AlbumJumpScaleProps): JumpScale | null => {
  const scale = ALBUM_SCALES[sort]
  if (scale === null) return null
  const { field, by } = scale
  return scaleOf({
    field,
    direction,
    ruler:
      field === SORT_FIELD_NAMES.release
        ? albumYears(thisYear)
        : rulers({ source: RATING_SOURCES.imdb, hasShows: false })[field],
    entries: albums.map((album) => fromAlbum({ album, by })),
  })
}
