import { SEARCHED_DEPARTMENTS, type SearchedDepartment } from '@raven/core'
import { LOCAL_DEPARTMENTS } from '@/people/filmography'
import type { NamedCredit } from '@/people/peopleRepository'

// One kind of a person's work: how many titles there are, and the first of them by id, in their credits' order.
type DepartmentTitles = { department: SearchedDepartment; titles: number; firstIds: number[] }

type WorkOfProps = {
  credits: readonly NamedCredit[]
  // How many titles each kind of work names.
  most: number
}

// Each title credited once, in order: a director who also acts in one is credited on it twice.
export const titleIdsOf = (credits: readonly NamedCredit[]): number[] => [
  ...new Set(credits.map(({ itemId }) => itemId)),
]

/**
 * A person's titles by kind of work, the kind they do most first and, of two alike, acting, then
 * directing, then producing. A kind they do none of is left out.
 */
export const workOf = ({ credits, most }: WorkOfProps): DepartmentTitles[] =>
  SEARCHED_DEPARTMENTS.map((department) => {
    const ids = titleIdsOf(credits.filter(({ job }) => LOCAL_DEPARTMENTS[job] === department))
    return { department, titles: ids.length, firstIds: ids.slice(0, most) }
  })
    .filter(({ titles }) => titles > 0)
    .toSorted((a, b) => b.titles - a.titles)
