import {
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  STUDIOS_COPY,
  STUDIO_ART_KINDS,
  type ItemDetails,
  type ItemImageKind,
  type Studio,
  type StudioArt,
  type StudioMark,
  type StudioTitles,
  alsoFromStudio,
  studioArt,
  studioCounts,
  studioNeighbours,
  studioStrip,
} from '@raven/core'

import {
  CARD_SHAPES,
  type Picture,
  type Pictures,
  type ShelfCard,
  type StudioFace,
  movieCard,
  pictureAt,
  showCard,
} from '@/queries/cards'
import type { ItemPage, ItemShelf } from '@/queries/itemPage'
import { CARD_FACES, type GridSection } from '@/queries/libraryGrid'
import { ROUTE_TARGETS } from '@/routes'

type StudioFaceOfProps = Pictures & { studio: StudioMark }

// A studio's logo, asked for as every picture is, with its name and its colour.
export const studioFaceOf = ({ studio, api, headersFor }: StudioFaceOfProps): StudioFace => {
  const { key, name, tint, logo } = studio
  const picture =
    logo === null
      ? null
      : pictureAt({ uri: api.studioLogoUrl({ key, version: logo.version }), headersFor })
  return {
    name,
    tint,
    logo: logo === null || picture === null ? null : { picture, aspect: logo.aspect },
  }
}

const SECTION_KEYS = { studios: 'studios' } as const

type StudioCardProps = Pictures & { studio: Studio; libraryId: number | null }

// A studio as a tile of the wall: its logo on its colour over what it holds, opening its page.
const studioCard = ({ studio, libraryId, ...pictures }: StudioCardProps): ShelfCard => ({
  key: `studio:${studio.key}`,
  title: studio.name,
  line: studioCounts(studio),
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0,
  studio: studioFaceOf({ studio, ...pictures }),
  subject: null,
  check: null,
  target: { kind: ROUTE_TARGETS.studio, studioKey: studio.key, libraryId },
})

type StudioSectionsOfProps = Pictures & {
  // The studios to show, searched and in order already.
  studios: readonly Studio[]
  // The library whose titles each is counted by, and opens on; null for every library.
  libraryId: number | null
}

// The wall of studios as one run of tiles; none at all with no studio to show.
export const studioSectionsOf = ({ studios, ...cards }: StudioSectionsOfProps): GridSection[] =>
  studios.length === 0
    ? []
    : [
        {
          key: SECTION_KEYS.studios,
          title: null,
          count: null,
          shape: CARD_SHAPES.wide,
          faces: CARD_FACES.studios,
          cards: studios.map((studio) => studioCard({ studio, ...cards })),
        },
      ]

type FromStudioProps = { card: ShelfCard; studioKey: Studio['key'] }

// A card on a studio's page, whose title's page then leads back to the studio.
const fromStudio = ({ card, studioKey }: FromStudioProps): ShelfCard =>
  card.target.kind === ROUTE_TARGETS.item
    ? { ...card, target: { ...card.target, studioKey } }
    : card

// The pictures behind a studio's logo, side by side, as `studioArt` picks them; none while its titles are read.
export type StudioBehind = { kind: StudioArt['kind']; pictures: Picture[] }

const NOTHING_BEHIND: StudioBehind = { kind: STUDIO_ART_KINDS.posters, pictures: [] }

const ART_IMAGES = {
  [STUDIO_ART_KINDS.backdrop]: ITEM_IMAGE_KINDS.backdrop,
  [STUDIO_ART_KINDS.posters]: ITEM_IMAGE_KINDS.poster,
} as const satisfies Record<StudioArt['kind'], ItemImageKind>

type StudioTitlesProps = Pictures & { titles: StudioTitles }

const studioBehindOf = ({ titles, api, headersFor }: StudioTitlesProps): StudioBehind => {
  const { kind, pictures } = studioArt(titles)
  return {
    kind,
    pictures: pictures.flatMap(
      ({ id, version }) =>
        pictureAt({
          uri: api.itemImageUrl({ id, kind: ART_IMAGES[kind], version }),
          headersFor,
        }) ?? [],
    ),
  }
}

// A studio's titles under their own headings, each with how many there are ("38 shows"), a card opening its page.
export type StudioShelf = ItemShelf & { count: string }

// Its shows, then its movies, the newest first as the server sends them; a kind it has none of is left out.
const studioShelvesOf = ({ titles, ...pictures }: StudioTitlesProps): StudioShelf[] => {
  const studioKey = titles.studio.key
  const shelves = [
    {
      key: ITEM_TYPES.show,
      title: STUDIOS_COPY.shows,
      count: STUDIOS_COPY.showCount(titles.shows.length),
      cards: titles.shows.map((entry) => showCard({ entry, ...pictures })),
    },
    {
      key: ITEM_TYPES.movie,
      title: STUDIOS_COPY.movies,
      count: STUDIOS_COPY.movieCount(titles.movies.length),
      cards: titles.movies.map((media) => movieCard({ media, ...pictures })),
    },
  ]
  return shelves
    .filter(({ cards }) => cards.length > 0)
    .map((shelf) => ({
      ...shelf,
      cards: shelf.cards.map((card) => fromStudio({ card, studioKey })),
    }))
}

const ALSO_FROM_KEY = 'alsoFrom'

type AlsoFromShelfOfProps = StudioTitlesProps & { itemId: ItemDetails['id'] }

// "Also from Netflix": a few more of a studio's titles, the page's own left out; null when it has no other.
export const alsoFromShelfOf = ({
  itemId,
  titles,
  ...pictures
}: AlsoFromShelfOfProps): ItemPage['alsoFrom'] => {
  const others = alsoFromStudio({ titles, itemId })
  const cards = [
    ...others.shows.map((entry) => showCard({ entry, ...pictures })),
    ...others.movies.map((media) => movieCard({ media, ...pictures })),
  ]
  return cards.length === 0
    ? null
    : { key: ALSO_FROM_KEY, title: STUDIOS_COPY.alsoFrom(titles.studio.name), cards }
}

// A studio one step from another, as the button to it draws it.
export type StudioStepFace = { studioKey: Studio['key']; face: StudioFace }

// A studio in the row of them at the foot of one's page, and whether it is the page's own.
export type StudioStripFace = StudioStepFace & { isOpen: boolean }

// A studio as its page draws it, before its titles are read as after.
export type StudioPane = {
  studioKey: Studio['key']
  face: StudioFace
  // What it holds: "38 shows and 14 movies".
  counts: string
  behind: StudioBehind
  // Its titles; none while they are read.
  shelves: StudioShelf[]
  // The studios before and after it; null for the only one there is.
  steps: { previous: StudioStepFace; next: StudioStepFace } | null
  // The studios to go straight to, itself among them; none for the only one there is.
  strip: StudioStripFace[]
}

type StepsOfProps = Pictures & { studios: readonly Studio[]; studioKey: Studio['key'] }

const stepsOf = ({ studios, studioKey, ...pictures }: StepsOfProps): StudioPane['steps'] => {
  const neighbours = studioNeighbours({ studios, studioKey })
  if (neighbours === null) return null
  const { previous, next } = neighbours
  return {
    previous: { studioKey: previous.key, face: studioFaceOf({ studio: previous, ...pictures }) },
    next: { studioKey: next.key, face: studioFaceOf({ studio: next, ...pictures }) },
  }
}

const stripOf = ({ studios, studioKey, ...pictures }: StepsOfProps): StudioStripFace[] =>
  studioStrip({ studios, studioKey }).map((studio) => ({
    studioKey: studio.key,
    face: studioFaceOf({ studio, ...pictures }),
    isOpen: studio.key === studioKey,
  }))

type StudioPaneOfProps = Pictures & {
  studio: Studio
  titles: StudioTitles | null
  // Every studio of the wall it came from, in the wall's order.
  studios: readonly Studio[]
}

// The wall already knows a studio's logo, colour and counts, so they show at once and the art and the titles follow.
export const studioPaneOf = ({
  studio,
  titles,
  studios,
  ...pictures
}: StudioPaneOfProps): StudioPane => {
  const wall = { studios, studioKey: studio.key, ...pictures }
  const steps = stepsOf(wall)
  return {
    studioKey: studio.key,
    face: studioFaceOf({ studio, ...pictures }),
    counts: studioCounts(studio),
    behind: titles === null ? NOTHING_BEHIND : studioBehindOf({ titles, ...pictures }),
    shelves: titles === null ? [] : studioShelvesOf({ titles, ...pictures }),
    steps,
    strip: steps === null ? [] : stripOf(wall),
  }
}
