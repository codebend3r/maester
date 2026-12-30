import {
  FILMOGRAPHY_STATES,
  type FilmographyDepartment,
  type FilmographyEntry,
  ITEM_IMAGE_KINDS,
  PERSON_COPY,
  type PersonCredit,
  type PersonDetails,
  type TitleRequests,
  creditGroupsOf,
  isFilmographyDepartment,
  isOnlySelf,
  joinedOrNull,
  lifeLineOf,
  personEyebrowOf,
  requestOf,
  shownFilmography,
} from '@raven/core'

import {
  CARD_CHECKS,
  CARD_SHAPES,
  type Pictures,
  type ShelfCard,
  imageOf,
  pictureAt,
} from '@/queries/cards'
import { BLANK_ITEM_PAGE, type ItemPage, type ItemShelf } from '@/queries/itemPage'
import { present } from '@/queries/lines'
import { ROUTE_TARGETS, type RouteTarget, itemTarget } from '@/routes'

// Each distinct value once, in the order they first come.
const distinct = (values: readonly string[]): string[] =>
  values.filter((value, index) => values.indexOf(value) === index)

// A title they are credited on: its library item where raven holds it, else its own Requests page.
export const filmographyTarget = (entry: FilmographyEntry): RouteTarget =>
  entry.item === null
    ? { kind: ROUTE_TARGETS.upcoming, title: { type: entry.type, tmdbId: entry.tmdbId } }
    : itemTarget(entry.item.id)

type EntryPictureProps = Pictures & { entry: FilmographyEntry }

// raven's own poster where it holds the title, else TMDB's through the server's image cache.
const entryPictureOf = ({ entry, api, headersFor }: EntryPictureProps) => {
  const own = imageOf({ api, item: entry.item, kind: ITEM_IMAGE_KINDS.poster })
  const tmdb = entry.poster === null ? null : api.tmdbPosterSources(entry.poster).src
  return pictureAt({ uri: own ?? tmdb, headersFor })
}

type FilmographyCardProps = Pictures & {
  entry: FilmographyEntry
  department: FilmographyDepartment
  list: TitleRequests | undefined
}

/**
 * One title in a run as a poster card: its name over its year and their parts in it. One raven
 * does not hold opens its Requests page and wears the green check once it is requested.
 */
const filmographyCard = ({
  entry,
  department,
  list,
  ...pictures
}: FilmographyCardProps): ShelfCard => {
  const isHeld = entry.item !== null
  const ask = { type: entry.type, tmdbId: entry.tmdbId }
  return {
    key: `${department}:${entry.type}:${entry.tmdbId}`,
    title: entry.title,
    line: joinedOrNull({
      parts: [
        entry.year === null ? PERSON_COPY.undated : String(entry.year),
        ...distinct(entry.credits.flatMap((credit) => (credit.role ? [credit.role] : []))),
      ],
      separator: PERSON_COPY.separator,
    }),
    shape: CARD_SHAPES.poster,
    picture: entryPictureOf({ entry, ...pictures }),
    progress: 0,
    subject: null,
    check: !isHeld && requestOf({ list, ask }) !== null ? CARD_CHECKS.requested : null,
    target: filmographyTarget(entry),
  }
}

type FilmographyShelvesOfProps = Pictures & {
  entries: readonly FilmographyEntry[]
  list: TitleRequests | undefined
}

/**
 * Their whole filmography as TMDB lists it, a run of posters for each kind of work in the web's
 * tab order, then the crew's, each in the server's order, newest first; a kind with nothing is
 * left out. A title they both act in and produce sits in both runs.
 */
export const filmographyShelvesOf = ({
  entries,
  list,
  ...pictures
}: FilmographyShelvesOfProps): ItemShelf[] => {
  const isSelfShown = isOnlySelf(entries)
  return isFilmographyDepartment.values.flatMap((department) => {
    const cards = shownFilmography({ entries, department, isSelfShown }).map((entry) =>
      filmographyCard({ entry, department, list, ...pictures }),
    )
    return cards.length === 0
      ? []
      : [{ key: department, title: PERSON_COPY.departments[department], cards }]
  })
}

type HeldCardProps = Pictures & { credit: Pick<PersonCredit, 'item' | 'role'>; group: string }

// One of raven's titles they are credited on, as a poster card opening its page.
export const heldCard = ({ credit, group, api, headersFor }: HeldCardProps): ShelfCard => ({
  key: `${group}:${credit.item.id}`,
  title: credit.item.title,
  line: joinedOrNull({
    parts: [credit.item.year === null ? null : String(credit.item.year), credit.role],
    separator: PERSON_COPY.separator,
  }),
  shape: CARD_SHAPES.poster,
  picture: pictureAt({
    uri: imageOf({ api, item: credit.item, kind: ITEM_IMAGE_KINDS.poster }),
    headersFor,
  }),
  progress: 0,
  subject: null,
  check: null,
  target: itemTarget(credit.item.id),
})

type HeldShelvesOfProps = Pictures & { credits: readonly PersonCredit[] }

// What raven holds of theirs, a run a group, for when TMDB has no filmography to give.
const heldShelvesOf = ({ credits, ...pictures }: HeldShelvesOfProps): ItemShelf[] =>
  creditGroupsOf(credits).map((group) => ({
    key: group.title,
    title: group.title,
    cards: group.credits.map((credit) => heldCard({ credit, group: group.title, ...pictures })),
  }))

type CreditsOfProps = Pictures & { person: PersonDetails; list: TitleRequests | undefined }

// Their runs of titles and the lines under the heading, by their filmography's state.
type PersonCredits = { shelves: ItemShelf[]; notes: string[] }

const creditsOf = ({ person, list, ...pictures }: CreditsOfProps): PersonCredits => {
  const { filmography } = person
  switch (filmography.state) {
    case FILMOGRAPHY_STATES.ready: {
      const shelves = filmographyShelvesOf({ entries: filmography.entries, list, ...pictures })
      return { shelves, notes: shelves.length === 0 ? [PERSON_COPY.noTitles(person.name)] : [] }
    }
    case FILMOGRAPHY_STATES.pending:
      return { shelves: [], notes: [PERSON_COPY.fetchingFilmography(person.name)] }
    case FILMOGRAPHY_STATES.unavailable:
      return {
        shelves: heldShelvesOf({ credits: person.credits, ...pictures }),
        notes: present([
          PERSON_COPY.tmdbUnreachable,
          person.credits.length === 0 ? PERSON_COPY.nothingCredits(person.name) : null,
        ]),
      }
    default: {
      const unknown: never = filmography
      return unknown
    }
  }
}

type PersonPageOfProps = CreditsOfProps & {
  // Today where the viewer is, `YYYY-MM-DD`, the day their age is counted to.
  today: string
}

/**
 * A person's page as an item's page draws it, the web's: their photo, what they are known for
 * and how many of their titles raven holds over their name, when and where they were born and
 * their age, their biography, then their filmography, a run of posters for each kind of work,
 * or what raven holds while TMDB cannot say, with a line saying so; while it is fetched, a line
 * saying that. It has no actions, file, version, episode or cast.
 */
export const personPageOf = ({ person, list, today, ...pictures }: PersonPageOfProps): ItemPage => {
  const { shelves, notes } = creditsOf({ person, list, ...pictures })
  const life = lifeLineOf({ profile: person.profile, today })
  return {
    ...BLANK_ITEM_PAGE,
    hero: {
      eyebrow: personEyebrowOf(person),
      logo: null,
      home: null,
      title: person.name,
      byline: null,
      rating: null,
      ratings: [],
      facts: life === null ? [] : [life],
      progress: null,
      spot: null,
      check: null,
      poster: {
        shape: CARD_SHAPES.poster,
        picture: pictureAt({
          uri: pictures.api.photoUrl({ personId: person.id, photoVersion: person.photoVersion }),
          headersFor: pictures.headersFor,
        }),
      },
      backdrop: null,
      tagline: null,
      summary: person.profile?.biography ?? null,
      notes,
    },
    shelves,
  }
}
