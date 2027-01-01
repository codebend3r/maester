import {
  type FilmographyDepartment,
  HOME_SHELF_TYPES,
  type HomeSearch,
  type HomeShelf,
  type ItemSummary,
  type Library,
  PEOPLE_SEARCH_COPY,
  type PersonDetails,
  type PersonMatch,
  creditGroupsOf,
  jobLineOf,
  searchedDepartmentOf,
  searchedPeopleOf,
  workShelvesOf,
} from '@raven/core'

import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { posterOf, screenForMedia } from '@/screens/cards'
import { videoShelvesOf } from '@/screens/videoShelves'
import { api } from '@/server/server'

// The key of the shelf of people themselves, beside each kind of work's own.
const PEOPLE_KEY = 'people'

// A title or a person a search found: what its card shows and the screen a press opens.
export type FoundCard = {
  // Unique on the page, since one title can stand on several shelves.
  key: string
  title: string
  // What a person does, under their round photo; null for a title, whose poster says enough.
  job: string | null
  picture: string | null
  opens: Screen
}

export type FoundShelf = {
  key: string
  title: string
  /**
   * Whose page the shelf's name opens, on which of their work, and the words of the way in, which count the titles where
   * there are more than it shows; null for a shelf with no page.
   */
  person: { id: number; department: FilmographyDepartment; seeAll: string } | null
  cards: FoundCard[]
}

type TitleCardProps = { shelf: string; item: ItemSummary }

const titleCard = ({ shelf, item }: TitleCardProps): FoundCard => ({
  key: `${shelf}:${item.id}`,
  title: item.title,
  job: null,
  picture: posterOf(item),
  opens: { kind: SCREEN_KINDS.item, itemId: item.id },
})

const personCard = (person: PersonMatch): FoundCard => ({
  key: `person:${person.id}`,
  title: person.name,
  job: jobLineOf(person),
  picture: api.photoUrl({ personId: person.id, photoVersion: person.photoVersion }),
  opens: {
    kind: SCREEN_KINDS.person,
    personId: person.id,
    department: searchedDepartmentOf(person),
    leftFrom: null,
  },
})

type LibraryCardsProps = { key: string; shelf: HomeShelf }

const libraryCards = ({ key, shelf }: LibraryCardsProps): FoundCard[] =>
  shelf.type === HOME_SHELF_TYPES.media
    ? shelf.media.map((media) => ({
        key: `${key}:media:${media.id}`,
        title: media.item?.title ?? media.title,
        job: null,
        picture: posterOf(media.item),
        opens: screenForMedia(media),
      }))
    : shelf.shows.map(({ show }) => titleCard({ shelf: key, item: show }))

type FoundShelvesOfProps = {
  // What it found by title; undefined until it answers, or where it fails.
  titles: HomeSearch | undefined
  libraries: readonly Library[]
  // Whom the search found by name; undefined until it answers.
  people: readonly PersonMatch[] | undefined
}

/**
 * What a search found, as every other Raven lays it out: a shelf for each library holding a title
 * that matches, then everyone whose name does, then the best matches' titles by what they do.
 */
export const foundShelvesOf = ({
  titles,
  libraries,
  people,
}: FoundShelvesOfProps): FoundShelf[] => {
  const found = searchedPeopleOf(people)
  const peopleShelf: FoundShelf = {
    key: PEOPLE_KEY,
    title: PEOPLE_SEARCH_COPY.title,
    person: null,
    cards: found.map(personCard),
  }
  return [
    ...videoShelvesOf({ shelves: titles ?? [], libraries }).map(({ shelf, title }) => {
      const key = `library:${shelf.libraryId}`
      return { key, title, person: null, cards: libraryCards({ key, shelf }) }
    }),
    ...(found.length > 0 ? [peopleShelf] : []),
    ...workShelvesOf(found).map(({ key, title, personId, department, seeAll, items }) => ({
      key,
      title,
      person: { id: personId, department, seeAll },
      cards: items.map((item) => titleCard({ shelf: key, item })),
    })),
  ]
}

type CreditShelvesOfProps = Pick<PersonDetails, 'credits'>

// The titles in the libraries that credit a person, a shelf for each kind of work.
export const creditShelvesOf = ({ credits }: CreditShelvesOfProps): FoundShelf[] =>
  creditGroupsOf(credits).map((group) => ({
    key: group.title,
    title: group.title,
    person: null,
    cards: group.credits.map(({ item }) => titleCard({ shelf: group.title, item })),
  }))
