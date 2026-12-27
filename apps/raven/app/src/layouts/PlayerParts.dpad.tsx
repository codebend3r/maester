import { View } from 'react-native'

import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TitleArt } from '@/layouts/TitleArt'
import { PlayerFactChips } from '@/layouts/FactChips'
import {
  PLAYER_COPY,
  type PlayerChromeProps,
  type Transport,
  cornerFactsOf,
} from '@/layouts/playerKit'
import { clockAfter, useClock } from '@raven/ui/headless'
import { LOGO_HEIGHT, LOGO_WIDTH, useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'

// What the d-pad chrome says in words: the corner, the title art and the name.

// When a video with `transport`'s time left ends, "Ends 9:13 PM"; null until its length is known.
const endsOf = (transport: Transport | null): string | null => {
  const duration = transport?.duration ?? null
  if (transport === null || duration === null) return null
  return PLAYER_COPY.ends(clockAfter(Math.max(0, duration - transport.position)))
}

type CornerProps = Pick<PlayerChromeProps, 'mode' | 'heading' | 'channels' | 'transport'>

/**
 * The top right corner: the time of day, when the video ends, then the picture's chips and how
 * the video plays on one line, read out together.
 */
export const Corner = ({ mode, heading, channels, transport }: CornerProps) => {
  const styles = useDpadChromeStyles()
  const ends = endsOf(transport)
  const { clock, chips, way, label } = cornerFactsOf({
    mode,
    heading,
    channels,
    clock: useClock(),
    ends,
  })
  return (
    <View accessibilityLabel={label} accessible style={styles.corner}>
      <Text numberOfLines={1} style={styles.clock} variant={TEXT_VARIANTS.display}>
        {clock}
      </Text>
      {ends !== null && (
        <Text numberOfLines={1} style={styles.under} variant={TEXT_VARIANTS.display}>
          {ends}
        </Text>
      )}
      <View style={styles.facts}>
        <PlayerFactChips parts={chips}>
          {way !== null && (
            <View style={styles.way}>
              <Text style={styles.wayText}>{way}</Text>
            </View>
          )}
        </PlayerFactChips>
      </View>
    </View>
  )
}

type HeadingProps = Pick<PlayerChromeProps, 'heading'>

/**
 * The show's title art, or a film's, small at the top left; a show with none is named there. A
 * film with none is named on the bar alone, so the same words never stand twice.
 */
export const HeadingArt = ({ heading }: HeadingProps) => {
  const styles = useDpadChromeStyles()
  return (
    <View style={styles.art}>
      {(heading.logo !== null || heading.show !== null) && (
        <View accessibilityRole="header">
          <TitleArt
            height={LOGO_HEIGHT}
            logo={heading.logo}
            maxWidth={LOGO_WIDTH}
            name={heading.show ?? heading.title}
            textStyle={styles.show}
          />
        </View>
      )}
    </View>
  )
}

/**
 * What plays, at the left of the bar: the episode's or film's own name, then the line of what it
 * is (its season and number, its length and its year). A title is marked a favourite on its own
 * page, never here.
 */
export const Naming = ({ heading }: HeadingProps) => {
  const styles = useDpadChromeStyles()
  const details = [heading.place, heading.length, heading.year]
    .filter((part) => part !== null)
    .join(PLAYER_COPY.separator)
  return (
    <View style={styles.naming}>
      <Text variant={TEXT_VARIANTS.display} numberOfLines={1} style={styles.name}>
        {heading.title}
      </Text>
      {details !== '' && (
        <Text numberOfLines={1} style={styles.under}>
          {details}
        </Text>
      )}
    </View>
  )
}
