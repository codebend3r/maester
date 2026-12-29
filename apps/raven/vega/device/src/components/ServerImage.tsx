import { settle } from '@raven/native/account'
import { useMemo } from 'react'
import { Image, type ImageProps } from 'react-native'

import { useAccountSession } from '@/account/session'
import { pictureSourceOf } from '@/server/pictureSource'
import { RAVEN_SERVER } from '@/server/ravenServer'

type ServerImageProps = Omit<ImageProps, 'source' | 'onError'> & {
  uri: string
  // The server has no such picture, or would not send it.
  onError?: () => void
}

/**
 * A picture the server holds, asked for as the signed-in account. One refused because the
 * account's token ran out renews it instead of failing, and the new token asks again.
 */
export const ServerImage = ({ uri, onError, ...image }: ServerImageProps) => {
  const session = useAccountSession((state) => state.session)
  const accessToken = session?.accessToken ?? null
  const source = useMemo(
    () => pictureSourceOf({ uri, server: RAVEN_SERVER, accessToken }),
    [uri, accessToken],
  )
  const fail = () => {
    if (session === null || session.expiresAt > Date.now()) {
      onError?.()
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
