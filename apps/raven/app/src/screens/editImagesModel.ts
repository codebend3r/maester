import {
  CHOOSABLE_KINDS_OF,
  type ChoosableImageKind,
  IMAGE_SOURCES,
  type ImageOption,
  type ItemDetails,
  type ItemImageOptions,
  LANGUAGE_FALLBACKS,
  cardTitle,
  isPictureItemType,
  languageName,
} from '@raven/core'

import { EDIT_IMAGES_COPY, type ImageKindRow, type ImageOptionCard } from '@/layouts/imagesKit'
import type { Picture } from '@/queries/cards'

/**
 * What Edit images shows, worked out from the item and its options alone, as the web's
 * `ImageEditor` works it out: which libraries choose, which one it starts on, whose cover it
 * chooses, and each kind's options with their facts.
 */

// What an option is, for its caption: where it comes from, its size and, for TMDB's, its language.
export const optionFactsOf = (option: ImageOption): string => {
  const isLocal = option.source === IMAGE_SOURCES.local
  const size =
    option.width === null || option.height === null
      ? null
      : EDIT_IMAGES_COPY.size({ width: option.width, height: option.height })
  const language = isLocal
    ? null
    : (languageName({ tag: option.language, fallback: LANGUAGE_FALLBACKS.original }) ??
      EDIT_IMAGES_COPY.noText)
  return [isLocal ? EDIT_IMAGES_COPY.besideFiles : EDIT_IMAGES_COPY.tmdb, size, language]
    .filter((part): part is string => part !== null)
    .join(EDIT_IMAGES_COPY.separator)
}

// The kinds of picture a title offers: a movie's and a show's three, a season's poster, an episode's none.
export const choosableKindsOf = (details: ItemDetails): readonly ChoosableImageKind[] =>
  isPictureItemType(details.type) ? CHOOSABLE_KINDS_OF[details.type] : []

// Every library the viewer sees that holds the title, each choosing its own pictures.
export const holdersOf = (details: ItemDetails): readonly number[] =>
  details.libraryPictures.map((pictures) => pictures.libraryId)

type StartingLibraryOfProps = {
  holders: readonly number[]
  // The library the page was opened in; null for none.
  opened: number | null
}

// The library Edit images starts on: the one it was opened in while it holds the title, else the first.
export const startingLibraryOf = ({ holders, opened }: StartingLibraryOfProps): number | null =>
  opened !== null && holders.includes(opened) ? opened : (holders.at(0) ?? null)

type CardFocusOfProps = {
  details: ItemDetails
  // The file the page was opened on; null for none.
  fileId: number | null
  // The library whose pictures are shown.
  libraryId: number
}

// The split card whose cover is chosen: a file on it, which names it to the server, and its title.
export type CardFocus = { file: number; title: string }

/**
 * The card a cover is chosen for: the split card the page was opened on while its library is the
 * one shown, else none, for the title's own pictures.
 */
export const cardFocusOf = ({ details, fileId, libraryId }: CardFocusOfProps): CardFocus | null => {
  const version = details.versions.find((media) => media.id === fileId)
  if (version === undefined || version.card === null || version.libraryId !== libraryId) return null
  return { file: version.id, title: cardTitle(version).title }
}

// One option of one kind: what a picture is drawn for and what a press chooses.
export type OptionPick = { kind: ChoosableImageKind; option: ImageOption }

type KindRowsOfProps = {
  kinds: readonly ChoosableImageKind[]
  options: ItemImageOptions
  pictureOf: (pick: OptionPick) => Picture
  onChoose: (pick: OptionPick) => void
}

// The key an option is known by among its kind's: where it comes from and its path.
const optionKeyOf = (option: ImageOption) => `${option.source}:${option.ref}`

// Each kind's options as the layouts draw them, the one in use among them and picked out first.
export const kindRowsOf = ({
  kinds,
  options,
  pictureOf,
  onChoose,
}: KindRowsOfProps): readonly ImageKindRow[] =>
  kinds.map((kind) => {
    const name = EDIT_IMAGES_COPY.kinds[kind]
    const cards = options[kind].map((option): ImageOptionCard => {
      const facts = optionFactsOf(option)
      return {
        key: optionKeyOf(option),
        picture: pictureOf({ kind, option }),
        facts,
        label: EDIT_IMAGES_COPY.optionLabel({ kind: name, facts }),
        isCurrent: option.current,
        onPress: () => onChoose({ kind, option }),
      }
    })
    return {
      kind,
      name,
      heading: EDIT_IMAGES_COPY.many(name),
      inUse: cards.find((card) => card.isCurrent) ?? null,
      options: cards,
    }
  })
