import { AUTH_HEADERS, AUTH_SCHEME } from '@raven/core'
import { type AppServer, isServerApi } from '@raven/native/account'

type PictureSourceOfProps = {
  uri: string
  // The one server whose API the account's token goes to.
  server: AppServer
  accessToken: string | null
}

type PictureSource = { uri: string; headers?: Record<string, string> }

// A picture's address with the account's token beside it, which the server asks for on its own API.
export const pictureSourceOf = ({
  uri,
  server,
  accessToken,
}: PictureSourceOfProps): PictureSource =>
  accessToken === null || !isServerApi({ server, address: uri })
    ? { uri }
    : { uri, headers: { [AUTH_HEADERS.authorization]: `${AUTH_SCHEME} ${accessToken}` } }
