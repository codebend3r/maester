import { type Infer, oneOf } from '@/schema'

// How a date is written out: the month before the day, or the day before the month.
export const DATE_FORMATS = { monthFirst: 'month-first', dayFirst: 'day-first' } as const

export const isDateFormat = oneOf(Object.values(DATE_FORMATS))

export type DateFormat = Infer<typeof isDateFormat>

// What an account that never chose reads.
export const DEFAULT_DATE_FORMAT = DATE_FORMATS.monthFirst

// The formats in the order a setting offers them.
export const DATE_FORMAT_OPTIONS = [DATE_FORMATS.monthFirst, DATE_FORMATS.dayFirst] as const

/**
 * Written out rather than asked of `Intl`: a TV's Hermes builds a formatter slowly, every album
 * card formats a date, and the two formats are fixed whatever the device's locale says.
 */
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

type DayParts = { year: number; month: number; day: number }

type WrittenDayProps = DayParts & { format: DateFormat }

const WRITERS = {
  [DATE_FORMATS.monthFirst]: ({ year, month, day }: DayParts) =>
    `${MONTHS[month - 1] ?? ''} ${day}, ${year}`,
  [DATE_FORMATS.dayFirst]: ({ year, month, day }: DayParts) =>
    `${day} ${MONTHS[month - 1] ?? ''} ${year}`,
} as const satisfies Record<DateFormat, (parts: DayParts) => string>

const writtenDay = ({ format, ...parts }: WrittenDayProps): string => WRITERS[format](parts)

// Each format's own example, which is what a setting calls it.
const EXAMPLE_DAY = { year: 1982, month: 10, day: 29 } as const satisfies DayParts

export const DATE_FORMAT_LABELS = {
  [DATE_FORMATS.monthFirst]: WRITERS[DATE_FORMATS.monthFirst](EXAMPLE_DAY),
  [DATE_FORMATS.dayFirst]: WRITERS[DATE_FORMATS.dayFirst](EXAMPLE_DAY),
} as const satisfies Record<DateFormat, string>

type FormatDateProps = { value: string; format: DateFormat }

/**
 * A calendar date, `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, at the precision it has: "Oct 29, 1982" or
 * "29 Oct 1982", "Oct 1982" for a month and the year alone. Anything else comes back as it is.
 */
export const formatCalendarDate = ({ value, format }: FormatDateProps): string => {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value)
  if (!match) return value
  const [, year, month, day] = match
  if (month === undefined) return value
  const named = MONTHS[Number(month) - 1]
  if (named === undefined) return value
  if (day === undefined) return `${named} ${year}`
  return writtenDay({ year: Number(year), month: Number(month), day: Number(day), format })
}

// The day a moment fell on where the device is, or null for a time that cannot be read.
export const formatMomentDay = ({ value, format }: FormatDateProps): string | null => {
  const moment = new Date(value)
  if (Number.isNaN(moment.getTime())) return null
  return writtenDay({
    year: moment.getFullYear(),
    month: moment.getMonth() + 1,
    day: moment.getDate(),
    format,
  })
}
