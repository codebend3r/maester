import { WREN_ICONS } from '@raven/wren'
import { Image, StyleSheet, View } from 'react-native'

import { usePictureFallback } from '@raven/wren-data'
import { type Cover } from '@raven/wren-native'
import { RADIUS } from '@/theme/tvTokens'
import { themedStyles, useWrenTheme, WrenIcon } from '@/theme/wrenTheme'

// The fallback's note is drawn at this share of the square.
const NOTE_SHARE = 0.4

const addressOf = ({ uri }: Cover): string => uri

const useStyles = themedStyles(({ colors }) => ({
  art: {
    alignItems: 'center',
    backgroundColor: colors.surface2,
    justifyContent: 'center',
    overflow: 'hidden',
  },
}))

type AlbumArtProps = {
  // The server's cover, or null for an album that has none.
  cover: Cover | null
  // The cover drawn in its place should it not load: the standard one behind a large one.
  fallback?: Cover | null
  size: number
  // A round picture, an artist's, where an album's is square.
  isRound?: boolean
  radius?: number
}

/**
 * An album's cover, or an artist's photo, at `size`. Under it, and in its place when there is
 * none or it will not load, a quiet square with a note, so a picture still on its way never
 * leaves a hole. A picture that fails gives way to its fallback once.
 */
export function AlbumArt({
  cover,
  fallback = null,
  size,
  isRound = false,
  radius = RADIUS.item,
}: AlbumArtProps) {
  const styles = useStyles()
  const { picture, onError } = usePictureFallback({ picture: cover, fallback, addressOf })
  const { colors } = useWrenTheme()
  const borderRadius = isRound ? size / 2 : radius
  return (
    <View style={[styles.art, { width: size, height: size, borderRadius }]}>
      <WrenIcon
        color={colors.text3}
        name={isRound ? WREN_ICONS.artist : WREN_ICONS.song}
        size={size * NOTE_SHARE}
      />
      {picture !== null && (
        <Image
          accessibilityIgnoresInvertColors
          key={picture.uri}
          onError={onError}
          resizeMode="cover"
          source={picture}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  )
}
