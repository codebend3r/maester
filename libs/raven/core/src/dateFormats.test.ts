import { describe, expect, it } from 'bun:test'
import {
  DATE_FORMATS,
  DATE_FORMAT_LABELS,
  DEFAULT_DATE_FORMAT,
  formatCalendarDate,
  formatMomentDay,
  isDateFormat,
} from '@/dateFormats'

describe('date formats', () => {
  it('writes a day with the month first or the day first', () => {
    expect(formatCalendarDate({ value: '1982-10-29', format: DATE_FORMATS.monthFirst })).toBe(
      'Oct 29, 1982',
    )
    expect(formatCalendarDate({ value: '1982-10-29', format: DATE_FORMATS.dayFirst })).toBe(
      '29 Oct 1982',
    )
    expect(formatCalendarDate({ value: '2020-03-05', format: DATE_FORMATS.monthFirst })).toBe(
      'Mar 5, 2020',
    )
  })

  it('keeps a month or a year at the precision it has, in either format', () => {
    Object.values(DATE_FORMATS).forEach((format) => {
      expect(formatCalendarDate({ value: '1982-10', format })).toBe('Oct 1982')
      expect(formatCalendarDate({ value: '1982', format })).toBe('1982')
    })
  })

  it('gives back what is no calendar date as it is', () => {
    expect(formatCalendarDate({ value: 'unknown', format: DATE_FORMATS.dayFirst })).toBe('unknown')
    expect(formatCalendarDate({ value: '1982-13-01', format: DATE_FORMATS.dayFirst })).toBe(
      '1982-13-01',
    )
  })

  it('writes the day a moment fell on where the device is, and nothing for an unreadable time', () => {
    const moment = new Date(2026, 10, 20, 23, 30).toISOString()
    expect(formatMomentDay({ value: moment, format: DATE_FORMATS.monthFirst })).toBe('Nov 20, 2026')
    expect(formatMomentDay({ value: moment, format: DATE_FORMATS.dayFirst })).toBe('20 Nov 2026')
    expect(formatMomentDay({ value: 'never', format: DATE_FORMATS.dayFirst })).toBeNull()
  })

  it('calls each format by its own example, and starts with the month first', () => {
    expect(DATE_FORMAT_LABELS).toEqual({
      [DATE_FORMATS.monthFirst]: 'Oct 29, 1982',
      [DATE_FORMATS.dayFirst]: '29 Oct 1982',
    })
    expect(DEFAULT_DATE_FORMAT).toBe(DATE_FORMATS.monthFirst)
    expect(isDateFormat('day-first')).toBe(true)
    expect(isDateFormat('iso')).toBe(false)
  })
})
