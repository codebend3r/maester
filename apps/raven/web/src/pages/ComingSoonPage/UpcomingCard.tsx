import {
  type UpcomingTitle,
  requestOf,
  shownStatusOf,
  statusStandingOf,
  upcomingNotesOf,
  upcomingRatingsOf,
} from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { CartAction } from '@/components/RequestCart/CartAction'
import { POSTER_SIZES, type PosterSizes } from '@/lib/posters'
import { requestHoldingQuery, requestsQuery } from '@/lib/queries'
import { comingSoonTitlePath } from '@/lib/appPaths'
import { TitleCard } from '@/pages/ComingSoonPage/TitleCard'

type UpcomingCardProps = {
  title: UpcomingTitle
  // Whether the card says if it is a movie or a show, as it does among both.
  isKindShown: boolean
  // The widths its poster is drawn at: a row of Requests' posters unless the page lays it out otherwise.
  sizes?: PosterSizes
}

/**
 * A title out lately or still to come, as a library's poster card: its
 * poster, its name, the day it comes out, its scores once it is out, and
 * where its request stands once someone made one. A title requested through
 * raven, or that its Sonarr or Radarr holds already, wears a green check in
 * the poster's corner; any other has the button that puts it in the viewer's
 * request cart. It opens the title's own page, where it can be requested.
 */
export const UpcomingCard = ({
  title,
  isKindShown,
  sizes = POSTER_SIZES.request,
}: UpcomingCardProps) => {
  const { data: list } = useQuery(requestsQuery)
  const request = requestOf({ list, ask: title })
  // A card reads its holding once; the title's own page keeps it fresh.
  const { data: holding } = useQuery({ ...requestHoldingQuery(title), refetchInterval: false })
  const isRequested = request !== null || (holding?.status ?? null) !== null
  return (
    <TitleCard
      to={comingSoonTitlePath(title)}
      name={title.title}
      poster={title.poster}
      sizes={sizes}
      released={title.released}
      ratings={upcomingRatingsOf(title)}
      notes={upcomingNotesOf({ title, isKindShown })}
      standing={request === null ? null : statusStandingOf(shownStatusOf(request))}
      isRequested={isRequested}
      action={!isRequested && <CartAction title={title} />}
    />
  )
}
