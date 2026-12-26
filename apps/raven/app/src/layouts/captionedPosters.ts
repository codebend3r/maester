type CaptionedPosterLeastOfProps = { room: number; gap: number }

// How wide a poster on Requests is wanted, so its strip of scores is easy to read.
const WANTED_WIDTH = 264

// A phone holds two across, and no window more than eight, as on the web.
const COLUMNS = { fewest: 2, most: 8 } as const

/**
 * The narrowest a poster on Requests stands in `room` points: what the number of posters that
 * brings each nearest `WANTED_WIDTH` leaves it, a point short so rounding never costs a row its
 * last poster.
 */
export const captionedPosterLeastOf = ({ room, gap }: CaptionedPosterLeastOfProps): number => {
  const fitting = Math.round((room + gap) / (WANTED_WIDTH + gap))
  const columns = Math.min(COLUMNS.most, Math.max(COLUMNS.fewest, fitting))
  return (room - (columns - 1) * gap) / columns - 1
}
