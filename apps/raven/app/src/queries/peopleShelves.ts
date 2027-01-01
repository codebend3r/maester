import {
  PEOPLE_SEARCH_COPY,
  type PersonMatch,
  jobLineOf,
  searchedDepartmentOf,
  searchedPeopleOf,
  workShelvesOf,
} from '@raven/core'

import { CARD_SHAPES, type Pictures, type ShelfCard, pictureAt } from '@/queries/cards'
import { SHELF_LAYOUTS, type ShelfView } from '@/queries/homeShelves'
import { heldCard } from '@/queries/personPage'
import { ROUTE_TARGETS } from '@/routes'

const PEOPLE_KEY = 'people'

type FoundPersonCardProps = Pictures & { person: PersonMatch }

// Someone a search found by name, as a round photo over their name and what they do, opening their page.
const foundPersonCard = ({ person, api, headersFor }: FoundPersonCardProps): ShelfCard => ({
  key: `person:${person.id}`,
  title: person.name,
  line: jobLineOf(person),
  shape: CARD_SHAPES.square,
  picture: pictureAt({
    uri: api.photoUrl({ personId: person.id, photoVersion: person.photoVersion }),
    headersFor,
  }),
  isRound: true,
  progress: 0,
  subject: null,
  check: null,
  target: {
    kind: ROUTE_TARGETS.person,
    personId: person.id,
    department: searchedDepartmentOf(person),
  },
})

type SearchShelfProps = Pick<ShelfView, 'key' | 'title' | 'cards' | 'page'>

// A row a search found that is no library's.
const searchShelf = (shelf: SearchShelfProps): ShelfView => ({
  ...shelf,
  libraryId: null,
  layout: SHELF_LAYOUTS.row,
  hasMore: false,
  order: null,
  waitingFor: null,
})

type PeopleShelvesOfProps = Pictures & { found: readonly PersonMatch[] | undefined }

/**
 * What a search found by name, as the web lays it out: a shelf of the people, then the best
 * matches' titles, a shelf for what they act in, direct and produce, whose title opens the
 * person's page. None while no one matches.
 */
export const peopleShelvesOf = ({ found, ...pictures }: PeopleShelvesOfProps): ShelfView[] => {
  const people = searchedPeopleOf(found)
  if (people.length === 0) return []
  return [
    searchShelf({
      key: PEOPLE_KEY,
      title: PEOPLE_SEARCH_COPY.title,
      cards: people.map((person) => foundPersonCard({ person, ...pictures })),
    }),
    ...workShelvesOf(people).map(({ key, personId, department, title, seeAll, items }) =>
      searchShelf({
        key,
        title,
        page: { target: { kind: ROUTE_TARGETS.person, personId, department }, seeAll },
        cards: items.map((item) =>
          heldCard({ credit: { item, role: null }, group: key, ...pictures }),
        ),
      }),
    ),
  ]
}
