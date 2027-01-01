import {
  RELEASE_STATES,
  REQUESTS_COPY,
  type ReleaseState,
  formatCalendarDate,
  localDayOf,
  releaseOf,
} from '@raven/core'
import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'

import { useAccountDateFormat } from '@/account/accountData'
import { COLOURS, FONT_SIZES, REQUEST_CARD } from '@/theme/tokens'

// Out already reads as good news, still to come as a note, as on the web.
const RELEASE_COLOURS = {
  [RELEASE_STATES.out]: COLOURS.fern,
  [RELEASE_STATES.coming]: COLOURS.amber,
} as const satisfies Record<ReleaseState, string>

type ReleaseDateProps = {
  // `YYYY-MM-DD`, or null while TMDB has no day or the title's details are still read.
  released: string | null
  // Whether the day is still being read, so nothing says it is unannounced yet.
  isReading?: boolean
  // Whether it is a page's own line rather than a card's.
  isLarge?: boolean
}

/**
 * The day a title comes out: a word saying whether it has come, then the day itself as the
 * account writes its dates. A title TMDB has no day for says so; one still being read holds the
 * line, so nothing under it moves.
 */
export const ReleaseDate = ({ released, isReading = false, isLarge = false }: ReleaseDateProps) => {
  const [today] = useState(() => localDayOf(new Date()))
  const format = useAccountDateFormat()
  const release = releaseOf({ released, today })
  return (
    <Text numberOfLines={1} style={[styles.release, isLarge && styles.large]}>
      {release !== null && (
        <>
          <Text
            style={[
              styles.label,
              isLarge && styles.largeLabel,
              { color: RELEASE_COLOURS[release.state] },
            ]}
          >
            {REQUESTS_COPY.release[release.state]}
          </Text>{' '}
          <Text style={styles.day}>{formatCalendarDate({ value: release.date, format })}</Text>
        </>
      )}
      {release === null && !isReading && REQUESTS_COPY.release.unannounced}
    </Text>
  )
}

const styles = StyleSheet.create({
  release: { ...REQUEST_CARD.day, minHeight: REQUEST_CARD.day.lineHeight, color: COLOURS.lichen },
  large: { fontSize: FONT_SIZES.body, lineHeight: 28 },
  largeLabel: { fontSize: FONT_SIZES.small },
  label: { ...REQUEST_CARD.release, fontWeight: 'bold', textTransform: 'uppercase' },
  day: { color: COLOURS.bark, fontWeight: '600' },
})
