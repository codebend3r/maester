import { useClock } from '@raven/ui/headless'
import { View } from 'react-native'

import { TouchFactChips } from '@/layouts/FactChips'
import { LOGO_HEIGHT, TITLE_LINES, useTouchChromeStyles } from '@/layouts/PlayerChromeStyles.touch'
import { type PlayerChromeProps, cornerFactsOf } from '@/layouts/playerKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TitleArt } from '@/layouts/TitleArt'

// What the touch chrome says along its top: what is playing, and the corner's facts.

type PlayerLogoProps = Pick<PlayerChromeProps, 'heading' | 'title'> & {
  // The widest it may run.
  maxWidth: number
}

/**
 * What is playing, beside Back in the top left corner, fading in and out with the controls: the
 * show's or the film's title art, or its name where there is none, and an episode's season and
 * number under it, as wide as the chrome's layout gives it.
 */
export const PlayerLogo = ({ heading, title, maxWidth }: PlayerLogoProps) => {
  const styles = useTouchChromeStyles()
  const name = heading.show ?? (heading.title === '' ? title : heading.title)
  return (
    name !== '' && (
      <View accessibilityRole="header" style={styles.logo}>
        <TitleArt
          height={LOGO_HEIGHT}
          logo={heading.logo}
          maxWidth={maxWidth}
          name={name}
          lines={TITLE_LINES}
          textStyle={styles.title}
        />
        {heading.place !== null && (
          <Text numberOfLines={1} style={styles.place}>
            {heading.place}
          </Text>
        )}
      </View>
    )
  )
}

type CornerProps = Pick<PlayerChromeProps, 'mode' | 'heading' | 'channels'> & {
  // Held upright, the time of day is set smaller.
  isSmall: boolean
}

/**
 * The top right corner, as the TV player's: the time of day, the picture's chips, then how the
 * video plays on a line of its own, read out together. It stays there held either way, its time
 * of day set smaller upright.
 */
export const Corner = ({ mode, heading, channels, isSmall }: CornerProps) => {
  const styles = useTouchChromeStyles()
  const { clock, chips, way, label } = cornerFactsOf({
    mode,
    heading,
    channels,
    clock: useClock(),
  })
  return (
    <View accessibilityLabel={label} accessible style={styles.corner}>
      <Text
        variant={TEXT_VARIANTS.display}
        numberOfLines={1}
        style={[styles.clock, isSmall && styles.smallClock]}
      >
        {clock}
      </Text>
      {chips.length > 0 && <TouchFactChips parts={chips} />}
      {way !== null && (
        <View style={styles.wayChip}>
          <Text style={styles.wayText}>{way}</Text>
        </View>
      )}
    </View>
  )
}
