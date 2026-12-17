import type { Transport } from '@/apiClient/transport'
import {
  ALBUM_COVER_LARGE_WIDTH,
  ALBUM_COVER_WIDTHS,
  BACKDROP_OWN_WIDTH,
  CDN_ALBUM_COVER_WIDTHS,
  CDN_BACKDROP_WIDTHS,
  CDN_POSTER_WIDTHS,
  type ChoosableImageKind,
  IMAGE_SOURCES,
  type ImageOption,
  ITEM_IMAGE_KINDS,
  ITEM_QUERY_PARAMS,
  type ItemImageKind,
  LIBRARY_BACKDROP_TYPES,
  type LibraryBackdrop,
  type MediaItem,
  PICTURE_PARAMS,
  PICTURE_PATHS,
  IMAGE_CACHE_PATH,
  PICTURE_VERSION_PARAM,
  POSTER_OWN_WIDTH,
  POSTER_WIDTHS,
  type PosterWidth,
  THUMBNAIL_STATES,
} from '@/contract'
import { fillPath, pathWithQuery, toQueryString } from '@/query'
import { ROUTES, pathFor } from '@/routes'
import type { SagaPicture } from '@/sagas'

type ItemPicturePathProps = {
  id: number
  kind: ItemImageKind
  version: string
}

type ThumbnailPathProps = { id: number; version: number }

// The server's path of a video's thumbnail at `version`, which it changes with, so it can be cached for good.
export const thumbnailPath = ({ id, version }: ThumbnailPathProps): string =>
  `${pathFor({ path: ROUTES.thumbnail.path, params: { id } })}?${toQueryString({ [PICTURE_VERSION_PARAM]: String(version) })}`

/**
 * The capability address of an item's picture of `kind` at `version`,
 * which it changes with, so it can be cached for good, by anyone.
 */
const itemPicturePath = ({ id, kind, version }: ItemPicturePathProps): string =>
  fillPath({
    path: PICTURE_PATHS.item,
    params: {
      [PICTURE_PARAMS.id]: id,
      [PICTURE_PARAMS.kind]: kind,
      [PICTURE_PARAMS.version]: version,
    },
  })

type ItemImageUrlProps = {
  id: number
  kind: ItemImageKind
  version: string | null
}

type PosterSrcSetProps = { id: number; version: string | null }

type BackdropSrcSetProps = { id: number; version: string | null }

type ReviewAvatarUrlProps = {
  reviewId: number
  avatarVersion: string | null
}

type PhotoUrlProps = {
  personId: number
  photoVersion: string | null
}

type ArtistPhotoUrlProps = {
  artistId: number
  photoVersion: string | null
}

type AlbumCoverUrlProps = {
  albumId: number
  coverVersion: string | null
  // Whether the cover is shown large, on an album's page or Now Playing, and so asked for at its large width.
  isLarge?: boolean
}

type AlbumCoverSrcSetProps = AlbumCoverUrlProps

type AlbumCoverPathProps = { albumId: number; coverVersion: string }

// The capability address of an album's cover at `coverVersion`, which it changes with.
const albumCoverPath = ({ albumId, coverVersion }: AlbumCoverPathProps): string =>
  fillPath({
    path: PICTURE_PATHS.album,
    params: { [PICTURE_PARAMS.id]: albumId, [PICTURE_PARAMS.version]: coverVersion },
  })

type ArtistBackgroundUrlProps = { artistId: number; key: string }

type AlbumCoverOptionUrlProps = { albumId: number; key: string }

type ImageOptionUrlProps = {
  id: number
  kind: ChoosableImageKind
  option: ImageOption
  // A file on the split card whose poster is being chosen, whose own local poster is the one offered.
  file?: number
}

// An `img`'s `src` and `srcset`.
type PictureSources = { src: string; srcSet: string }

type PictureCallsProps = {
  transport: Transport
  // The path of an image CDN on the page's own site, or null to fetch pictures from the server.
  pictureCdn: string | null
}

/**
 * The addresses of every picture: capability pictures through the image CDN
 * when there is one, which resizes them to the width asked and re-encodes
 * them at the edge, else straight from the server, which keeps a poster at
 * the fixed few `POSTER_WIDTHS`. The CDN fetches only the page's own site's
 * `/api`, so while the client talks to another server's origin its pictures
 * come straight from that server.
 */
export const pictureCalls = ({ transport: { url, isOwnSite }, pictureCdn }: PictureCallsProps) => {
  type PictureAtProps = { path: string; width?: number }

  // The CDN pictures go through now: none while the API is another server's.
  const cdn = (): string | null => (isOwnSite() ? pictureCdn : null)

  // A capability picture at `path`, narrowed to `width` when one is given.
  const pictureAt = ({ path, width }: PictureAtProps): string => {
    const through = cdn()
    if (through !== null) {
      const query: Record<string, string> =
        width === undefined ? { url: url(path) } : { url: url(path), w: String(width) }
      return `${through}?${toQueryString(query)}`
    }
    return width === undefined ? url(path) : `${url(path)}?${toQueryString({ w: String(width) })}`
  }

  type PictureSrcSetProps = {
    path: string
    widths: readonly number[]
    own: number
  }

  // `widths` as an `img`'s `srcset` of `path`, the widest, the picture's own, asked with no width.
  const pictureSrcSet = ({ path, widths, own }: PictureSrcSetProps): string =>
    widths
      .map((width) => `${pictureAt(width === own ? { path } : { path, width })} ${width}w`)
      .join(', ')

  // A video's thumbnail at its server's address.
  const thumbnailAt = (thumbnail: ThumbnailPathProps): string => url(thumbnailPath(thumbnail))

  const itemImageAt = (picture: ItemPicturePathProps): string =>
    pictureAt({ path: itemPicturePath(picture) })

  const posterWidths = (): readonly number[] => (cdn() === null ? POSTER_WIDTHS : CDN_POSTER_WIDTHS)

  // The widths a large album cover is listed at: what the server keeps, or finer through an image CDN.
  const albumCoverWidths = (): readonly number[] =>
    cdn() === null ? ALBUM_COVER_WIDTHS : CDN_ALBUM_COVER_WIDTHS

  return {
    // null until the server has generated one; versioned so it can be cached forever.
    thumbnailUrl: (media: MediaItem): string | null =>
      media.thumbnail === THUMBNAIL_STATES.ready
        ? thumbnailAt({ id: media.id, version: media.thumbnailVersion })
        : null,

    // A video's thumbnail by its id and version alone, as a download keeps it with no `MediaItem`.
    thumbnailAt,

    // An item's poster, backdrop or still; null when it has none. Versioned, so cached for good.
    itemImageUrl: ({ id, kind, version }: ItemImageUrlProps): string | null =>
      version == null ? null : itemImageAt({ id, kind, version }),

    /**
     * An item's poster at each width it comes in, for an `img`'s `srcset`;
     * null when it has none. The widest is `itemImageUrl`'s own URL, so a
     * card that shows it and the item's page share one download.
     */
    posterSrcSet: ({ id, version }: PosterSrcSetProps): string | null =>
      version == null
        ? null
        : pictureSrcSet({
            path: itemPicturePath({ id, kind: ITEM_IMAGE_KINDS.poster, version }),
            widths: posterWidths(),
            own: POSTER_OWN_WIDTH,
          }),

    // The widths `posterSrcSet` lists now, narrowest first: finer through an image CDN.
    posterWidths,

    /**
     * An item's backdrop at each width an image CDN makes of it, for an
     * `img`'s `srcset` beside `itemImageUrl`'s; null with no CDN, where the
     * server keeps a backdrop at its own width alone, or with no backdrop.
     */
    backdropSrcSet: ({ id, version }: BackdropSrcSetProps): string | null =>
      version == null || cdn() === null
        ? null
        : pictureSrcSet({
            path: itemPicturePath({ id, kind: ITEM_IMAGE_KINDS.backdrop, version }),
            widths: CDN_BACKDROP_WIDTHS,
            own: BACKDROP_OWN_WIDTH,
          }),

    // One of a saga's movies' backdrops; versioned, so cached for good.
    sagaPictureUrl: (picture: SagaPicture): string =>
      itemImageAt({ id: picture.id, kind: ITEM_IMAGE_KINDS.backdrop, version: picture.version }),

    // The picture behind a library's row on the Libraries page; versioned, so cached for good.
    libraryBackdropUrl: (backdrop: LibraryBackdrop): string => {
      switch (backdrop.type) {
        case LIBRARY_BACKDROP_TYPES.item:
          return itemImageAt({
            id: backdrop.id,
            kind: ITEM_IMAGE_KINDS.backdrop,
            version: backdrop.version,
          })
        case LIBRARY_BACKDROP_TYPES.thumbnail:
          return thumbnailAt({ id: backdrop.id, version: backdrop.version })
        default: {
          const unknown: never = backdrop
          return unknown
        }
      }
    },

    // A reviewer's avatar, when TMDB hosts it.
    reviewAvatarUrl: ({ reviewId, avatarVersion }: ReviewAvatarUrlProps): string | null =>
      avatarVersion == null
        ? null
        : url(
            `${pathFor({ path: ROUTES.reviewAvatar.path, params: { id: reviewId } })}?${toQueryString({ [PICTURE_VERSION_PARAM]: avatarVersion })}`,
          ),

    // A person's photo; null when TMDB has none.
    photoUrl: ({ personId, photoVersion }: PhotoUrlProps): string | null =>
      photoVersion == null
        ? null
        : pictureAt({
            path: fillPath({
              path: PICTURE_PATHS.photo,
              params: { [PICTURE_PARAMS.id]: personId, [PICTURE_PARAMS.version]: photoVersion },
            }),
          }),

    // An artist's Wikimedia Commons photo; null while none has been found.
    artistPhotoUrl: ({ artistId, photoVersion }: ArtistPhotoUrlProps): string | null =>
      photoVersion == null
        ? null
        : pictureAt({
            path: fillPath({
              path: PICTURE_PATHS.artist,
              params: { [PICTURE_PARAMS.id]: artistId, [PICTURE_PARAMS.version]: photoVersion },
            }),
          }),

    // One option for an artist's background, by its key.
    artistBackgroundUrl: ({ artistId, key }: ArtistBackgroundUrlProps): string =>
      pictureAt({
        path: fillPath({
          path: PICTURE_PATHS.artistBackground,
          params: { [PICTURE_PARAMS.id]: artistId, [PICTURE_PARAMS.key]: key },
        }),
      }),

    /**
     * An album's cover at its own width, or at its large one for a page that shows it large; null
     * while the album has none. Versioned, so cached for good.
     */
    albumCoverUrl: ({
      albumId,
      coverVersion,
      isLarge = false,
    }: AlbumCoverUrlProps): string | null => {
      if (coverVersion == null) return null
      const path = albumCoverPath({ albumId, coverVersion })
      return isLarge ? pictureAt({ path, width: ALBUM_COVER_LARGE_WIDTH }) : pictureAt({ path })
    },

    /**
     * An album's cover at each width a poster comes in, and up to its large width for a page that
     * shows it large, for an `img`'s `srcset`; null while it has none.
     */
    albumCoverSrcSet: ({
      albumId,
      coverVersion,
      isLarge = false,
    }: AlbumCoverSrcSetProps): string | null => {
      if (coverVersion == null) return null
      return pictureSrcSet({
        path: albumCoverPath({ albumId, coverVersion }),
        widths: isLarge ? albumCoverWidths() : posterWidths(),
        own: POSTER_OWN_WIDTH,
      })
    },

    // One option for an album's cover, by its key.
    albumCoverOptionUrl: ({ albumId, key }: AlbumCoverOptionUrlProps): string =>
      pictureAt({
        path: fillPath({
          path: PICTURE_PATHS.albumCoverOption,
          params: { [PICTURE_PARAMS.id]: albumId, [PICTURE_PARAMS.key]: key },
        }),
      }),

    // A Fix match result's poster, through the server's image cache.
    candidatePosterUrl: (poster: string | null): string | null =>
      poster == null ? null : url(`${IMAGE_CACHE_PATH}/${ITEM_IMAGE_KINDS.poster}${poster}`),

    /**
     * A TMDB poster path at each width the server keeps, for an `img`'s `src`
     * and `srcset`; `src` is the middle width, for a browser with no `srcset`.
     * The widest is the URL with no width, as in `posterSrcSet`, so it is the
     * one `candidatePosterUrl` asks for and the browser keeps one copy.
     */
    tmdbPosterSources: (poster: string): PictureSources => {
      const own = url(`${IMAGE_CACHE_PATH}/${ITEM_IMAGE_KINDS.poster}${poster}`)
      const at = (width: PosterWidth): string =>
        width === POSTER_OWN_WIDTH ? own : `${own}?${toQueryString({ w: String(width) })}`
      return {
        src: at(POSTER_WIDTHS[1]),
        srcSet: POSTER_WIDTHS.map((width) => `${at(width)} ${width}w`).join(', '),
      }
    },

    // A TMDB backdrop path through the server's image cache, so the browser never talks to TMDB.
    tmdbBackdropUrl: (backdrop: string): string =>
      url(`${IMAGE_CACHE_PATH}/${ITEM_IMAGE_KINDS.backdrop}${backdrop}`),

    // A picture Edit images offers, through the server's cache (TMDB's) or scaled (a local one).
    imageOptionUrl: ({ id, kind, option, file }: ImageOptionUrlProps): string => {
      if (option.source !== IMAGE_SOURCES.local)
        return url(`${IMAGE_CACHE_PATH}/${kind}${option.ref}`)
      return url(
        pathWithQuery({
          path: pathFor({ path: ROUTES.localItemImage.path, params: { id, kind } }),
          query: file == null ? {} : { [ITEM_QUERY_PARAMS.file]: String(file) },
        }),
      )
    },
  }
}
