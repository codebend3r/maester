import { ALBUM_COVER_KINDS, type AlbumCoverKind } from '@raven/core'

type SizeProps = { width: number; height: number }

type OptionLabelProps = { description: string; marks: readonly string[] }

export const ALBUM_COVER_DIALOG_COPY = {
  title: 'Choose cover',
  choose: 'Choose cover',
  gathering: 'Gathering the covers',
  failed: (message: string) => `Could not list the covers: ${message}`,
  none: 'No cover was found for this album, among its files or in the Cover Art Archive.',
  kinds: {
    [ALBUM_COVER_KINDS.folder]: "In the album's folder",
    [ALBUM_COVER_KINDS.embedded]: 'Embedded in the files',
    [ALBUM_COVER_KINDS.release]: 'Cover Art Archive, this release',
    [ALBUM_COVER_KINDS.otherRelease]: 'Cover Art Archive, another release',
  } as const satisfies Record<AlbumCoverKind, string>,
  size: ({ width, height }: SizeProps) => `${width} by ${height} pixels`,
  unknownSize: 'Size unknown',
  current: 'Current cover',
  best: 'Best automatic cover',
  passedOver: 'Passed over: something is on the artwork',
  optionLabel: ({ description, marks }: OptionLabelProps) => [description, ...marks].join('. '),
  backToBest: 'Use the best automatic cover',
  chosenHint:
    'This cover was chosen by hand, so no scan or rematch replaces it. Pick another, or go back to the best automatic cover.',
  automaticHint:
    'The automatic pick is the biggest cover with nothing on the artwork. A cover you pick here stays through every scan and rematch.',
  couldNotChange: (message: string) => `Could not change the cover: ${message}`,
} as const
