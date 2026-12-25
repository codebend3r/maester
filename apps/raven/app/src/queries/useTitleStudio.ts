import { type ItemDetails, type StudioMark, titleStudio } from '@raven/core'
import { useQuery } from '@tanstack/react-query'

import type { Pictures } from '@/queries/cards'
import type { ItemPage } from '@/queries/itemPage'
import { alsoFromShelfOf } from '@/queries/studioCards'
import type { AppQueries } from '@/queries/useAppQueries'

type UseTitleStudioProps = Pick<Pictures, 'headersFor'> & {
  session: AppQueries
  // The movie or show; null for an episode or a season, whose studio is its show's.
  details: ItemDetails | null
  // The studio whose page the title was opened from; null for none.
  behind: StudioMark['key'] | null
}

export type TitleStudio = {
  // The studio the title's page speaks of; null where none is known.
  studio: StudioMark | null
  // "Also from Netflix", a few more of its titles from every library; null until they are read.
  alsoFrom: ItemPage['alsoFrom']
}

const NO_STUDIO: TitleStudio = { studio: null, alsoFrom: null }

// The studio behind a movie or a show, and a few more of what it made.
export const useTitleStudio = ({
  session: { api, queries },
  details,
  behind,
  headersFor,
}: UseTitleStudioProps): TitleStudio => {
  const studio = details === null ? null : titleStudio({ studios: details.studios, behind })
  const titles = useQuery(queries.studioQuery({ studioKey: studio?.key ?? null, libraryId: null }))
  if (details === null || studio === null) return NO_STUDIO
  return {
    studio,
    alsoFrom:
      titles.data === undefined
        ? null
        : alsoFromShelfOf({ itemId: details.id, titles: titles.data, api, headersFor }),
  }
}
