import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { useOpenerFocus, useOpeningFocus } from '@/layouts/focus'
import { barNamesOf } from '@/layouts/heroBar'
import { HERO_COPY, type HomeHeroProps } from '@/layouts/heroKit'
import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import type { HeroSlide } from '@/queries/heroSlides'
import { HOME_BANDS } from '@/stores/shelfBands'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles } from '@/theme/useTheme'

// The bar's pieces: how thick each stands, and with the remote on it, and the gap between two.
const BAR = { rest: tvSize(4), focused: tvSize(10), gap: tvSize(4) } as const

type BarPieceProps = {
  slide: HeroSlide
  isUp: boolean
  // Whether the remote may land on it.
  canFocus: boolean
  // Hands over the piece of the title up, where the remote lands as it comes onto the bar.
  onUp: (view: ComponentRef<typeof Pressable> | null) => void
  onFocused: () => void
  onBlurred: () => void
  onPress: () => void
}

// A title's piece of the bar: the remote on it brings the title up, and a press opens its page.
const BarPiece = ({
  slide,
  isUp,
  canFocus,
  onUp,
  onFocused,
  onBlurred,
  onPress,
}: BarPieceProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const place = `${HOME_BANDS.hero}/bar/${slide.key}`
  const { remember } = useOpenerFocus({ place, shelf: HOME_BANDS.hero, view })
  const styles = usePictureStyles()
  useEffect(() => {
    if (isUp) onUp(view.current)
  }, [isUp, onUp])
  return (
    <Pressable
      ref={view}
      accessibilityLabel={HERO_COPY.show(slide.title)}
      accessibilityRole="button"
      accessibilityState={{ selected: isUp }}
      focusable={canFocus}
      onBlur={onBlurred}
      onFocus={onFocused}
      onPress={() => {
        remember()
        onPress()
      }}
      style={styles.piece}
    >
      {({ focused }) => (
        <View style={[styles.pieceBar, isUp && styles.pieceUp, focused && styles.pieceFocused]} />
      )}
    </Pressable>
  )
}

type HeroBarProps = {
  slides: readonly HeroSlide[]
  at: number
  onPick: (index: number) => void
  onBlurred: () => void
  onOpen: HomeHeroProps['onOpen']
}

const percentOf = (share: number): `${number}%` => `${share * 100}%`

/**
 * The bar along the hero's foot, a piece a title, with the names that fit under it. It stays out
 * of the remote's reach until Home has had its opening focus: tvOS refuses Play's ask while the
 * screen on top slides away, as after a sign-in, and was then free to open Home on the bar.
 */
export const HeroBar = ({ slides, at, onPick, onBlurred, onOpen }: HeroBarProps) => {
  const [landing, setLanding] = useState<ComponentRef<typeof Pressable> | null>(null)
  const { isOpening } = useOpeningFocus()
  const styles = usePictureStyles()
  return (
    <FocusBand landing={landing}>
      <View style={styles.bar}>
        {slides.map((slide, index) => (
          <BarPiece
            key={slide.key}
            canFocus={!isOpening}
            isUp={index === at}
            onBlurred={onBlurred}
            onFocused={() => onPick(index)}
            onPress={() => onOpen(slide.details)}
            onUp={setLanding}
            slide={slide}
          />
        ))}
        {barNamesOf({ count: slides.length, at }).map(({ index, side, offset, room }) => (
          <Text
            key={index}
            accessibilityElementsHidden
            importantForAccessibility="no"
            numberOfLines={1}
            style={[
              styles.name,
              index === at && styles.nameUp,
              { [side]: percentOf(offset), maxWidth: percentOf(room) },
            ]}
          >
            {slides[index]?.title ?? ''}
          </Text>
        ))}
      </View>
    </FocusBand>
  )
}

const usePictureStyles = pictureStyles((colours) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', height: tvSize(48) },
    piece: { flex: 1, paddingRight: BAR.gap },
    pieceBar: { height: BAR.rest, backgroundColor: colours.track },
    pieceUp: { backgroundColor: colours.text },
    pieceFocused: { height: BAR.focused },
    name: {
      position: 'absolute',
      top: tvSize(14),
      paddingRight: TV_SIZES.space2,
      color: colours.muted,
      fontSize: TV_SIZES.textSm,
      lineHeight: TV_SIZES.textSm * LINE_RATIO,
    },
    nameUp: { color: colours.text },
  }),
)
