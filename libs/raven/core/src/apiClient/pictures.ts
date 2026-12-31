import type { Transport } from '@/apiClient/transport'
import {
  ALBUM_COVER_LARGE_WIDTH,
  ALBUM_COVER_WIDTHS,
  CDN_ALBUM_COVER_WIDTHS,
  CDN_BACKDROP_WIDTHS,
  CDN_LARGE_POSTER_WIDTHS,
  CDN_STILL_WIDTHS,
  type ChoosableImageKind,
  IMAGE_SOURCES,
  type ImageOption,
  ITEM_IMAGE_KINDS,
  ITEM_IMAGE_LARGE_WIDTHS,
  ITEM_IMAGE_OWN_WIDTHS,
  ITEM_IMAGE_WIDTHS,
  ITEM_QUERY_PARAMS,
  type ItemImageKind,
  LIBRARY_BACKDROP_TYPES,
  type LibraryBackdrop,
  type MediaItem,
  PICTURE_PARAMS,
  PICTURE_PATHS,
  IMAGE_CACHE_PATH,
  PICTURE_VERSION_PARAM,
  PICTURE_WIDTH_PARAM,
  POSTER_OWN_WIDTH,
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

type VideoFrameUrlProps = { id: number; version: string; index: number }

// The server's path of one of a video's small frames, of the file `version` names, so it can be cached for good.
const videoFramePath = ({ id, version, index }: VideoFrameUrlProps): string =>
  `${pathFor({ path: ROUTES.videoFrame.path, params: { id, index } })}?${toQueryString({ [PICTURE_VERSION_PARAM]: version })}`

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

// The pictures listed at several widths; a logo comes at one, since its own shape sizes it.
type ScaledImageKind = Exclude<ItemImageKind, typeof ITEM_IMAGE_KINDS.logo>

type ItemImageSrcSetProps = { id: number; kind: ScaledImageKind; version: string | null }

type LogoUrlProps = { id: number; version: string | null }

// The widths each picture is asked of an image CDN at.
const CDN_IMAGE_WIDTHS = {
  [ITEM_IMAGE_KINDS.poster]: CDN_LARGE_POSTER_WIDTHS,
  [ITEM_IMAGE_KINDS.backdrop]: CDN_BACKDROP_WIDTHS,
  [ITEM_IMAGE_KINDS.still]: CDN_STILL_WIDTHS,
} as const satisfies Record<ScaledImageKind, readonly number[]>

// What Netlify's image CDN calls the picture to read, the width to narrow it to and how much of it to keep.
const CDN_PARAMS = { source: 'url', width: 'w', quality: 'q' } as const

// How little an image CDN may squeeze a logo, whose hard edges show the marks its usual 75 leaves.
const LOGO_QUALITY = 90

type CachedPicturePathProps = { kind: ItemImageKind; path: string }

// The server's path of TMDB's picture at `path`, in its image cache, so no client talks to TMDB.
const cachedPicturePath = ({ kind, path }: CachedPicturePathProps): string =>
  `${IMAGE_CACHE_PATH}/${kind}${path}`

type SrcSetOfProps = { widths: readonly number[]; at: (width: number) => string }

// An `img`'s `srcset` of the picture `at` gives the address of at each of `widths`.
const srcSetOf = ({ widths, at }: SrcSetOfProps): string =>
  widths.map((width) => `${at(width)} ${width}w`).join(', ')

// A picture that comes at several widths: `own` when none is asked, and up to `large`.
type ScaledPicture = { path: string; own: number; large: number }

// An item's picture as one that comes at several widths.
const scaledItemPicture = (picture: ItemPicturePathProps): ScaledPicture => ({
  path: itemPicturePath(picture),
  own: ITEM_IMAGE_OWN_WIDTHS[picture.kind],
  large: ITEM_IMAGE_LARGE_WIDTHS[picture.kind],
})

const widthQuery = (width: number): string =>
  toQueryString({ [PICTURE_WIDTH_PARAM]: String(width) })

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

type AlbumCoverSrcSetProps = Omit<AlbumCoverUrlProps, 'isLarge'>

type ScaledAlbumCoverProps = { albumId: number; coverVersion: string }

// An album's cover at its capability address, which changes with `coverVersion`.
const scaledAlbumCover = ({ albumId, coverVersion }: ScaledAlbumCoverProps): ScaledPicture => ({
  path: fillPath({
    path: PICTURE_PATHS.album,
    params: { [PICTURE_PARAMS.id]: albumId, [PICTURE_PARAMS.version]: coverVersion },
  }),
  own: POSTER_OWN_WIDTH,
  large: ALBUM_COVER_LARGE_WIDTH,
})

type StudioLogoUrlProps = { key: string; version: string }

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
 * them at the edge, else straight from the server, which keeps each picture
 * at the fixed few `ITEM_IMAGE_WIDTHS`. The CDN fetches only the page's own site's
 * `/api`, so while the client talks to another server's origin its pictures
 * come straight from that server.
 */
export const pictureCalls = ({ transport: { url, isOwnSite }, pictureCdn }: PictureCallsProps) => {
  // The CDN pictures go through now: none while the API is another server's.
  const cdn = (): string | null => (isOwnSite() ? pictureCdn : null)

  type ServerPictureAtProps = Omit<ScaledPicture, 'large'> & { width: number }

  // The server's address of a picture at `width`, its own asked with no width so every page shares that address.
  const serverPictureAt = ({ path, own, width }: ServerPictureAtProps): string =>
    width === own ? url(path) : `${url(path)}?${widthQuery(width)}`

  // A capability picture at `path`, at its own width.
  const pictureAt = (path: string): string => {
    const through = cdn()
    return through === null
      ? url(path)
      : `${through}?${toQueryString({ [CDN_PARAMS.source]: url(path) })}`
  }

  type ScaledPictureAtProps = ScaledPicture & {
    width: number
    // How much the CDN keeps of it, out of 100; the CDN's own choice when left out.
    quality?: number
  }

  /**
   * A capability picture at `width`. The CDN only narrows what it reads, so for a width past the
   * picture's own it reads the large one.
   */
  const scaledPictureAt = ({ path, own, large, width, quality }: ScaledPictureAtProps): string => {
    if (width === own) return pictureAt(path)
    const through = cdn()
    if (through === null) return serverPictureAt({ path, own, width })
    return `${through}?${toQueryString({
      [CDN_PARAMS.source]: serverPictureAt({ path, own, width: width > own ? large : own }),
      [CDN_PARAMS.width]: String(width),
      ...(quality !== undefined && { [CDN_PARAMS.quality]: String(quality) }),
    })}`
  }

  type PictureSrcSetProps = ScaledPicture & { widths: readonly number[] }

  // `widths` as an `img`'s `srcset` of the picture.
  const pictureSrcSet = ({ widths, ...picture }: PictureSrcSetProps): string =>
    srcSetOf({ widths, at: (width) => scaledPictureAt({ ...picture, width }) })

  // A video's thumbnail at its server's address.
  const thumbnailAt = (thumbnail: ThumbnailPathProps): string => url(thumbnailPath(thumbnail))

  const itemImageAt = (picture: ItemPicturePathProps): string => pictureAt(itemPicturePath(picture))

  // The widths an item's picture is listed at: what the server keeps, or finer through an image CDN.
  const itemImageWidths = (kind: ScaledImageKind): readonly number[] =>
    cdn() === null ? ITEM_IMAGE_WIDTHS[kind] : CDN_IMAGE_WIDTHS[kind]

  // The widths an album's cover is listed at: what the server keeps, or finer through an image CDN.
  const albumCoverWidths = (): readonly number[] =>
    cdn() === null ? ALBUM_COVER_WIDTHS : CDN_ALBUM_COVER_WIDTHS

  type TmdbSourcesProps = CachedPicturePathProps & { kind: ScaledImageKind }

  /**
   * TMDB's picture at `path` at each width the server keeps, its `src` the address with no width.
   * A server too old to keep a width refuses it, so whoever draws one gives way to `src` then.
   */
  const tmdbSources = ({ kind, path }: TmdbSourcesProps): PictureSources => {
    const picture = { path: cachedPicturePath({ kind, path }), own: ITEM_IMAGE_OWN_WIDTHS[kind] }
    return {
      src: url(picture.path),
      srcSet: srcSetOf({
        widths: ITEM_IMAGE_WIDTHS[kind],
        at: (width) => serverPictureAt({ ...picture, width }),
      }),
    }
  }

  return {
    // null until the server has generated one; versioned so it can be cached forever.
    thumbnailUrl: (media: MediaItem): string | null =>
      media.thumbnail === THUMBNAIL_STATES.ready
        ? thumbnailAt({ id: media.id, version: media.thumbnailVersion })
        : null,

    // A video's thumbnail by its id and version alone, as a download keeps it with no `MediaItem`.
    thumbnailAt,

    // One of a video's small frames, as a TV's film strip shows them.
    videoFrameUrl: (frame: VideoFrameUrlProps): string => url(videoFramePath(frame)),

    // An item's poster, backdrop or still; null when it has none. Versioned, so cached for good.
    itemImageUrl: ({ id, kind, version }: ItemImageUrlProps): string | null =>
      version == null ? null : itemImageAt({ id, kind, version }),

    /**
     * An item's poster, backdrop or still at every width it comes in, for an `img`'s `srcset`;
     * null when it has none. Its own width is `itemImageUrl`'s URL, so both share one download.
     */
    itemImageSrcSet: ({ id, kind, version }: ItemImageSrcSetProps): string | null =>
      version == null
        ? null
        : pictureSrcSet({
            ...scaledItemPicture({ id, kind, version }),
            widths: itemImageWidths(kind),
          }),

    /**
     * A movie's or show's logo at its large width, the one address for every place that draws it,
     * so they share one download; null when it has none. It has no `srcset`: a logo is laid out by
     * its own size, which a `srcset`'s widths would misstate for one narrower than they say.
     */
    logoUrl: ({ id, version }: LogoUrlProps): string | null =>
      version == null
        ? null
        : scaledPictureAt({
            ...scaledItemPicture({ id, kind: ITEM_IMAGE_KINDS.logo, version }),
            width: ITEM_IMAGE_LARGE_WIDTHS.logo,
            quality: LOGO_QUALITY,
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
        : pictureAt(
            fillPath({
              path: PICTURE_PATHS.photo,
              params: { [PICTURE_PARAMS.id]: personId, [PICTURE_PARAMS.version]: photoVersion },
            }),
          ),

    // A studio's logo, on a clear ground; versioned, so cached for good.
    studioLogoUrl: ({ key, version }: StudioLogoUrlProps): string =>
      pictureAt(
        fillPath({
          path: PICTURE_PATHS.studio,
          params: { [PICTURE_PARAMS.key]: key, [PICTURE_PARAMS.version]: version },
        }),
      ),

    // An artist's Wikimedia Commons photo; null while none has been found.
    artistPhotoUrl: ({ artistId, photoVersion }: ArtistPhotoUrlProps): string | null =>
      photoVersion == null
        ? null
        : pictureAt(
            fillPath({
              path: PICTURE_PATHS.artist,
              params: { [PICTURE_PARAMS.id]: artistId, [PICTURE_PARAMS.version]: photoVersion },
            }),
          ),

    // One option for an artist's background, by its key.
    artistBackgroundUrl: ({ artistId, key }: ArtistBackgroundUrlProps): string =>
      pictureAt(
        fillPath({
          path: PICTURE_PATHS.artistBackground,
          params: { [PICTURE_PARAMS.id]: artistId, [PICTURE_PARAMS.key]: key },
        }),
      ),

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
      const cover = scaledAlbumCover({ albumId, coverVersion })
      return scaledPictureAt({ ...cover, width: isLarge ? cover.large : cover.own })
    },

    // An album's cover at every width it comes in, for an `img`'s `srcset`; null while it has none.
    albumCoverSrcSet: ({ albumId, coverVersion }: AlbumCoverSrcSetProps): string | null =>
      coverVersion == null
        ? null
        : pictureSrcSet({
            ...scaledAlbumCover({ albumId, coverVersion }),
            widths: albumCoverWidths(),
          }),

    // One option for an album's cover, by its key.
    albumCoverOptionUrl: ({ albumId, key }: AlbumCoverOptionUrlProps): string =>
      pictureAt(
        fillPath({
          path: PICTURE_PATHS.albumCoverOption,
          params: { [PICTURE_PARAMS.id]: albumId, [PICTURE_PARAMS.key]: key },
        }),
      ),

    // A Fix match result's poster, through the server's image cache.
    candidatePosterUrl: (poster: string | null): string | null =>
      poster == null
        ? null
        : url(cachedPicturePath({ kind: ITEM_IMAGE_KINDS.poster, path: poster })),

    // A TMDB poster path through the server's image cache.
    tmdbPosterSources: (path: string): PictureSources =>
      tmdbSources({ kind: ITEM_IMAGE_KINDS.poster, path }),

    // A TMDB backdrop path through the server's image cache.
    tmdbBackdropSources: (path: string): PictureSources =>
      tmdbSources({ kind: ITEM_IMAGE_KINDS.backdrop, path }),

    // A picture Edit images offers, through the server's cache (TMDB's) or scaled (a local one).
    imageOptionUrl: ({ id, kind, option, file }: ImageOptionUrlProps): string => {
      if (option.source !== IMAGE_SOURCES.local)
        return url(cachedPicturePath({ kind, path: option.ref }))
      return url(
        pathWithQuery({
          path: pathFor({ path: ROUTES.localItemImage.path, params: { id, kind } }),
          query: file == null ? {} : { [ITEM_QUERY_PARAMS.file]: String(file) },
        }),
      )
    },
  }
}
