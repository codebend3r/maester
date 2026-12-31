import type { ChoosableImageKind } from '@raven/core'
import type { ReactNode } from 'react'

import { PICTURE_RATIOS } from '@/layouts/backdropFit'
import type { Picture } from '@/queries/cards'

type ImageSizeProps = { width: number; height: number }

type HeadingOfProps = { title: string; year: number | null }

type KindTabProps = { name: string; count: number }

type OptionLabelProps = { kind: string; facts: string }

/**
 * Edit images in the web's words (its `IMAGE_EDITOR_COPY`), with the few the app's own layouts
 * add: the heading's eyebrow, Done, the counts under the tabs and the TV's hint.
 */
export const EDIT_IMAGES_COPY = {
  title: 'Edit images',
  admin: 'Admin',
  done: 'Done',
  kinds: { poster: 'Poster', backdrop: 'Backdrop', logo: 'Logo' },
  // A tab's heading on an iPad and a row's on a TV: "Posters".
  many: (kind: string) => `${kind}s`,
  // "Kestrel Point · 2024", or the title alone for one with no year.
  heading: ({ title, year }: HeadingOfProps) => (year === null ? title : `${title} · ${year}`),
  tmdb: 'TMDB',
  besideFiles: 'Beside the files',
  size: ({ width, height }: ImageSizeProps) => `${width} by ${height}`,
  noText: 'No text',
  separator: ' · ',
  inUse: 'In use',
  // A kind's tab under the thumb: "Poster 12".
  tab: ({ name, count }: KindTabProps) => `${name} ${count}`,
  // Under a kind's name in an iPad's tabs and a TV's rows.
  toChooseCount: (count: number) => `${count} to choose from`,
  // Under the one in use on a phone.
  toChoose: (count: number) => `${count} to choose from. A tap uses it at once.`,
  // Beside a tab's heading on an iPad.
  toChooseWide: (count: number) => `${count} to choose from · a tap uses it at once`,
  noOptions: (kind: string) => `No ${kind}s to choose from.`,
  optionLabel: ({ kind, facts }: OptionLabelProps) => `${kind}: ${facts}`,
  picturesFor: 'Pictures for',
  library: (id: number) => `Library ${id}`,
  ownPictures: 'Each library chooses its own pictures; the others keep the ones they show.',
  cardCover: (title: string) =>
    `Choosing the cover of ${title}. The poster is this card’s alone; the backdrop and logo are the title’s.`,
  couldNotChange: (message: string) => `Could not change the picture: ${message}`,
  asking: 'Asking TMDB for pictures',
  noLibrary: 'No library you can see holds this title, so it has no pictures to choose.',
  hint: 'Left and right: move along · Up and down: Poster, Backdrop, Logo · Select: use this one · Back: done',
} as const

// One picture to choose from: what it looks like, what it is, and the press that uses it.
export type ImageOptionCard = {
  key: string
  picture: Picture
  // Where it comes from, its size and its language: "TMDB · 2000 by 3000 · English".
  facts: string
  // What it is called aloud: "Poster: TMDB · 2000 by 3000 · English".
  label: string
  // Whether the library shows it now: ticked, and pressed to nothing.
  isCurrent: boolean
  onPress: () => void
}

// One kind of picture a title shows, as a tab under the thumb and a row on a TV.
export type ImageKindRow = {
  kind: ChoosableImageKind
  // "Poster", a tab's word.
  name: string
  // "Posters", the heading over its grid or row.
  heading: string
  // The one the library shows now; null when it shows none of those offered.
  inUse: ImageOptionCard | null
  options: readonly ImageOptionCard[]
}

export type EditImagesProps = {
  // "Kestrel Point · 2024".
  subtitle: string
  // The backdrop in use, behind a TV's page; null for none.
  backdrop: Picture | null
  // Each kind the title offers, in the web's order; empty while the options are read.
  rows: readonly ImageKindRow[]
  // The tab shown under the thumb; a TV shows every row.
  chosen: ChoosableImageKind
  onChoose: (kind: ChoosableImageKind) => void
  // The libraries holding the title to choose among, the platform's picker; null with one.
  libraryPicker: ReactNode
  // Lines over the options: whose cover is chosen, why there are none, or the read's failure.
  notes: readonly string[]
  // Whether the options are still read, which shows the loading line.
  isLoading: boolean
  // Whether a choice is on its way, during which no option takes a press.
  isBusy: boolean
  // Why the last choice failed; null for none.
  error: string | null
  onDone: () => void
}

// Edit images, under the thumb or the remote.
export type ImagesKit = { EditImagesLayout: (props: EditImagesProps) => ReactNode }

// Each kind's picture, width over height; a logo's is its plate's, as wide as a backdrop.
export const OPTION_RATIOS = {
  ...PICTURE_RATIOS,
  logo: PICTURE_RATIOS.backdrop,
} as const satisfies Record<ChoosableImageKind, number>

// What the flows find the parts by.
export const EDIT_IMAGES_TEST_IDS = {
  option: 'edit-images-option',
  inUse: 'edit-images-in-use',
} as const
