import {
  REQUESTS_COPY,
  type UpcomingTitle,
  requestOf,
  shownStatusOf,
  upcomingNotesOf,
} from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { POSTER_SIZES } from '@/lib/posters'
import { requestHoldingQuery, requestsQuery } from '@/lib/queries'
import { comingSoonTitlePath } from '@/lib/appPaths'
import { TitleCard } from '@/pages/ComingSoonPage/TitleCard'

type UpcomingCardProps = {
  title: UpcomingTitle
  // Whether the card says if it is a movie or a show, as it does among both.
  isKindShown: boolean
}

/**
 * A title out lately or still to come, as a library's poster card: its
 * poster, its name, the day it comes out, its Metascore once it has one,
 * and where its request stands once someone made one.
 * A title requested through raven, or that its Sonarr or Radarr holds
 * already, wears a green check in the poster's corner. It opens the title's
 * own page, where it can be requested.
 */
export const UpcomingCard = ({ title, isKindShown }: UpcomingCardProps) => {
  const { data: list } = useQuery(requestsQuery)
  const request = requestOf({ list, ask: title })
  // A card reads its holding once; the title's own page keeps it fresh.
  const { data: holding } = useQuery({ ...requestHoldingQuery(title), refetchInterval: false })
  const status = request === null ? null : shownStatusOf(request)
  return (
    <TitleCard
      to={comingSoonTitlePath(title)}
      name={title.title}
      poster={title.poster}
      sizes={POSTER_SIZES.row}
      released={title.released}
      notes={upcomingNotesOf({ title, isKindShown })}
      standing={
        status === null ? null : { label: REQUESTS_COPY.statuses[status].label, tone: status }
      }
      isRequested={request !== null || (holding?.status ?? null) !== null}
    />
  )
}
