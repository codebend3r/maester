import {
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  CREDIT_JOBS,
  type Credit,
  type ItemDetails,
  type MediaItem,
  type MediaTracks,
  type Rating,
  type CastMember,
  FACT_PART_KINDS,
  type FactPart,
  type FileFact,
  allFileFacts,
  castMembers,
  createdBy,
  episodeEntryKey,
  episodeFacts,
  episodeRowFacts,
  episodeStillUrl,
  episodesOf,
  episodesWatched,
  factParts,
  initialsOf,
  movieFacts,
  peopleInJob,
  picturesIn,
  plural,
  formatRuntime,
  progressOf,
  seasonEntryKey,
  seasonFacts,
  seasonsOf,
  showFacts,
  versionFacts,
  watchedCountLabel,
  wordPart,
  episodeTag,
} from '@raven/core'

import {
  type CardCheck,
  CARD_SHAPES,
  CARD_SUBJECTS,
  isAllWatched,
  type CardShape,
  type Picture,
  type Pictures,
  type ShelfCard,
  imageOf,
  pictureAt,
  watchedCheckOf,
} from '@/queries/cards'
import { ITEM_PAGE_COPY } from '@/queries/copy'
import type { ReleaseFact } from '@/queries/upcomingFacts'
import type { Career } from '@/queries/career'
import { ROUTE_TARGETS, type RouteTarget, itemTargetIn } from '@/routes'

// How far through something the viewer is, and what that is in words.
type Progress = { fraction: number; label: string }

// Where a page's title art stands: over the eyebrow (an episode's or a season's show), or in the title's own place (a show's or a film's own).
export const ART_PLACES = { over: 'over', title: 'title' } as const

type ArtPlace = (typeof ART_PLACES)[keyof typeof ART_PLACES]

// A page's title art and where it stands.
type TitleArtOf = { picture: Picture; place: ArtPlace }

// The page the title art or the name over an episode or a season leads back to: its show.
type HeroHome = { target: RouteTarget; name: string }

type HeroHomeOfProps = { show: ItemDetails['show']; libraryId: number | null }

// An episode's or a season's way back to its show, in the library its page is in; null for one that names no show.
const heroHomeOf = ({ show, libraryId }: HeroHomeOfProps): HeroHome | null =>
  show === null ? null : { target: itemTargetIn({ itemId: show.id, libraryId }), name: show.title }

// Someone who directed a title, and their page and filmography, which pressing their name opens.
export type HeroDirector = { key: string; name: string; target: RouteTarget }

// A title's directors, each once.
export const heroDirectorsOf = (credits: readonly Credit[]): HeroDirector[] =>
  peopleInJob({ credits, job: CREDIT_JOBS.director }).map(({ personId, name, department }) => ({
    key: String(personId),
    name,
    target: { kind: ROUTE_TARGETS.person, personId, department },
  }))

// What heads an item's page: its pictures, its names and its facts.
export type ItemHero = {
  // The small line over the title: "Show", or an episode's show and place; its show's name is left to `logo` where there is art.
  eyebrow: string | null
  // The title art: an episode's or a season's show's over the eyebrow, a show's or a film's own in the title's place.
  logo: TitleArtOf | null
  // Where the art over the eyebrow, or the show's name there, leads: an episode's or a season's show; null on a show's or a film's own page.
  home: HeroHome | null
  title: string
  // Who made a show, "Created by Dan Erickson"; null on any other page.
  byline: string | null
  // Who directed a movie or a Requests title, each a way to their page; none on any other page.
  directors: readonly HeroDirector[]
  // The content rating, "R".
  rating: string | null
  // Every score it has, one per source, as the web's ratings panel shows them; none for a season.
  ratings: readonly Rating[]
  // The day it comes out, on a line of its own over the facts: a Requests title's; left out on a library's page.
  released?: ReleaseFact
  facts: string[]
  // How much of a season is watched, as a line with its words; null on any other page.
  progress: Progress | null
  // Where a movie or an episode stopped: its share along the picture's foot, and what is left beside the actions.
  spot: Progress | null
  // The check on the picture's corner once a movie or an episode is watched.
  check: CardCheck | null
  // A movie's, show's or season's poster, or an episode's still.
  poster: { shape: CardShape; picture: Picture | null }
  backdrop: Picture | null
  tagline: string | null
  summary: string | null
  // Lines under the actions, which say what the first action did or why it cannot: an upcoming title's request; none on a library's page.
  notes: readonly string[]
}

// One person in the cast and crew: their roles, their photo or initials, and their page.
export type PersonCard = {
  key: string
  name: string
  role: string
  initials: string
  picture: Picture | null
  // Their page and filmography, which pressing them opens.
  target: RouteTarget
}

// A run of cards under its own heading: a show's seasons, or a person's filmography, a run a kind of work.
export type ItemShelf = { key: string; title: string; cards: ShelfCard[] }

/**
 * One of a movie's files, with what sets it apart, playing on its own: its picture as chips (its
 * resolution, range and codec), then the rest in words (its size, edition and library), and
 * where the viewer stopped in that file; null for one not started.
 */
export type VersionRow = {
  key: string
  fileName: string
  chips: FactPart[]
  facts: string[]
  progress: Progress | null
  target: RouteTarget
}

// One of the file's facts as the page draws it: its label, the picture's chips, and the rest in words.
type FileFactRow = { label: string; chips: FactPart[]; values: string[] }

// One episode on disk: its card, and what its row adds to it.
export type EpisodeRow = ShelfCard & {
  summary: string | null
  isWatched: boolean
  chips: readonly FactPart[]
}

// Everything an item's page shows but its actions, which are the screen's.
export type ItemPage = {
  hero: ItemHero
  // The file Play starts, as its facts; none for a show or season.
  file: FileFactRow[]
  // A movie's files, once there are two or more.
  versions: VersionRow[]
  episodes: EpisodeRow[]
  // Runs of cards under their own headings, after the episodes: a show's seasons, what Raven holds of a person's.
  shelves: ItemShelf[]
  // A person's filmography, as a timeline and as films by kind of work; null on any other page, or while there is none to show.
  career: Career | null
  castTitle: string
  cast: PersonCard[]
  // A few more of its studio's titles, last on the page; null with none, or on a page that is no movie's or show's.
  alsoFrom: ItemShelf | null
}

// A page with nothing but its heading, which a page that is no library item's spreads and fills in.
export const BLANK_ITEM_PAGE: Omit<ItemPage, 'hero'> = {
  file: [],
  versions: [],
  episodes: [],
  shelves: [],
  career: null,
  castTitle: '',
  cast: [],
  alsoFrom: null,
}

// The shelves an item's own page names.
const ITEM_SHELF_KEYS = { seasons: 'seasons' } as const

const CAST_TITLES = { everyone: 'Cast & Crew', guests: 'Guest stars & crew' } as const

// An item and where its pictures come from.
type DetailsProps = Pictures & { details: ItemDetails }

type PersonCardOfProps = Pictures & { member: CastMember }

// One of the cast and crew as a card, opening their page.
export const personCardOf = ({ member, api, headersFor }: PersonCardOfProps): PersonCard => ({
  key: String(member.personId),
  name: member.name,
  role: member.roles.join(' / '),
  initials: initialsOf(member.name),
  picture: pictureAt({ uri: api.photoUrl(member), headersFor }),
  target: {
    kind: ROUTE_TARGETS.person,
    personId: member.personId,
    department: member.department,
  },
})

type CastOfProps = DetailsProps

const castOf = ({ details, ...pictures }: CastOfProps) =>
  castMembers(details.credits).map((member) => personCardOf({ member, ...pictures }))

type PosterOfProps = DetailsProps

const posterOf = ({ details, api, headersFor }: PosterOfProps) => ({
  shape: CARD_SHAPES.poster,
  picture: pictureAt({
    uri: imageOf({ api, item: details, kind: ITEM_IMAGE_KINDS.poster }),
    headersFor,
  }),
})

type LogoOfProps = Pictures & { details: ItemDetails | null; place: ArtPlace }

// An item's title art, at `place`, or null while it has none or the item is unknown.
const logoOf = ({ details, place, api, headersFor }: LogoOfProps): TitleArtOf | null => {
  const version = details?.logoVersion ?? null
  if (details === null || version === null) return null
  const picture = pictureAt({
    uri: api.itemImageUrl({ id: details.id, kind: ITEM_IMAGE_KINDS.logo, version }),
    headersFor,
  })
  return picture === null ? null : { picture, place }
}

type BackdropOfProps = Pictures & { details: ItemDetails | null }

const backdropOf = ({ details, api, headersFor }: BackdropOfProps): Picture | null =>
  pictureAt({ uri: imageOf({ api, item: details, kind: ITEM_IMAGE_KINDS.backdrop }), headersFor })

type ChipsAndWords = { chips: FactPart[]; words: string[] }

// The parts the page draws as chips (a resolution, codec or range), apart from the words.
const chipsAndWords = (parts: readonly FactPart[]): ChipsAndWords => ({
  chips: parts.filter((part) => part.kind !== FACT_PART_KINDS.text),
  words: parts.flatMap((part) => (part.kind === FACT_PART_KINDS.text ? [part.text] : [])),
})

// A file's fact with its picture marked as chips: the Video fact's `4K (HEVC) HDR`.
const fileFactRow = ({ label, values }: FileFact): FileFactRow => {
  const { chips, words } = chipsAndWords(values.flatMap(factParts))
  return { label, chips, values: words }
}

// A line of facts, or null when it has none to say.
const lineOrNull = (line: string): string | null => (line === '' ? null : line)

// Where a video in progress stopped, with what is left of it as the web says it, "34m left"; nothing for one not started, or watched.
const spotOf = (media: MediaItem): Progress | null => {
  const fraction = media.watched ? 0 : progressOf(media)
  const left = formatRuntime((media.duration ?? 0) - media.position)
  return fraction > 0 && left !== null ? { fraction, label: ITEM_PAGE_COPY.timeLeft(left) } : null
}

type PageOfProps = DetailsProps & Partial<Omit<ItemPage, 'hero' | 'cast'>> & { hero: ItemHero }

const pageOf = ({ hero, details, ...rest }: PageOfProps) => ({
  hero,
  file: rest.file ?? [],
  versions: rest.versions ?? [],
  episodes: rest.episodes ?? [],
  shelves: rest.shelves ?? [],
  castTitle: rest.castTitle ?? CAST_TITLES.everyone,
  cast: castOf({ details, ...rest }),
  career: null,
  alsoFrom: rest.alsoFrom ?? null,
})

// A playable item, the details as the one library shows them (`shown`) and the file Play starts.
type PlayableHeroProps = DetailsProps & { shown: ItemDetails; primary: MediaItem }

type MovieHeroProps = PlayableHeroProps

// A movie's heading: its title art in its name's place, its poster and backdrop, director, rating and facts.
const movieHero = ({ details, shown, primary, ...pictures }: MovieHeroProps): ItemHero => ({
  eyebrow: null,
  home: null,
  title: details.title,
  byline: null,
  directors: heroDirectorsOf(details.credits),
  rating: details.contentRating,
  ratings: details.ratings,
  facts: movieFacts({ details: shown, primary }),
  logo: logoOf({ details, place: ART_PLACES.title, ...pictures }),
  progress: null,
  spot: spotOf(primary),
  check: watchedCheckOf(primary.watched),
  poster: posterOf({ details, ...pictures }),
  backdrop: backdropOf({ details, ...pictures }),
  tagline: details.tagline,
  summary: details.summary,
  notes: [],
})

type EpisodeHeroProps = PlayableHeroProps & {
  // An episode's show, once read; null while it is read, when it cannot be, and for a movie.
  show: ItemDetails | null
  // Whether an episode's show is still being read.
  isShowPending: boolean
}

/**
 * An episode's heading: its still, else a frame of its file, under its show's backdrop, its
 * show's title art over its place in short ("S02 · E05"), or its show's name there while it
 * has no art. The still stands in for a show with no backdrop, or one that could not be read,
 * but not while the show is still being read.
 */
const episodeHero = ({
  details,
  shown,
  primary,
  show,
  isShowPending,
  ...pictures
}: EpisodeHeroProps): ItemHero => {
  const still = pictureAt({
    uri:
      pictures.api.itemImageUrl({
        id: details.id,
        kind: ITEM_IMAGE_KINDS.still,
        version: details.backdropVersion,
      }) ?? pictures.api.thumbnailUrl(primary),
    headersFor: pictures.headersFor,
  })
  const logo = logoOf({ details: show, place: ART_PLACES.over, ...pictures })
  const mark = episodeTag({ season: details.season, episode: details.episode })
  return {
    eyebrow: lineOrNull(
      [logo === null ? (details.show?.title ?? null) : null, mark]
        .filter((part): part is string => part !== null)
        .join(' · '),
    ),
    logo,
    home: heroHomeOf({ show: details.show, libraryId: primary.libraryId }),
    title: details.title,
    byline: null,
    directors: [],
    rating: null,
    ratings: details.ratings,
    facts: episodeFacts({ details: shown, primary }),
    progress: null,
    spot: spotOf(primary),
    check: watchedCheckOf(primary.watched),
    poster: { shape: CARD_SHAPES.wide, picture: still },
    backdrop: isShowPending ? null : (backdropOf({ details: show, ...pictures }) ?? still),
    tagline: null,
    summary: details.summary,
    notes: [],
  }
}

type PlayablePageProps = Omit<EpisodeHeroProps, 'shown'> & {
  kind: typeof ITEM_TYPES.movie | typeof ITEM_TYPES.episode
  versions: MediaItem[]
  // Every file of the item in every library the viewer sees, each a row to play it by.
  everyFile: MediaItem[]
  // The libraries' names by id, for rows that come from more than one.
  libraryNames: ReadonlyMap<number, string>
  tracks: MediaTracks | undefined
  // Its studio's other titles, for a movie; null for none.
  alsoFrom?: ItemPage['alsoFrom']
}

type VersionRowsOfProps = Pick<PlayablePageProps, 'everyFile' | 'libraryNames'>

/**
 * A row for each file of the item, in every library, once it has two or more: each plays its own
 * file, and names its library when they come from more than one (a 4K copy beside a 1080p one).
 */
const versionRowsOf = ({ everyFile, libraryNames }: VersionRowsOfProps): VersionRow[] => {
  if (everyFile.length < 2) return []
  const isAcrossLibraries = new Set(everyFile.map(({ libraryId }) => libraryId)).size > 1
  return everyFile.map((version) => {
    const { chips, words } = chipsAndWords(versionFacts(version).map(wordPart))
    return {
      key: String(version.id),
      fileName: version.fileName,
      chips,
      facts: [
        ...words,
        version.edition,
        isAcrossLibraries ? (libraryNames.get(version.libraryId) ?? null) : null,
      ].filter((fact): fact is string => fact !== null && fact !== ''),
      progress: spotOf(version),
      target: { kind: ROUTE_TARGETS.play, mediaId: version.id, at: 0 },
    }
  })
}

/**
 * A movie's or an episode's page, for the files of the one library and card it shows:
 * `versions`, and `primary`, the one Play starts, with a row for every file it has anywhere.
 * Either says how much of `primary` is left.
 */
export const playablePage = ({
  kind,
  details,
  versions,
  everyFile,
  libraryNames,
  primary,
  show,
  isShowPending,
  tracks,
  alsoFrom = null,
  ...pictures
}: PlayablePageProps): ItemPage => {
  const isEpisode = kind === ITEM_TYPES.episode
  const shown = { ...details, versions }
  // Each library holding the item can choose its own pictures.
  const pictured = picturesIn({ details, libraryId: primary.libraryId })
  const showPictured =
    show === null ? null : picturesIn({ details: show, libraryId: primary.libraryId })
  const hero = isEpisode
    ? episodeHero({
        details: pictured,
        shown,
        primary,
        show: showPictured,
        isShowPending,
        ...pictures,
      })
    : movieHero({ details: pictured, shown, primary, ...pictures })
  return pageOf({
    hero,
    details,
    file: allFileFacts({ media: primary, tracks }).map(fileFactRow),
    versions: versionRowsOf({ everyFile, libraryNames }),
    alsoFrom,
    castTitle: isEpisode ? CAST_TITLES.guests : CAST_TITLES.everyone,
    ...pictures,
  })
}

type ShowPageProps = DetailsProps & {
  // The library the show's page is in, whose season pages its cards open; null for none.
  libraryId: number | null
  // Its studio's other titles; null for none.
  alsoFrom?: ItemPage['alsoFrom']
}

// A show's page: its title art in its name's place, poster and backdrop, creator, years and network, then its seasons, its cast and its studio's other titles.
export const showPage = ({
  details,
  libraryId,
  alsoFrom = null,
  ...pictures
}: ShowPageProps): ItemPage => {
  const seasons = seasonsOf(details).map((season): ShelfCard => ({
    key: seasonEntryKey(season),
    title: season.title,
    line: plural({ n: season.episodeCount, ...ITEM_PAGE_COPY.episodes }),
    shape: CARD_SHAPES.poster,
    picture: pictureAt({
      uri: imageOf({ ...pictures, item: season, kind: ITEM_IMAGE_KINDS.poster }),
      headersFor: pictures.headersFor,
    }),
    progress: 0,
    subject: { kind: CARD_SUBJECTS.item, itemId: season.id },
    check: watchedCheckOf(
      isAllWatched({ watched: season.watchedCount, total: season.episodeCount }),
    ),
    target: itemTargetIn({ itemId: season.id, libraryId }),
  }))
  return pageOf({
    hero: {
      eyebrow: ITEM_PAGE_COPY.show,
      logo: logoOf({ details, place: ART_PLACES.title, ...pictures }),
      home: null,
      title: details.title,
      byline: createdBy(details),
      directors: [],
      rating: details.contentRating,
      ratings: details.ratings,
      facts: showFacts(details),
      progress: null,
      spot: null,
      check: null,
      poster: posterOf({ details, ...pictures }),
      backdrop: backdropOf({ details, ...pictures }),
      tagline: details.tagline,
      summary: details.summary,
      notes: [],
    },
    details,
    shelves:
      seasons.length === 0
        ? []
        : [{ key: ITEM_SHELF_KEYS.seasons, title: ITEM_PAGE_COPY.seasons, cards: seasons }],
    alsoFrom,
    ...pictures,
  })
}

type SeasonPageProps = Pictures & {
  season: ItemDetails
  show: ItemDetails | null
  // The library the season's page is in, which its episodes and its way back keep to; null for none.
  libraryId: number | null
}

/**
 * A season's page: its poster under its show's backdrop, which waits for `show` to be read,
 * how much of it is watched, then its episodes on disk in order, each opening its page in the
 * season's library, else the library of the file it plays.
 */
export const seasonPage = ({ season, show, libraryId, ...pictures }: SeasonPageProps): ItemPage => {
  const episodes = episodesOf(season)
  const { watched, total } = episodesWatched(episodes)
  return pageOf({
    hero: {
      eyebrow: season.show?.title ?? null,
      logo: logoOf({ details: show, place: ART_PLACES.over, ...pictures }),
      home: heroHomeOf({ show: season.show, libraryId }),
      title: season.title,
      byline: null,
      directors: [],
      rating: show?.contentRating ?? null,
      ratings: [],
      facts: seasonFacts(season),
      progress:
        total === 0
          ? null
          : { fraction: watched / total, label: watchedCountLabel({ watched, total }) },
      spot: null,
      check: null,
      poster: posterOf({ details: season, ...pictures }),
      backdrop: backdropOf({ details: show, ...pictures }),
      tagline: null,
      summary: season.summary,
      notes: [],
    },
    details: season,
    episodes: episodes.map((episode): EpisodeRow => {
      const { chips, words } = chipsAndWords(episodeRowFacts(episode).map(wordPart))
      return {
        key: episodeEntryKey(episode),
        title: [
          episode.episode === null ? null : ITEM_PAGE_COPY.episodeNumber(episode.episode),
          episode.title,
        ]
          .filter((part): part is string => part !== null)
          .join(' · '),
        line: lineOrNull(words.join(' · ')),
        chips,
        shape: CARD_SHAPES.wide,
        picture: pictureAt({
          uri: episodeStillUrl({ ...pictures, episode }),
          headersFor: pictures.headersFor,
        }),
        progress: episode.primary === null ? 0 : progressOf(episode.primary),
        subject:
          episode.primary === null
            ? null
            : { kind: CARD_SUBJECTS.video, mediaId: episode.primary.id },
        target: {
          kind: ROUTE_TARGETS.item,
          itemId: episode.id,
          libraryId: libraryId ?? episode.primary?.libraryId ?? null,
          fileId: null,
        },
        check: watchedCheckOf(episode.watched),
        summary: episode.summary,
        isWatched: episode.watched,
      }
    }),
    ...pictures,
  })
}
