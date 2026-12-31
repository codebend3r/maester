import {
  ALBUM_COVER_WIDTHS,
  IMAGE_CACHE_PATH,
  ITEM_IMAGE_KINDS,
  ITEM_IMAGE_LARGE_WIDTHS,
  ITEM_IMAGE_OWN_WIDTHS,
  ITEM_IMAGE_WIDTHS,
  PICTURE_PARAMS,
  PICTURE_PATHS,
  PICTURE_WIDTH_PARAM,
  POSTER_OWN_WIDTH,
  type ItemImageKind,
} from '@/contract'
import { fillPath } from '@/query'

// A picture the server keeps at several widths, narrowest first, `own` being the one its address with no width gives.
type ServedPicture = { address: RegExp; widths: readonly number[]; own: number }

// Matches an address that ends in `path`, whatever server it is on and whatever its placeholders hold.
const endingIn = (path: string): RegExp => new RegExp(`${path.replace(/:\w+/g, '[^/?]+')}$`)

type ServedAsProps = { path: string; kind: ItemImageKind }

// The pictures at `path`, served at the widths of an item's picture of `kind`.
const servedAs = ({ path, kind }: ServedAsProps): ServedPicture => ({
  address: endingIn(path),
  widths: ITEM_IMAGE_WIDTHS[kind],
  own: ITEM_IMAGE_OWN_WIDTHS[kind],
})

/**
 * The widths one of TMDB's backdrops is asked at: never under its own, the one the server fetches
 * ahead for Edit images, so a small option there is a file already at hand.
 */
const CACHED_BACKDROP_WIDTHS = [
  ITEM_IMAGE_OWN_WIDTHS[ITEM_IMAGE_KINDS.backdrop],
  ITEM_IMAGE_LARGE_WIDTHS[ITEM_IMAGE_KINDS.backdrop],
] as const

// Every picture that comes at more than one width; any other keeps its address.
const SERVED_PICTURES: readonly ServedPicture[] = [
  ...Object.values(ITEM_IMAGE_KINDS).map((kind) =>
    servedAs({
      path: fillPath({ path: PICTURE_PATHS.item, params: { [PICTURE_PARAMS.kind]: kind } }),
      kind,
    }),
  ),
  servedAs({ path: PICTURE_PATHS.studio, kind: ITEM_IMAGE_KINDS.logo }),
  servedAs({
    path: `${IMAGE_CACHE_PATH}/${ITEM_IMAGE_KINDS.poster}/:file`,
    kind: ITEM_IMAGE_KINDS.poster,
  }),
  {
    ...servedAs({
      path: `${IMAGE_CACHE_PATH}/${ITEM_IMAGE_KINDS.backdrop}/:file`,
      kind: ITEM_IMAGE_KINDS.backdrop,
    }),
    widths: CACHED_BACKDROP_WIDTHS,
  },
  { address: endingIn(PICTURE_PATHS.album), widths: ALBUM_COVER_WIDTHS, own: POSTER_OWN_WIDTH },
]

// The width an address already asks for, at its end.
const ASKED_WIDTH = new RegExp(`\\?${PICTURE_WIDTH_PARAM}=\\d+$`)

type PictureUrlForWidthProps = {
  // The server's own address of a picture, as the API client gives it.
  url: string
  // How many physical pixels wide it is drawn.
  width: number
}

/**
 * The address of the same picture at the least width the server keeps that covers `width` pixels,
 * or its widest where none does, so a client with no `srcset` never enlarges a picture it could
 * have had sharper, nor shrinks one further than it must. A picture that comes at one width, a
 * saved one or one through an image CDN keeps its address.
 */
export const pictureUrlForWidth = ({ url, width }: PictureUrlForWidthProps): string => {
  const address = url.replace(ASKED_WIDTH, '')
  const served = SERVED_PICTURES.find((picture) => picture.address.test(address))
  if (served === undefined) return url
  const asked =
    served.widths.find((candidate) => candidate >= Math.round(width)) ?? Math.max(...served.widths)
  return asked === served.own ? address : `${address}?${PICTURE_WIDTH_PARAM}=${asked}`
}
