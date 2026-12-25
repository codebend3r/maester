import { STUDIOS_COPY, STEPS, type Step } from '@raven/core'
import type { IconName } from '@raven/ui/iconDrawings'
import type { ReactNode } from 'react'

import type { PageNotice } from '@/layouts/loadingKit'
import type { ShelfCard } from '@/queries/cards'
import type { StudioPane, StudioShelf } from '@/queries/studioCards'
import { APP_ICONS } from '@/theme/icons'

// The studios either side of the one shown, in the order the wall is in, the ends leading round to each other, for a finger to swipe into view.
type StudioPanes = { previous: StudioPane; next: StudioPane }

// Play something: drawn while the titles are still read, so it takes a TV's opening focus and nothing moves as they arrive.
export type StudioPlay = { isWaiting: boolean; onPress: () => void }

export type StudioLayoutProps = {
  studio: StudioPane
  // Null for the only studio there is, or before the wall is read.
  neighbours: StudioPanes | null
  // Null where none of its titles can be played.
  play: StudioPlay | null
  // In place of its titles: the loading mark while they are read, or a line when they could not be.
  notice: PageNotice | null
  onOpen: (card: ShelfCard) => void
  // Shows another studio in this one's place.
  onChange: (studioKey: StudioPane['studioKey']) => void
  // Back to the wall of studios.
  onAll: () => void
  // Off the studios, to the page they were opened from.
  onClose: () => void
}

// A studio's page, which each platform lays out and drives its own way.
export type StudioKit = { StudioLayout: (props: StudioLayoutProps) => ReactNode }

// What a row of the page's list holds: the name of a run of titles, or a line of them.
export const STUDIO_ROWS = { heading: 'heading', cards: 'cards' } as const

export type StudioRow =
  | { kind: typeof STUDIO_ROWS.heading; key: string; title: string; count: string }
  | { kind: typeof STUDIO_ROWS.cards; key: string; cards: ShelfCard[] }

type StudioRowsOfProps = { shelves: readonly StudioShelf[]; columns: number }

// A studio's titles as a list's rows, `columns` across, so only the rows near the screen are drawn.
export const studioRowsOf = ({ shelves, columns }: StudioRowsOfProps): StudioRow[] =>
  shelves.flatMap(({ key, title, count, cards }) => [
    { kind: STUDIO_ROWS.heading, key, title, count },
    ...Array.from({ length: Math.ceil(cards.length / columns) }, (_, at) => ({
      kind: STUDIO_ROWS.cards,
      key: `${key}:${at}`,
      cards: cards.slice(at * columns, (at + 1) * columns),
    })),
  ])

type StepLook = {
  labelOf: (name: string) => string
  before: IconName | null
  after: IconName | null
}

// What each way of stepping is called aloud, and whether its arrow leads the logo or follows it.
export const STEP_LOOKS = {
  [STEPS.previous]: { labelOf: STUDIOS_COPY.previous, before: APP_ICONS.back, after: null },
  [STEPS.next]: { labelOf: STUDIOS_COPY.next, before: null, after: APP_ICONS.next },
} as const satisfies Record<Step, StepLook>

// How far a finger carries the page before it lets go into the next studio, in points.
const SWIPE_PAST = 70

// The step a drag of `dx` lets go into; null for one too short, which springs back.
export const swipedTo = (dx: number): Step | null => {
  if (Math.abs(dx) < SWIPE_PAST) return null
  return dx < 0 ? STEPS.next : STEPS.previous
}
