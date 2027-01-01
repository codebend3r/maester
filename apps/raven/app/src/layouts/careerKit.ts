import type { FilmographyDepartment } from '@raven/core'
import { type ComponentType, useState } from 'react'

import type { ItemLayoutProps } from '@/layouts/itemKit'
import { cardLabelOf } from '@/queries/cards'
import type { Career, CareerFilm, CareerTab } from '@/queries/career'

export type CareerProps = { career: Career; onOpen: ItemLayoutProps['onOpen'] }

// What each view of a career is drawn from: the filmography, and the kind of work its films show.
export type CareerViewProps = CareerProps & {
  tab: FilmographyDepartment
  onTab: (tab: FilmographyDepartment) => void
}

export type CareerView = ComponentType<CareerViewProps>

// A kind of work and how many films it holds, as core's words for its button take them.
export const tabWordsOf = ({ title, cards }: CareerTab) => ({ name: title, count: cards.length })

/**
 * The kind of work the films show: the one the page opened on until another is pressed. Held over
 * both views, so going to the timeline and back keeps it.
 */
export const useCareerTab = ({ opensOn }: Career) => {
  const [tab, onTab] = useState<FilmographyDepartment>(opensOn)
  return { tab, onTab }
}

type CardsOnProps = { career: Career; tab: FilmographyDepartment }

// The films of one kind of work.
export const cardsOn = ({ career, tab }: CardsOnProps): CareerTab['cards'] =>
  career.tabs.find(({ key }) => key === tab)?.cards ?? []

// A film on the timeline as it is read out, with its year and what they did on it, which the page shows beside it: "Night Shift, 1996 · Directed, Requested".
export const filmLabelOf = ({ card }: CareerFilm): string =>
  cardLabelOf({
    card: { ...card, title: [card.title, card.line].filter((part) => part !== null).join(', ') },
  })
