import {
  type AppPath,
  STEPS,
  type Step,
  type StudioNeighbours,
  libraryPath,
  studioPath,
  studiosPath,
} from '@raven/core'
import { useCanGoBack, useKeyShortcut } from '@raven/ui'
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { HOME } from '@/components/BackButton/BackButton'
import { studioVisitIn } from '@/lib/studioVisit'

// The keys a studio's page answers: the studio before, the one after, and the way back.
const STUDIO_KEYS = { previous: 'arrowleft', next: 'arrowright', back: 'escape' } as const

type UseStudioWaysProps = { libraryId: number | null }

/**
 * The ways off a studio's page. All studios steps back to the wall it was opened from, or puts the
 * wall in its place when it came from elsewhere. Close leaves the studios for the page they were
 * opened from, or for the library they are of.
 */
export const useStudioWays = ({ libraryId }: UseStudioWaysProps) => {
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()
  const visit = studioVisitIn(useLocation().state)
  const isFromWall = visit?.isFromWall ?? false
  const closeBy = visit?.closeBy ?? null
  const swapFor = useCallback((page: AppPath) => void navigate(page, { replace: true }), [navigate])
  const openAll = useCallback(() => {
    if (isFromWall) void navigate(-1)
    else swapFor(studiosPath({ libraryId }))
  }, [isFromWall, libraryId, navigate, swapFor])
  const close = useCallback(() => {
    if (libraryId !== null) return swapFor(libraryPath(libraryId))
    if (closeBy === null) return swapFor(HOME.to)
    return void navigate(-closeBy)
  }, [closeBy, libraryId, navigate, swapFor])
  const goBack = useCallback(() => {
    if (canGoBack) void navigate(-1)
    else openAll()
  }, [canGoBack, navigate, openAll])
  useKeyShortcut({ key: STUDIO_KEYS.back, onPress: goBack })
  return { openAll, close }
}

type UseStudioStepsProps = { neighbours: StudioNeighbours | null; libraryId: number | null }

/**
 * Steps to the studio before or after, by the left and right arrow keys or as the caller
 * asks. A step replaces the page rather than stacking another, so Back leaves the studios in one.
 */
export const useStudioSteps = ({ neighbours, libraryId }: UseStudioStepsProps) => {
  const navigate = useNavigate()
  const { state } = useLocation()
  const step = useCallback(
    (way: Step) => {
      if (neighbours === null) return
      const { key } = way === STEPS.next ? neighbours.next : neighbours.previous
      void navigate(studioPath({ studioKey: key, libraryId }), { replace: true, state })
    },
    [libraryId, navigate, neighbours, state],
  )
  const stepBack = useCallback(() => step(STEPS.previous), [step])
  const stepOn = useCallback(() => step(STEPS.next), [step])
  const isEnabled = neighbours !== null
  useKeyShortcut({ key: STUDIO_KEYS.previous, onPress: stepBack, isEnabled })
  useKeyShortcut({ key: STUDIO_KEYS.next, onPress: stepOn, isEnabled })
  return step
}
