import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { VEGA_COPY } from '@/copy'
import type { IntroOffer } from '@/player/introOffer'
import type { UpNextCard } from '@/player/upNext'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, OFFER, RADII, SPACE } from '@/theme/tokens'

const { player: COPY } = VEGA_COPY

type OfferPlateProps = { said: string; children: ReactNode }

/**
 * Something the player offers, in the bottom right corner over its foot. Nothing in it takes the
 * focus: the player answers Select and Back itself, so Left and Right go on seeking.
 */
const OfferPlate = ({ said, children }: OfferPlateProps) => (
  <View
    accessibilityLabel={said}
    accessibilityLiveRegion="polite"
    accessible
    pointerEvents="none"
    style={styles.plate}
  >
    {children}
  </View>
)

type IntroPlateProps = { offer: IntroOffer }

// Skip intro, or Undo skip, and the button that does it.
export const IntroPlate = ({ offer }: IntroPlateProps) => (
  <OfferPlate said={COPY.offerSaid(offer.label)}>
    <Text style={styles.label}>{offer.label}</Text>
    <Text style={styles.hint}>{COPY.pressSelect}</Text>
  </OfferPlate>
)

type UpNextPlateProps = { card: UpNextCard }

// What plays next, how long until it does by itself, and what Select and Back do about it.
export const UpNextPlate = ({ card: { title, secondsLeft, hasSceneAfter } }: UpNextPlateProps) => (
  <OfferPlate said={COPY.upNextSaid(title)}>
    <Text style={styles.caption}>{COPY.upNext}</Text>
    <Text numberOfLines={2} style={styles.title}>
      {title}
    </Text>
    {secondsLeft !== null && <Text style={styles.line}>{COPY.playsIn(secondsLeft)}</Text>}
    {hasSceneAfter && <Text style={styles.line}>{COPY.sceneAfter}</Text>}
    <Text style={styles.hint}>{COPY.upNextKeys}</Text>
  </OfferPlate>
)

const styles = StyleSheet.create({
  plate: {
    position: 'absolute',
    right: SPACE.edge,
    bottom: OFFER.bottom,
    maxWidth: OFFER.width,
    gap: SPACE.small,
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.panel,
    borderWidth: 1,
    borderColor: COLOURS.line,
    backgroundColor: COLOURS.canopy,
  },
  caption: {
    color: COLOURS.lichen,
    fontSize: FONT_SIZES.small,
    fontWeight: 'bold',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.title },
  label: { color: COLOURS.bark, fontSize: FONT_SIZES.title, fontWeight: '600' },
  line: { color: COLOURS.birch, fontSize: FONT_SIZES.body, fontVariant: ['tabular-nums'] },
  hint: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
})
