import { DEVICE_AUDIO_PLATFORM, apiFor } from '@raven/native'

import type { configureDownloads } from '@/downloads/downloadStore'
import { coverHeadersOf } from '@/music/coverHeaders'
import { mediaSourcesFor, useWrenAccount, useActiveServer } from '@raven/wren-native'

type DownloadDevice = Omit<Parameters<typeof configureDownloads>[0], 'storage' | 'disk'>

const serverOf = (serverId: string) =>
  useActiveServer.getState().servers.find(({ id }) => id === serverId)

/**
 * Where downloads come from: a track through the server's media access, its album cover with
 * the server's cookies and the account's token, as `useCovers` asks for it, while Wren holds
 * that server.
 */
export const downloadSources: DownloadDevice = {
  audioPlatform: DEVICE_AUDIO_PLATFORM,
  sourceFrom: (serverId) => {
    const server = serverOf(serverId)
    if (server === undefined) return null
    const api = apiFor({ server, session: useWrenAccount })
    return (ask) => mediaSourcesFor(server).downloadSource({ ask, api })
  },
  coverOf: async ({ serverId, track }) => {
    const server = serverOf(serverId)
    if (server === undefined) return null
    const uri = apiFor({ server, session: useWrenAccount }).albumCoverUrl({
      albumId: track.albumId,
      coverVersion: track.album.coverVersion,
    })
    if (uri === null) return null
    return { uri, headers: await coverHeadersOf({ server, uri }) }
  },
}
