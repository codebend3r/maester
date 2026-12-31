import type { ChoosableImageKind } from '@raven/core'
import { Icon } from '@raven/native'
import { StyleSheet, View } from 'react-native'

import { LogoPicture, Photo } from '@/layouts/Artwork'
import { OPTION_RATIOS } from '@/layouts/imagesKit'
import type { Picture } from '@/queries/cards'
import { APP_ICONS } from '@/theme/icons'
import { useTheme } from '@/theme/useTheme'

// How a kind's picture fills its box: a logo kept whole on its plate, the rest filling it.
const OPTION_ART = {
  poster: Photo,
  backdrop: Photo,
  logo: LogoPicture,
} as const satisfies Record<ChoosableImageKind, typeof Photo>

type OptionPictureProps = {
  kind: ChoosableImageKind
  picture: Picture
  width: number
  // Whether the library shows it now, which wears a tick in the corner.
  isCurrent: boolean
  // The tick's size and the corner's radius, at the layout's scale.
  markSize: number
  radius: number
}

/**
 * One option's picture, as Edit images draws it under the thumb and on a TV alike: at its kind's
 * shape, a logo on the picture's dark plate so a white one shows, and the one in use ticked.
 * Decorative: the option's button says what it is.
 */
export const OptionPicture = ({
  kind,
  picture,
  width,
  isCurrent,
  markSize,
  radius,
}: OptionPictureProps) => {
  const { overPicture, palette } = useTheme((theme) => theme)
  const Art = OPTION_ART[kind]
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.box,
        {
          width,
          height: width / OPTION_RATIOS[kind],
          borderRadius: radius,
          backgroundColor: overPicture.ground,
        },
      ]}
    >
      <Art drawnWidth={width} picture={picture} style={styles.picture} />
      {isCurrent && (
        <View
          style={[
            styles.tick,
            { padding: markSize / 4, borderRadius: markSize, backgroundColor: palette.accent },
          ]}
        >
          <Icon colour={palette.onAccent} name={APP_ICONS.check} size={markSize} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
  tick: { position: 'absolute', top: '4%', right: '4%' },
})
