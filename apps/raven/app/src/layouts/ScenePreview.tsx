import { type DimensionValue, StyleSheet, View } from 'react-native'

import { CaptionText } from '@/layouts/PlayerCaption'
import type { SettingsCaptionProps } from '@/layouts/settingsKit'
import { pictureStyles } from '@/theme/useTheme'

type ScenePreviewProps = SettingsCaptionProps & {
  height: number
  // The size a medium caption stands at on this screen, as the player draws it.
  baseSize: number
  maxWidth?: DimensionValue
}

/**
 * The subtitles as the player draws them, over a small drawing of a picture: a bright sky over
 * dark ground, in the colours the player keeps in every theme, so a style is read on both. The
 * drawing says nothing aloud.
 */
export const ScenePreview = ({ caption, look, height, baseSize, maxWidth }: ScenePreviewProps) => {
  const styles = useStyles()
  return (
    <View accessibilityLabel={caption} accessible style={[styles.scene, { height }]}>
      <View style={[styles.sun, { width: height / 5, height: height / 5 }]} />
      <View style={styles.horizon} />
      <View style={styles.ground} />
      <View style={styles.caption}>
        <CaptionText baseSize={baseSize} caption={caption} look={look} maxWidth={maxWidth} />
      </View>
    </View>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    scene: { overflow: 'hidden', backgroundColor: colours.soft },
    sun: {
      position: 'absolute',
      top: '24%',
      left: '62%',
      borderRadius: 999,
      backgroundColor: colours.notice,
    },
    horizon: {
      position: 'absolute',
      top: '58%',
      left: 0,
      right: 0,
      height: '6%',
      backgroundColor: colours.notice,
    },
    ground: {
      position: 'absolute',
      top: '64%',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colours.ground,
    },
    caption: { position: 'absolute', left: 0, right: 0, bottom: '6%', alignItems: 'center' },
  }),
)
