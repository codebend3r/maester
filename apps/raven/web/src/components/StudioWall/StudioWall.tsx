import { useQuery } from '@tanstack/react-query'
import {
  STUDIOS_COPY,
  type Studio,
  searchStudios,
  sortStudios,
  studioCounts,
  studioPath,
} from '@raven/core'
import { Button } from '@raven/ui'
import type { Search } from '@raven/ui/headless'
import type { ComponentType } from 'react'
import { CardLink } from '@/components/CardLink/CardLink'
import { ListState } from '@/components/ListState/ListState'
import { Bone, Loading } from '@/components/Skeleton/Skeleton'
import { StudioLogo } from '@/components/StudioLogo/StudioLogo'
import { COMMON_COPY } from '@/lib/copy'
import { studiosQuery } from '@/lib/queries'
import { wearTint } from '@/lib/studioTint'
import { useVisitFromWall } from '@/lib/studioVisit'
import { useDrawnFirst } from '@/lib/useDrawnFirst'
import { useStudioSort } from '@/stores/studioSort'
import styles from '@/components/StudioWall/StudioWall.module.scss'

type FoundProps = {
  // Those the search finds, in the order picked.
  studios: readonly Studio[]
  // The library whose titles each studio is counted by, and opens on; null for every library.
  libraryId: number | null
  search: Search
}

// Every studio as its logo on its own colour over what it holds, each opening its page.
const StudioTiles = ({ studios, libraryId }: FoundProps) => {
  const visit = useVisitFromWall()
  const drawn = useDrawnFirst({ items: studios })
  return (
    <ul className={styles.wall}>
      {drawn.map((studio) => (
        <li key={studio.key} className={styles.item} data-entry={`studio:${studio.key}`}>
          <CardLink
            ref={wearTint(studio.tint)}
            to={studioPath({ studioKey: studio.key, libraryId })}
            state={visit}
            className={styles.tile}
          >
            <StudioLogo studio={studio} className={styles.logo} loading="lazy" />
            <span className={styles.count}>{studioCounts(studio)}</span>
          </CardLink>
        </li>
      ))}
    </ul>
  )
}

// How many tiles stand in while the studios are read: two rows of a wide screen.
const WAITING = 12

const WallSkeleton = () => (
  <Loading label={COMMON_COPY.loading}>
    <ul className={styles.wall}>
      {Array.from({ length: WAITING }, (_, index) => (
        <li key={index} className={styles.waiting}>
          <Bone shape="fill" />
        </li>
      ))}
    </ul>
  </Loading>
)

const NoMatch = ({ search }: FoundProps) => (
  <div className={styles.none}>
    <output>{STUDIOS_COPY.noMatch(search.query)}</output>
    <Button onClick={() => search.searchFor('')}>{STUDIOS_COPY.clearSearch}</Button>
  </div>
)

const FINDINGS = { some: 'some', none: 'none' } as const

type Finding = (typeof FINDINGS)[keyof typeof FINDINGS]

const FINDING_VIEWS = {
  [FINDINGS.some]: StudioTiles,
  [FINDINGS.none]: NoMatch,
} as const satisfies Record<Finding, ComponentType<FoundProps>>

type StudioWallProps = { libraryId: number | null; search: Search }

/**
 * The studios of a library, or of every library, as a wall of logos: those the search finds, in
 * the order their toolbar has them.
 */
export const StudioWall = ({ libraryId, search }: StudioWallProps) => {
  const { data, error } = useQuery(studiosQuery(libraryId))
  const sort = useStudioSort((state) => state.sort)
  return (
    <ListState
      entries={data}
      error={data === undefined ? error : null}
      empty={STUDIOS_COPY.empty}
      loading={<WallSkeleton />}
    >
      {(studios) => {
        const found = searchStudios({
          studios: sortStudios({ studios, sort }),
          query: search.query,
        })
        const Found = FINDING_VIEWS[found.length === 0 ? FINDINGS.none : FINDINGS.some]
        return <Found studios={found} libraryId={libraryId} search={search} />
      }}
    </ListState>
  )
}
