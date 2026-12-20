type NeighbourLabelProps = { direction: string; title: string }

export const PLAYABLE_ITEM_VIEW_COPY = {
  guestStars: 'Guest stars & crew',
  season: (season: number) => `Season ${season}`,
  neighbours: 'Episodes either side',
  previous: 'Previous',
  next: 'Next',
  playTitle: (title: string) => `Play ${title}`,
  resumeFrom: (position: string) => `Resume from ${position}`,
  fromStart: 'Play from the beginning',
  neighbourLabel: ({ direction, title }: NeighbourLabelProps) => `${direction}: ${title}`,
} as const
