/** One frame of a picture pass: when it shows, its mean saturation, and the share of its pixels that are dark (0 to 100). */
export type PictureStat = { at: number; saturation: number; dark: number }

/** The lines ffmpeg's `metadata=mode=print` writes for the two statistics the score reads. */
const STAT_KEYS = {
  saturation: 'lavfi.signalstats.SATAVG',
  dark: 'lavfi.blackframe.pblack',
} as const

const FRAME_LINE = /^frame:\d+\s+pts:\S+\s+pts_time:(-?[\d.]+)/u

const STAT_LINE = /^([\w.]+)=(-?[\d.]+)$/u

type StatOfProps = { lines: readonly string[]; key: string }

/** What the last of a frame's lines for `key` says, or null when none does. */
const statOf = ({ lines, key }: StatOfProps): number | null => {
  const stat = lines
    .map((line) => STAT_LINE.exec(line))
    .findLast((match) => (match?.[1] ?? null) === key)
  return stat ? Number(stat[2]) : null
}

type ParsePictureStatsProps = {
  text: string
  /** Where the pass started in the file, in seconds; ffmpeg counts each frame's time from there. */
  start: number
}

/**
 * Each frame `metadata=mode=print` reported, in seconds of the file, with
 * its saturation and darkness. A frame missing either statistic is left
 * out.
 */
export const parsePictureStats = ({ text, start }: ParsePictureStatsProps): PictureStat[] => {
  const lines = text.split('\n').map((line) => line.trim())
  const frames = lines.flatMap((line, index) => {
    const time = FRAME_LINE.exec(line)?.[1] ?? null
    return time === null ? [] : [{ index, at: start + Number(time) }]
  })
  return frames.flatMap(({ index, at }, nth) => {
    const own = lines.slice(index + 1, frames[nth + 1]?.index ?? lines.length)
    const saturation = statOf({ lines: own, key: STAT_KEYS.saturation })
    const dark = statOf({ lines: own, key: STAT_KEYS.dark })
    return saturation === null || dark === null ? [] : [{ at, saturation, dark }]
  })
}
