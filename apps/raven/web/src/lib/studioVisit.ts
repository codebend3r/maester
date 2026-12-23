import {
  type Infer,
  type StudioMark,
  isBoolean,
  isNumber,
  isRecord,
  isStudioMark,
  nullable,
  object,
} from '@raven/core'
import { useCanGoBack } from '@raven/ui'
import { useLocation } from 'react-router-dom'

const isStudioVisit = object({
  // Whether the wall of studios is the page right behind, so All studios is a step back to it.
  isFromWall: isBoolean,
  // How many pages back the studios were opened from, which Close returns to; null for none.
  closeBy: nullable(isNumber),
})

// How a studio's page was come to, which every studio stepped to from it keeps.
export type StudioVisit = Infer<typeof isStudioVisit>

// What a link to a studio hands its page.
export type StudioLinkState = { studioVisit: StudioVisit }

// The visit a studio's page was handed, or null for one opened straight from its address.
export const studioVisitIn = (state: unknown): StudioVisit | null =>
  isRecord(state) && isStudioVisit(state.studioVisit) ? state.studioVisit : null

// What a title's page hands the studio it opens: Close comes back to the title.
export const VISIT_FROM_TITLE: StudioLinkState = {
  studioVisit: { isFromWall: false, closeBy: 1 },
}

// What the wall hands the studio it opens: Close leaves the wall as well, for the page before it.
export const useVisitFromWall = (): StudioLinkState => {
  const canGoBack = useCanGoBack()
  return { studioVisit: { isFromWall: true, closeBy: canGoBack ? 2 : null } }
}

// What a studio's poster hands the title's page it opens, whose way back then wears the studio's logo.
export type FromStudioState = { fromStudio: StudioMark }

// The studio a title's page was opened from, or null when it was opened from anywhere else.
export const useStudioBehind = (): StudioMark | null => {
  const state: unknown = useLocation().state
  return isRecord(state) && isStudioMark(state.fromStudio) ? state.fromStudio : null
}
