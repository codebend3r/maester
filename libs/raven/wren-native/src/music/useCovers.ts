import { cookieJar } from '@raven/native'
import { serverHeadersFor } from '@raven/native/headless'
import { type Pictures, picturesFor } from '@raven/wren-data'

import { useWrenAccount } from '@/session'
import type { WrenSession } from '@/useWren'

// A cover to draw: where it is, and the headers its request carries.
export type Cover = { uri: string; headers: Record<string, string> }

const useServerHeaders = serverHeadersFor({ session: useWrenAccount, jar: cookieJar })

type UseCoversProps = Pick<WrenSession, 'server' | 'api'>

/**
 * The active server's pictures, each with the server's cookies and the account's token on its
 * request: an album's cover, a track's (its album's), one of an artist's backgrounds and an
 * artist's photo. None has one until the jar has first answered, so no picture is asked for
 * twice, and an artist with no photo yet never builds an address.
 */
export const useCovers = ({ server, api }: UseCoversProps): Covers => {
  const headersFor = useServerHeaders({ server })
  return picturesFor({
    api,
    pictureAt: (uri): Cover | null =>
      headersFor === null ? null : { uri, headers: headersFor(uri) },
  })
}

// The active server's pictures, as `useCovers` hands them out.
export type Covers = Pictures<Cover>

export type CoverOf = Covers['coverOf']

export type ArtistPhotoOf = Covers['artistPhotoOf']
