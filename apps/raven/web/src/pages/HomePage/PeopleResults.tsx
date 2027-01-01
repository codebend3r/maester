import {
  PEOPLE_SEARCH_COPY,
  type PersonMatch,
  personWorkPath,
  searchedMemberOf,
  workShelvesOf,
} from '@raven/core'
import { PeopleRow } from '@/components/PeopleRow/PeopleRow'
import { TitleCard } from '@/components/TitleCard/TitleCard'
import { POSTER_SIZES } from '@/lib/posters'
import { HOME_COPY } from '@/pages/HomePage/copy'
import { Shelf, ShelfHeadingLink } from '@/pages/HomePage/Shelf'

type PeopleResultsProps = { people: readonly PersonMatch[] }

/**
 * Whom a search from home found by name: everyone in a row, then the best
 * matches' titles, a shelf for what they act in, direct and produce, each
 * under a heading that opens the person's page, where every title is. It
 * draws nothing while no one matches.
 */
export const PeopleResults = ({ people }: PeopleResultsProps) =>
  people.length > 0 && (
    <>
      <PeopleRow
        members={people.map(searchedMemberOf)}
        title={PEOPLE_SEARCH_COPY.title}
        earlier={HOME_COPY.earlierPeople}
        later={HOME_COPY.laterPeople}
      />
      {workShelvesOf(people).map(({ key, personId, department, title, titles, items }) => (
        <Shelf
          key={key}
          title={
            <ShelfHeadingLink to={personWorkPath({ personId, department })}>
              {title}
            </ShelfHeadingLink>
          }
          aside={PEOPLE_SEARCH_COPY.titles(titles)}
          items={items}
          renderCard={(item) => <TitleCard key={item.id} item={item} sizes={POSTER_SIZES.row} />}
        />
      ))}
    </>
  )
