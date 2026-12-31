import { pictureUrlForWidth } from '@raven/core'
import { settle } from '@raven/native/account'
import { useMemo, useState } from 'react'
import { Image, type ImageProps, PixelRatio } from 'react-native'

import { useAccountSession } from '@/account/session'
import { pictureSourceOf } from '@/server/pictureSource'
import { RAVEN_SERVER } from '@/server/ravenServer'

type ServerImageProps = Omit<ImageProps, 'source' | 'onError'> & {
  uri: string
  // How wide it is drawn, in points, so it is asked for with a pixel for each of the screen's.
  drawnWidth: number
  // The server has no such picture, or would not send it.
  onError?: () => void
}

/**
 * A picture the server holds, asked for as the signed-in account. One refused because the
 * account's token ran out renews it instead of failing, and the new token asks again. One whose
 * width a server is too old to keep is asked for as it comes.
 */
export const ServerImage = ({ uri, drawnWidth, onError, ...image }: ServerImageProps) => {
  const session = useAccountSession((state) => state.session)
  const accessToken = session?.accessToken ?? null
  const [refused, setRefused] = useState<string | null>(null)
  const sized = pictureUrlForWidth({
    url: uri,
    width: PixelRatio.getPixelSizeForLayoutSize(drawnWidth),
  })
  const address = sized === refused ? uri : sized
  const source = useMemo(
    () => pictureSourceOf({ uri: address, server: RAVEN_SERVER, accessToken }),
    [address, accessToken],
  )
  const fail = () => {
    if (session === null || session.expiresAt > Date.now()) {
      if (address === uri) onError?.()
      else setRefused(sized)
      return
    }
    void settle({ work: useAccountSession.getState().refresh(), fallback: null }).then(
      (renewed) => {
        if (renewed === null) onError?.()
      },
    )
  }
  return <Image {...image} source={source} onError={fail} />
}
