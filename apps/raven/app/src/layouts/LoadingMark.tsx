import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native'

import { Logo } from '@/layouts/Logo'
import { themedStyles, useTheme } from '@/theme/useTheme'

type LoadingMarkProps = {
  label: string
  markWidth: number
  gap: number
  // On the player's dark stage, whatever the theme: the video opening.
  isOverPicture?: boolean
}

type MarkAndSpinnerProps = LoadingMarkProps & { ground: ViewStyle }

// The mark over its spinner, said aloud as what is loading, laid out on the ground it is given.
export const MarkAndSpinner = ({
  label,
  markWidth,
  gap,
  isOverPicture = false,
  ground,
}: MarkAndSpinnerProps) => {
  const text = useTheme((theme) => (isOverPicture ? theme.overPicture : theme.palette).text)
  return (
    <View
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      accessibilityRole="progressbar"
      accessible
      style={[ground, { gap }]}
    >
      <Logo isDecorative isOverPicture={isOverPicture} width={markWidth} />
      <ActivityIndicator color={text} size="large" />
    </View>
  )
}

/**
 * raven's mark with a spinner under it in the theme's text colour, centred on the theme's ground,
 * at the size the platform's kit gives it. The words are for a screen reader alone.
 */
export const LoadingMark = (props: LoadingMarkProps) => {
  const styles = useStyles({ isOverPicture: props.isOverPicture ?? false })
  return <MarkAndSpinner {...props} ground={styles.ground} />
}

type LoadingLayerProps = Omit<LoadingMarkProps, 'isOverPicture'>

/**
 * The mark and its spinner dead centre of the screen, over a page whose header stays drawn while
 * its cards or results are read: the layer is clear, fills the screen and takes no touch, so the
 * header's controls under it still work.
 */
export const LoadingLayer = (props: LoadingLayerProps) => (
  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <MarkAndSpinner {...props} ground={layer.centre} />
  </View>
)

const layer = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colours.ground,
    },
  }),
)
