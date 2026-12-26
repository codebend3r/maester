import { RELEASE_STATES, REQUESTS_COPY, type ReleaseState } from '@raven/core'
import { StyleSheet } from 'react-native'

import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import type { ReleaseFact } from '@/queries/upcomingFacts'
import type { Palette } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'

// Out already reads as good news, still to come as a note, as on the web.
const RELEASE_TONES = {
  [RELEASE_STATES.out]: 'good',
  [RELEASE_STATES.coming]: 'notice',
} as const satisfies Record<ReleaseState, keyof Palette>

type ReleaseLineProps = {
  released: ReleaseFact
  // The day's type size, and the size of the word before it.
  size: number
  word: number
}

/**
 * The day a title comes out, on a line of its own: a word saying whether it has come, then the
 * day. A title TMDB has no day for says so; one still being read holds the line, so nothing under
 * it moves.
 */
export const ReleaseLine = ({ released: { release, isReading }, size, word }: ReleaseLineProps) => {
  const colours = useTheme((theme) => theme.palette)
  const styles = useStyles()
  const lineHeight = size * LINE_RATIO
  return (
    <Text numberOfLines={1} style={[styles.line, { fontSize: size, lineHeight }]}>
      {release !== null && (
        <>
          <Text
            style={[styles.word, { color: colours[RELEASE_TONES[release.state]], fontSize: word }]}
          >
            {REQUESTS_COPY.release[release.state]}
          </Text>{' '}
          <Text style={styles.day}>{release.day}</Text>
        </>
      )}
      {release === null && !isReading && REQUESTS_COPY.release.unannounced}
    </Text>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    line: { color: colours.muted },
    word: { fontWeight: 'bold', textTransform: 'uppercase' },
    day: { color: colours.text, fontWeight: '600' },
  }),
)
