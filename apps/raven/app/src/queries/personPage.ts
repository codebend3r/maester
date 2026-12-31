import {
  FILMOGRAPHY_STATES,
  type FilmographyDepartment,
  ITEM_IMAGE_KINDS,
  PERSON_COPY,
  type PersonCredit,
  type PersonDetails,
  type TitleRequests,
  creditGroupsOf,
  joinedOrNull,
  lifeLineOf,
  personEyebrowOf,
} from '@raven/core'

import { CARD_SHAPES, type Pictures, type ShelfCard, imageOf, pictureAt } from '@/queries/cards'
import { careerOf } from '@/queries/career'
import { BLANK_ITEM_PAGE, type ItemPage, type ItemShelf } from '@/queries/itemPage'
import { present } from '@/queries/lines'
import { itemTarget } from '@/routes'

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

type CreditsOfProps = Pictures & {
  person: PersonDetails
  list: TitleRequests | undefined
  // The work their name was pressed for; null where nothing says.
  asked: FilmographyDepartment | null
}

// Their career, or what Raven holds of theirs, and the lines under the heading, by their filmography's state.
type PersonCredits = Pick<ItemPage, 'shelves' | 'career'> & { notes: string[] }

const creditsOf = ({ person, list, asked, ...pictures }: CreditsOfProps): PersonCredits => {
  const { filmography } = person
  switch (filmography.state) {
    case FILMOGRAPHY_STATES.ready: {
      const career = careerOf({ entries: filmography.entries, list, asked, ...pictures })
      return {
        shelves: [],
        career,
        notes: career === null ? [PERSON_COPY.noTitles(person.name)] : [],
      }
    }
    case FILMOGRAPHY_STATES.pending:
      return { shelves: [], career: null, notes: [PERSON_COPY.fetchingFilmography(person.name)] }
    case FILMOGRAPHY_STATES.unavailable:
      return {
        shelves: heldShelvesOf({ credits: person.credits, ...pictures }),
        career: null,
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
 * their age, their biography, then their filmography, as a career timeline or as films by kind of
 * work, or what Raven holds while TMDB cannot say, with a line saying so; while it is fetched, a line
 * saying that. It has no actions, file, version, episode or cast.
 */
export const personPageOf = ({
  person,
  list,
  asked,
  today,
  ...pictures
}: PersonPageOfProps): ItemPage => {
  const { shelves, career, notes } = creditsOf({ person, list, asked, ...pictures })
  const life = lifeLineOf({ profile: person.profile, today })
  return {
    ...BLANK_ITEM_PAGE,
    hero: {
      eyebrow: personEyebrowOf(person),
      logo: null,
      home: null,
      title: person.name,
      byline: null,
      directors: [],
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
    career,
  }
}
