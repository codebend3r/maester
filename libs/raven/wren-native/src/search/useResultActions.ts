import type { AlbumSummary, Artist } from '@raven/core'
import { useResultActions as useSharedResultActions } from '@raven/wren-data'
import { useRouter } from 'expo-router'

import { WREN_PAGES, pageHref } from '@/routes'
import type { WrenSession } from '@/useWren'

type UseResultActionsProps = { session: WrenSession; query: string }

/**
 * What opening a result does: an album or an artist opens its page and is remembered among the
 * recent searches; a song plays the songs found from it, remembering the words searched for.
 */
export const useResultActions = ({ session, query }: UseResultActionsProps) => {
  const router = useRouter()
  const { rememberAlbum, rememberArtist, playSongs, playAlbum } = useSharedResultActions({
    session,
    query,
  })
  const openAlbum = (album: AlbumSummary) => {
    rememberAlbum(album)
    router.push(pageHref({ page: WREN_PAGES.album, id: album.id }))
  }
  const openArtist = (artist: Artist) => {
    rememberArtist(artist)
    router.push(pageHref({ page: WREN_PAGES.artist, id: artist.id }))
  }
  return { openAlbum, openArtist, playSongs, playAlbum }
}

export type ResultActions = ReturnType<typeof useResultActions>
