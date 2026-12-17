import { WREN_ICONS } from '@raven/wren'
import { Image, StyleSheet, View } from 'react-native'

import { usePictureFallback } from '@raven/wren-data'
import { type Cover } from '@raven/wren-native'
import { type WrenTheme, themedStyles, useWrenTheme, shadowOf, WrenIcon } from '@/theme/wrenTheme'
import { RADIUS, SHADOWS } from '@/theme/wrenTokens'

// The fallback's note is drawn at this share of the square.
const NOTE_SHARE = 0.4

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  art: {
    alignItems: 'center',
    backgroundColor: colors.surface2,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // A raised cover lifts off the ground on a soft shadow its clipped square cannot cast itself.
  raised: {
    backgroundColor: colors.bg,
    ...shadowOf({ shadow: SHADOWS.raised, color: colors.shadow }),
  },
}))

// Names the cover's picture to a test, which has no other way to tell it from the note under it.
export const ALBUM_COVER_TEST_ID = 'album-cover'

const addressOf = ({ uri }: Cover): string => uri

export type AlbumArtProps = {
  // The server's cover, or null for an album that has none.
  cover: Cover | null
  // The cover drawn in its place should it not load: the standard one behind a large one.
  fallback?: Cover | null
  size: number
  radius?: number
  // Whether it is a page's large cover, lifted off the ground on a soft shadow.
  isRaised?: boolean
}

/**
 * An album's cover, square at `size`. Under it, and in its place when there is none or it will
 * not load, a quiet square with a note, so a cover still on its way never leaves a hole. A cover
 * that fails gives way to its fallback once.
 */
export function AlbumArt({
  cover,
  fallback = null,
  size,
  radius = RADIUS.sm,
  isRaised = false,
}: AlbumArtProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const { picture, onError } = usePictureFallback({ picture: cover, fallback, addressOf })
  return (
    <View style={isRaised && [styles.raised, { borderRadius: radius }]}>
      <View style={[styles.art, { width: size, height: size, borderRadius: radius }]}>
        <WrenIcon color={colors.text3} name={WREN_ICONS.song} size={size * NOTE_SHARE} />
        {picture !== null && (
          <Image
            accessibilityIgnoresInvertColors
            key={picture.uri}
            onError={onError}
            resizeMode="cover"
            source={picture}
            testID={ALBUM_COVER_TEST_ID}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
    </View>
  )
}
