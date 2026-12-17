import type { AlbumSummary, Artist, Track } from '@raven/core'

import type { WrenClient } from '@/client'

type CoverOfProps = Pick<AlbumSummary, 'coverVersion'> & { albumId: number }

type TrackCoverOfProps = Pick<Track, 'albumId' | 'album'>

type ArtistPhotoOfProps = Pick<Artist, 'id' | 'photoVersion'>

type ArtistBackgroundOfProps = { artistId: number; key: string }

type CoverOptionOfProps = { albumId: number; key: string }

type PicturesForProps<Picture> = Pick<WrenClient, 'api'> & {
  // A picture as the app draws it from its address; null while it cannot be asked for yet.
  pictureAt: (address: string) => Picture | null
}

/**
 * Raven's pictures, as each app draws them: an album's cover, the same at its large width for
 * the album's own page, a track's (its album's), one of the covers an owner picks an album's
 * from, one of an artist's backgrounds, and an artist's photo, each null while the server has
 * none.
 */
export const picturesFor = <Picture>({ api, pictureAt }: PicturesForProps<Picture>) => {
  const atAddress = (address: string | null): Picture | null =>
    address === null ? null : pictureAt(address)
  const coverOf = ({ albumId, coverVersion }: CoverOfProps): Picture | null =>
    atAddress(api.albumCoverUrl({ albumId, coverVersion }))
  return {
    coverOf,
    // A server too old to scale the large width refuses it, so it is drawn with `coverOf` behind it.
    largeCoverOf: ({ albumId, coverVersion }: CoverOfProps): Picture | null =>
      atAddress(api.albumCoverUrl({ albumId, coverVersion, isLarge: true })),
    coverOptionOf: ({ albumId, key }: CoverOptionOfProps): Picture | null =>
      atAddress(api.albumCoverOptionUrl({ albumId, key })),
    trackCoverOf: (track: TrackCoverOfProps): Picture | null =>
      coverOf({ albumId: track.albumId, coverVersion: track.album.coverVersion }),
    artistBackgroundOf: ({ artistId, key }: ArtistBackgroundOfProps): Picture | null =>
      atAddress(api.artistBackgroundUrl({ artistId, key })),
    // An artist with no photo yet never builds an address.
    artistPhotoOf: ({ id, photoVersion }: ArtistPhotoOfProps): Picture | null =>
      photoVersion === null ? null : atAddress(api.artistPhotoUrl({ artistId: id, photoVersion })),
  }
}

// An app's pictures, as `picturesFor` makes them.
export type Pictures<Picture> = ReturnType<typeof picturesFor<Picture>>
