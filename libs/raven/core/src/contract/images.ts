import {
  type Infer,
  isBoolean,
  isNumber,
  isString,
  listOf,
  nullable,
  object,
  oneOf,
  optional,
  union,
  literal,
} from '@/schema'

// A logo is the title drawn as art, on a clear ground, for a movie's or show's page.
export const ITEM_IMAGE_KINDS = {
  poster: 'poster',
  backdrop: 'backdrop',
  still: 'still',
  logo: 'logo',
} as const

export const isItemImageKind = oneOf(Object.values(ITEM_IMAGE_KINDS))

// The pictures an item can have.
export type ItemImageKind = Infer<typeof isItemImageKind>

/**
 * A poster's own width: what it is served at when no width is asked for, and
 * the widest it comes in. `posterSrcSet` lists it at the URL with no width,
 * and the server keeps a poster at it by default, so both read it here.
 */
export const POSTER_OWN_WIDTH = 500

/**
 * The widths a poster comes in, narrowest first, so a card fetches one no
 * wider than it shows. A fixed few, never any number, so the server's cache
 * holds at most these.
 */
export const isPosterWidth = oneOf([185, 342, POSTER_OWN_WIDTH])

export type PosterWidth = Infer<typeof isPosterWidth>

export const POSTER_WIDTHS = isPosterWidth.values

// A backdrop's own width: what it is served at when no width is asked for.
export const BACKDROP_OWN_WIDTH = 1280

// The width each picture is served at when none is asked for: a still's is an episode's card's, a logo's a phone's or a TV's.
export const ITEM_IMAGE_OWN_WIDTHS = {
  [ITEM_IMAGE_KINDS.poster]: POSTER_OWN_WIDTH,
  [ITEM_IMAGE_KINDS.backdrop]: BACKDROP_OWN_WIDTH,
  [ITEM_IMAGE_KINDS.still]: 300,
  [ITEM_IMAGE_KINDS.logo]: 500,
} as const satisfies Record<ItemImageKind, number>

/**
 * The widest each picture comes in, for a page that shows it large or a dense screen. The server
 * serves one narrower than this as it is, never enlarged.
 */
export const ITEM_IMAGE_LARGE_WIDTHS = {
  [ITEM_IMAGE_KINDS.poster]: 780,
  [ITEM_IMAGE_KINDS.backdrop]: 1920,
  [ITEM_IMAGE_KINDS.still]: 1280,
  [ITEM_IMAGE_KINDS.logo]: 1280,
} as const satisfies Record<ItemImageKind, number>

/**
 * The widths the server keeps each picture at, narrowest first. A fixed few, as a poster's are, so
 * its cache holds at most these. Each is one TMDB serves.
 */
export const ITEM_IMAGE_WIDTHS = {
  [ITEM_IMAGE_KINDS.poster]: [...POSTER_WIDTHS, ITEM_IMAGE_LARGE_WIDTHS.poster],
  [ITEM_IMAGE_KINDS.backdrop]: [780, BACKDROP_OWN_WIDTH, ITEM_IMAGE_LARGE_WIDTHS.backdrop],
  [ITEM_IMAGE_KINDS.still]: [ITEM_IMAGE_OWN_WIDTHS.still, ITEM_IMAGE_LARGE_WIDTHS.still],
  [ITEM_IMAGE_KINDS.logo]: [ITEM_IMAGE_OWN_WIDTHS.logo, ITEM_IMAGE_LARGE_WIDTHS.logo],
} as const satisfies Record<ItemImageKind, readonly number[]>

export type ItemImageWidth = (typeof ITEM_IMAGE_WIDTHS)[ItemImageKind][number]

/**
 * The widths a poster is asked of an image CDN at, narrowest first: finer
 * steps than the server keeps, since the CDN resizes at the edge, so each
 * card's poster comes within a step of the width it shows. None is wider
 * than the poster's own.
 */
export const CDN_POSTER_WIDTHS = [120, 160, 200, 240, 280, 320, 380, 440, POSTER_OWN_WIDTH] as const

// The widths a backdrop is asked of an image CDN at, narrowest first, up to its large one.
export const CDN_BACKDROP_WIDTHS = [
  480,
  640,
  800,
  960,
  1120,
  BACKDROP_OWN_WIDTH,
  1600,
  ITEM_IMAGE_LARGE_WIDTHS.backdrop,
] as const

// The widths a poster shown large, as on its title's page, is asked of an image CDN at.
export const CDN_LARGE_POSTER_WIDTHS = [
  ...CDN_POSTER_WIDTHS,
  640,
  ITEM_IMAGE_LARGE_WIDTHS.poster,
] as const

// The widths a still is asked of an image CDN at.
export const CDN_STILL_WIDTHS = [
  ITEM_IMAGE_OWN_WIDTHS.still,
  480,
  640,
  860,
  ITEM_IMAGE_LARGE_WIDTHS.still,
] as const

/**
 * The widest an album's cover comes in: an album's page and Now Playing show it larger than any
 * card, and a cover from the Cover Art Archive's original or a folder's scan has the pixels for it.
 * A cover narrower than this is served as it is, never enlarged.
 */
export const ALBUM_COVER_LARGE_WIDTH = 1000

// The widths an album's cover comes in: a poster's, and the large one. A movie's poster keeps its own.
export const isAlbumCoverWidth = oneOf([...POSTER_WIDTHS, ALBUM_COVER_LARGE_WIDTH])

export type AlbumCoverWidth = Infer<typeof isAlbumCoverWidth>

export const ALBUM_COVER_WIDTHS = isAlbumCoverWidth.values

// The widths a large album cover is asked of an image CDN at, past a poster's, up to the large one.
export const CDN_ALBUM_COVER_WIDTHS = [
  ...CDN_POSTER_WIDTHS,
  640,
  800,
  ALBUM_COVER_LARGE_WIDTH,
] as const

type WidthInProps<Width extends number> = { widths: readonly Width[]; param: unknown }

/**
 * The one of `widths` a query's `w` asks for, written as a picture's address writes it, or null
 * for anything else: another number, or the same one spelled another way.
 */
const widthIn = <Width extends number>({ widths, param }: WidthInProps<Width>): Width | null =>
  widths.find((width) => String(width) === param) ?? null

// The poster width a query's `w` asks for.
export const posterWidthFrom = (param: unknown): PosterWidth | null =>
  widthIn({ widths: POSTER_WIDTHS, param })

type ItemImageWidthFromProps = { kind: ItemImageKind; param: unknown }

// The width of an item's picture of `kind` a query's `w` asks for.
export const itemImageWidthFrom = ({
  kind,
  param,
}: ItemImageWidthFromProps): ItemImageWidth | null =>
  widthIn<ItemImageWidth>({ widths: ITEM_IMAGE_WIDTHS[kind], param })

// The album cover width a query's `w` asks for.
export const albumCoverWidthFrom = (param: unknown): AlbumCoverWidth | null =>
  widthIn({ widths: ALBUM_COVER_WIDTHS, param })

// Where a picture comes from: a file beside the media, or TMDB.
export const IMAGE_SOURCES = { local: 'local', tmdb: 'tmdb' } as const

// One picture a movie or show could show: a file beside the media, or one of TMDB's.
export const isImageOption = object({
  source: oneOf(Object.values(IMAGE_SOURCES)),
  // The file's path for `local`; TMDB's path for `tmdb`, served through `imageOptionUrl`.
  ref: isString,
  width: nullable(isNumber),
  height: nullable(isNumber),
  // ISO 639-1, or null for a picture with no text.
  language: nullable(isString),
  // Whether the item shows this one now.
  current: isBoolean,
})

export type ImageOption = Infer<typeof isImageOption>

// Everything a movie or show could show as its poster, backdrop and logo.
export const isItemImageOptions = object({
  poster: listOf(isImageOption),
  backdrop: listOf(isImageOption),
  // TMDB's PNG logos.
  logo: listOf(isImageOption),
})

export type ItemImageOptions = Infer<typeof isItemImageOptions>

// The pictures Edit images can choose: the ones `ItemImageOptions` offers.
export type ChoosableImageKind = keyof ItemImageOptions

// What Edit images picks: one of TMDB's pictures, or the one beside the media.
export const isImageChoice = union(
  object({ source: literal(IMAGE_SOURCES.tmdb), ref: isString }),
  object({ source: literal(IMAGE_SOURCES.local) }),
)

export type ImageChoice = Infer<typeof isImageChoice>

/**
 * `PUT /api/items/:id/images/:kind`: the picture one library's cards of a
 * title show. Every other library holding it keeps its own. `file`, the id
 * of a file on a split movie's card, chooses that card's poster alone: the
 * server reads the card off the file, and the title's other cards keep theirs.
 */
export const isLibraryImageChoice = object({
  libraryId: isNumber,
  choice: isImageChoice,
  file: optional(isNumber),
})

export type LibraryImageChoice = Infer<typeof isLibraryImageChoice>

/**
 * The query Edit images is asked with: the library whose cards' pictures it
 * chooses, and a file on the split card whose poster it chooses, if any.
 */
export const ITEM_QUERY_PARAMS = { library: 'library', file: 'file' } as const

// Where the server serves TMDB's pictures from its own cache: `${IMAGE_CACHE_PATH}/poster/<tmdb path>`.
export const IMAGE_CACHE_PATH = '/api/images'

// The query parameter a thumbnail's or an avatar's version rides in, so a new one is a new address.
export const PICTURE_VERSION_PARAM = 'v'

// The query parameter that asks for a picture at another of its widths than its own.
export const PICTURE_WIDTH_PARAM = 'w'

export const PICTURE_PARAMS = { id: 'id', kind: 'kind', version: 'version', key: 'key' } as const

/**
 * Pictures by their capability address: the version, keyed with the
 * server's secret, is the permission, so anyone holding the address may
 * fetch it and any cache may keep it.
 */
export const PICTURE_PATHS = {
  item: '/api/pictures/items/:id/:kind/:version',
  photo: '/api/pictures/people/:id/:version',
  artist: '/api/pictures/artists/:id/:version',
  // One option for an artist's background, by its key.
  artistBackground: '/api/pictures/artists/:id/backgrounds/:key',
  album: '/api/pictures/albums/:id/:version',
  // One option for an album's cover, by its key.
  albumCoverOption: '/api/pictures/albums/:id/covers/:key',
  // A studio's logo, by the studio's key.
  studio: '/api/pictures/studios/:key/:version',
} as const
