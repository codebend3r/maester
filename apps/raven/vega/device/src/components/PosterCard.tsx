import { REQUESTS_COPY, initialsOf } from '@raven/core'
import { type ReactNode, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { ServerImage } from '@/components/ServerImage'
import {
  CHECK,
  COLOURS,
  FONT_SIZES,
  POSTER,
  POSTER_GROWTH,
  RADII,
  REQUEST_CARD,
  SPACE,
} from '@/theme/tokens'

// The tick in a requested title's check, and what it says with the title's name.
const REQUESTED_MARK = { tick: '✓', said: REQUESTS_COPY.request.requested } as const

export type PosterSize = { width: number; height: number }

type PosterCardProps = {
  title: string
  // The poster's address; null draws the title on moss instead.
  poster: string | null
  onPress: () => void
  hasTVPreferredFocus?: boolean
  // Requested, or held by its downloader already: a green check in the poster's corner, as every Raven draws it.
  isRequested?: boolean
  // How large it is drawn: a shelf's poster unless a grid says otherwise.
  size?: PosterSize
  // What a person does, said after their name; their photo is a circle, as every Raven draws one. Null for a title.
  job?: string | null
  // What the words under it add, said after its name, since a card is read as one; null for nothing more.
  saidFacts?: string | null
  onFocus?: () => void
  // What stands under the poster, which the remote takes with it as one card.
  children?: ReactNode
}

type PosterFrameProps = Pick<PosterCardProps, 'title' | 'poster'> & {
  size: PosterSize
  isPerson?: boolean
  isRequested?: boolean
  isFocused: boolean
}

/**
 * A title's poster, outlined in Raven's red while the remote is on it. One that fails to load
 * gives way to the title, as a title with none shows. A requested title wears a green check in
 * its bottom right corner.
 */
export const PosterFrame = ({
  title,
  poster,
  size,
  isPerson = false,
  isRequested = false,
  isFocused,
}: PosterFrameProps) => {
  const [hasFailed, setHasFailed] = useState(false)
  const picture = hasFailed ? null : poster
  const grown = { transform: [{ scale: 1 + POSTER_GROWTH / size.height }] }
  return (
    <View
      style={[
        styles.frame,
        size,
        isPerson && styles.round,
        isFocused && styles.focused,
        isFocused && grown,
      ]}
    >
      {picture !== null && (
        <ServerImage
          drawnWidth={size.width}
          uri={picture}
          style={styles.poster}
          onError={() => setHasFailed(true)}
        />
      )}
      {picture === null && (
        <View style={styles.blank}>
          <Text style={[styles.title, isPerson && styles.initials]}>
            {isPerson ? initialsOf(title) : title}
          </Text>
        </View>
      )}
      {isRequested && (
        <View pointerEvents="none" style={styles.check}>
          <Text style={styles.tick}>{REQUESTED_MARK.tick}</Text>
        </View>
      )}
    </View>
  )
}

type PosterSaidProps = { title: string; facts?: string | null; isRequested: boolean }

// A title as it is read out, with what it says beside its name and that it is requested: "Dune, 2021, Requested".
export const posterSaidOf = ({ title, facts = null, isRequested }: PosterSaidProps): string =>
  [title, facts, isRequested ? REQUESTED_MARK.said : null]
    .filter((part) => part !== null)
    .join(', ')

/**
 * One title on a shelf, all of it what the remote is on. Vega scrolls only as far as the whole
 * of that, so the words under a poster are inside its press, never beside it.
 */
export const PosterCard = ({
  title,
  poster,
  onPress,
  hasTVPreferredFocus = false,
  isRequested = false,
  size = POSTER,
  job = null,
  saidFacts = null,
  onFocus,
  children,
}: PosterCardProps) => (
  <Pressable
    hasTVPreferredFocus={hasTVPreferredFocus}
    onPress={onPress}
    onFocus={onFocus}
    accessibilityRole="button"
    accessibilityLabel={posterSaidOf({ title, facts: job, isRequested })}
    accessibilityValue={saidFacts === null ? undefined : { text: saidFacts }}
    style={[styles.card, { width: size.width }]}
  >
    {({ focused }) => (
      <>
        <PosterFrame
          title={title}
          poster={poster}
          size={size}
          isPerson={job !== null}
          isRequested={isRequested}
          isFocused={focused}
        />
        {children}
      </>
    )}
  </Pressable>
)

const styles = StyleSheet.create({
  card: { gap: REQUEST_CARD.gap },
  frame: {
    borderRadius: RADII.card,
    borderWidth: 4,
    borderColor: COLOURS.night,
    overflow: 'hidden',
  },
  round: { borderRadius: RADII.pill },
  focused: { borderColor: COLOURS.leaf },
  poster: { width: '100%', height: '100%' },
  blank: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACE.medium,
    backgroundColor: COLOURS.moss,
  },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.body, textAlign: 'center' },
  initials: { fontSize: FONT_SIZES.title },
  check: {
    position: 'absolute',
    right: CHECK.inset,
    bottom: CHECK.inset,
    width: CHECK.size,
    height: CHECK.size,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLOURS.requested,
  },
  tick: { color: COLOURS.onPicture, fontSize: FONT_SIZES.body, fontWeight: 'bold' },
})
