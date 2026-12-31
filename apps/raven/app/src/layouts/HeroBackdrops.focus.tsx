import { type ComponentType, useState } from 'react'
import { Animated, Image, StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { Photo } from '@/layouts/Artwork'
import { backdropFitOf } from '@/layouts/backdropFit'
import { type HeroTurn, isBackdropDrawn } from '@/layouts/heroKit'
import { useEased } from '@/layouts/useEased'
import { CARD_SHAPES } from '@/queries/cards'
import type { HeroShape, HeroSlide } from '@/queries/heroSlides'
import { tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

// The TV hero's pictures: each title's behind its words, and the shade the words are read on.

// How tall the hero stands, which leaves the top of the shelf under it in view.
export const HERO_HEIGHT = tvSize(880)

export const HERO_PADDING = tvSize(48)

// How long a backdrop takes to give way to the next.
const FADE_MS = 800

// An album has only its square cover: drawn whole at the right, over itself blurred.
const COVER = { size: tvSize(560), blur: 24 } as const

// The shade under the words: up from the foot and in from the left, each clear by its share.
const SHADES = {
  foot: {
    id: 'heroFoot',
    opacity: 0.9,
    clearBy: 0.66,
    from: { x1: '0', x2: '0', y1: '1', y2: '0' },
  },
  side: {
    id: 'heroSide',
    opacity: 0.5,
    clearBy: 0.6,
    from: { x1: '0', x2: '1', y1: '0', y2: '0' },
  },
} as const

type BackdropProps = { slide: HeroSlide; width: number }

// A film's or show's backdrop, covering the hero.
const WideBackdrop = ({ slide, width }: BackdropProps) => {
  const styles = usePictureStyles()
  const fit = backdropFitOf({ width, height: HERO_HEIGHT })
  return <Photo drawnWidth={fit.width} picture={slide.backdrop} style={[styles.backdrop, fit]} />
}

// An album's cover, whole at the right over itself blurred to a colour.
const CoverBackdrop = ({ slide, width }: BackdropProps) => {
  const styles = usePictureStyles()
  return (
    <>
      <Image
        blurRadius={COVER.blur}
        resizeMode="cover"
        source={slide.backdrop}
        style={[styles.backdrop, { width, height: HERO_HEIGHT }]}
      />
      <Photo drawnWidth={COVER.size} picture={slide.poster} style={styles.cover} />
    </>
  )
}

const BACKDROPS = {
  [CARD_SHAPES.poster]: WideBackdrop,
  [CARD_SHAPES.square]: CoverBackdrop,
} as const satisfies Record<HeroShape, ComponentType<BackdropProps>>

type FadingBackdropProps = BackdropProps & { isUp: boolean }

// One title's picture, coming up as its turn does and going as the next takes its place.
const FadingBackdrop = ({ slide, width, isUp }: FadingBackdropProps) => {
  const [opacity] = useState(() => new Animated.Value(0))
  useEased({ value: opacity, toValue: isUp ? 1 : 0, duration: FADE_MS })
  const Backdrop = BACKDROPS[slide.shape]
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <Backdrop slide={slide} width={width} />
    </Animated.View>
  )
}

type HeroBackdropsProps = { slides: readonly HeroSlide[]; turn: HeroTurn; width: number }

// The pictures behind the words, under the shade the words are read on.
export const HeroBackdrops = ({ slides, turn, width }: HeroBackdropsProps) => {
  const shade = useTheme((theme) => theme.overPicture.ground)
  const size = { width, height: HERO_HEIGHT }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      {slides
        .map((slide, index) => ({ slide, index }))
        .filter(({ index }) => isBackdropDrawn({ index, turn, count: slides.length }))
        .map(({ slide, index }) => (
          <FadingBackdrop key={slide.key} isUp={index === turn.at} slide={slide} width={width} />
        ))}
      <Svg {...size} style={StyleSheet.absoluteFill}>
        <Defs>
          {Object.values(SHADES).map(({ id, opacity, clearBy, from }) => (
            <LinearGradient key={id} id={id} {...from}>
              <Stop offset={0} stopColor={shade} stopOpacity={opacity} />
              <Stop offset={clearBy} stopColor={shade} stopOpacity={0} />
            </LinearGradient>
          ))}
        </Defs>
        {Object.values(SHADES).map(({ id }) => (
          <Rect key={id} {...size} fill={`url(#${id})`} />
        ))}
      </Svg>
    </View>
  )
}

const usePictureStyles = pictureStyles(() =>
  StyleSheet.create({
    backdrop: { position: 'absolute' },
    cover: {
      position: 'absolute',
      right: HERO_PADDING,
      top: (HERO_HEIGHT - COVER.size) / 2,
      width: COVER.size,
      height: COVER.size,
    },
  }),
)
