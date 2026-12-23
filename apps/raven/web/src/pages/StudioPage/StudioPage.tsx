import { useQuery } from '@tanstack/react-query'
import { STUDIOS_COPY, STUDIO_PARAM, routeState, sortStudios, studioNeighbours } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type ReactNode, useId } from 'react'
import { useParams } from 'react-router-dom'
import { LibraryGate } from '@/components/LibraryGate/LibraryGate'
import { RouteView } from '@/components/RouteState/RouteState'
import { studioQuery, studiosQuery } from '@/lib/queries'
import { useRouteId } from '@/lib/routeQuery'
import { wearTint } from '@/lib/studioTint'
import { useSwipe } from '@/lib/useSwipe'
import { StudioHero } from '@/pages/StudioPage/StudioHero'
import { StudioShelves, StudioShelvesSkeleton } from '@/pages/StudioPage/StudioShelves'
import { StudioStrip } from '@/pages/StudioPage/StudioStrip'
import { useStudioSteps, useStudioWays } from '@/pages/StudioPage/useStudioSteps'
import styles from '@/pages/StudioPage/StudioPage.module.scss'
import { useStudioSort } from '@/stores/studioSort'

type StudioWaysProps = { libraryId: number | null }

// The ways off the page, over its top corners.
const StudioWays = ({ libraryId }: StudioWaysProps) => {
  const { openAll, close } = useStudioWays({ libraryId })
  return (
    <div className={styles.ways}>
      <Button tone={BUTTON_TONES.pill} icon="grid" className={styles.way} onClick={openAll}>
        {STUDIOS_COPY.allStudios}
      </Button>
      <Button tone={BUTTON_TONES.pill} icon="close" className={styles.way} onClick={close}>
        <span className={styles.closeLabel}>{STUDIOS_COPY.close}</span>
      </Button>
    </div>
  )
}

type StudioViewProps = { studioKey: string; libraryId: number | null }

/**
 * A studio, in its own colour: the wall already knows its logo and its counts, so they show at once
 * as one steps from studio to studio, and its titles follow.
 */
const StudioView = ({ studioKey, libraryId }: StudioViewProps) => {
  const titleId = useId()
  const listed = useQuery(studiosQuery(libraryId))
  const read = useQuery(studioQuery({ studioKey, libraryId }))
  const sort = useStudioSort((state) => state.sort)
  const studios = sortStudios({ studios: listed.data ?? [], sort })
  const titles = read.data ?? null
  const studio = titles?.studio ?? studios.find(({ key }) => key === studioKey) ?? null
  const neighbours = studioNeighbours({ studios, studioKey })
  const step = useStudioSteps({ neighbours, libraryId })
  const swipe = useSwipe({ onSwipe: step })
  return (
    <div ref={wearTint(studio?.tint ?? null)} className={styles.studio} {...swipe}>
      {studio !== null && (
        <StudioHero
          titleId={titleId}
          studio={studio}
          titles={titles}
          neighbours={neighbours}
          libraryId={libraryId}
        />
      )}
      <div className={styles.body}>
        <RouteView
          page={routeState({ id: studioKey, query: read })}
          noun={STUDIOS_COPY.noun}
          shape={<StudioShelvesSkeleton />}
        >
          {(shown) => <StudioShelves key={studioKey} titles={shown} />}
        </RouteView>
        {neighbours !== null && (
          <StudioStrip studios={studios} studioKey={studioKey} libraryId={libraryId} />
        )}
      </div>
    </div>
  )
}

type StudioFrameProps = StudioWaysProps & { children: ReactNode }

// The page around a studio, whose ways off it stand over whatever is shown: the studio, a lock or a failure.
const StudioFrame = ({ libraryId, children }: StudioFrameProps) => (
  <article className={styles.page}>
    {children}
    <StudioWays libraryId={libraryId} />
  </article>
)

const useStudioKey = (): string => useParams()[STUDIO_PARAM] ?? ''

// `/studios/:key`: a studio with its titles in every library the viewer may see.
export const StudioPage = () => {
  const studioKey = useStudioKey()
  return (
    <StudioFrame libraryId={null}>
      <StudioView studioKey={studioKey} libraryId={null} />
    </StudioFrame>
  )
}

/**
 * `/libraries/:id/studios/:key`: a studio with one library's titles alone. One in a library still
 * locked to this browser waits for the PIN, as the library's page does.
 */
export const LibraryStudioPage = () => {
  const studioKey = useStudioKey()
  const libraryId = useRouteId()
  return (
    <StudioFrame libraryId={libraryId}>
      <LibraryGate noun={STUDIOS_COPY.noun} shape={<StudioShelvesSkeleton />}>
        {(library) => <StudioView studioKey={studioKey} libraryId={library.id} />}
      </LibraryGate>
    </StudioFrame>
  )
}
