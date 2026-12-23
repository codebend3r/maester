import type { IconName } from '@raven/ui/iconDrawings'
import { Icon } from '@raven/native'
import { BUTTON_TONES, type ButtonTone, TV_DESIGN_WIDTH } from '@raven/native/headless'
import { useIsFocused, useRoute } from 'expo-router'
import { type ComponentRef, memo, useEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, View } from 'react-native'

import { AreaTitleArt } from '@/layouts/AreaTitleArt'
import { FocusBand } from '@/layouts/FocusBand'
import { useOpenerFocus, useOpeningCard, useOpeningFocus } from '@/layouts/focus'
import { useToneStyles } from '@/layouts/formStyles'
import { useMeasuredWidth } from '@/layouts/gridScaffold'
import { HERO_HEIGHT, HERO_PADDING, HeroBackdrops } from '@/layouts/HeroBackdrops.focus'
import { HeroBar } from '@/layouts/HeroBar.focus'
import {
  HERO_COPY,
  HERO_MS,
  type HeroKit,
  type HeroTurn,
  type HomeHeroProps,
  TITLE_SIZES,
  type TitleSize,
  nextTurn,
  titleSizeOf,
} from '@/layouts/heroKit'
import { isSameDrawing } from '@/layouts/sameDrawing'
import { ShelfSlot } from '@/layouts/ShelfSlot'
import { useSideMenuRoom } from '@/layouts/SideMenu.focus'
import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { useEased } from '@/layouts/useEased'
import type { HeroSlide } from '@/queries/heroSlides'
import { useReduceMotion } from '@/stores/reduceMotion'
import { HOME_BANDS, raiseShelf } from '@/stores/shelfBands'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

// How long a title's words take to come up.
const WORDS_MS = 400

// The room title art covers, whatever its shape, and the widest it runs.
const LOGO = { area: tvSize(300) * tvSize(200), maxWidth: tvSize(760) } as const

const LINE_WIDTH = tvSize(860)

const TITLE_FONT_SIZES = {
  [TITLE_SIZES.display]: tvSize(76),
  [TITLE_SIZES.long]: tvSize(60),
  [TITLE_SIZES.longest]: tvSize(46),
} as const satisfies Record<TitleSize, number>

type WordsProps = { slide: HeroSlide }

// The title up: its art, or its name where it has none, and its line, fading in as it comes.
const Words = ({ slide }: WordsProps) => {
  const [opacity] = useState(() => new Animated.Value(0))
  useEased({ value: opacity, toValue: 1, duration: WORDS_MS })
  const styles = usePictureStyles()
  const titleSize = TITLE_FONT_SIZES[titleSizeOf(slide.title)]
  return (
    <Animated.View style={[styles.words, { opacity }]}>
      <View accessibilityLabel={slide.title} accessibilityRole="header" accessible>
        <AreaTitleArt
          area={LOGO.area}
          logo={slide.logo}
          maxWidth={LOGO.maxWidth}
          name={slide.title}
          textStyle={[styles.title, { fontSize: titleSize, lineHeight: titleSize * 1.1 }]}
        />
      </View>
      {slide.line !== null && (
        <Text numberOfLines={2} style={styles.line}>
          {slide.line}
        </Text>
      )}
    </Animated.View>
  )
}

type HeroButtonProps = {
  place: string
  label: string
  icon: IconName | null
  text: string
  tone: ButtonTone
  isPreferred?: boolean
  onFocused: () => void
  onBlurred: () => void
  onPress: () => void
}

/**
 * A button in the hero, as the item page's actions: its icon with its few words, filled in the
 * primary tone for Play, ringed while focused. Pressed, it remembers itself as the opener, so
 * Back lands on it again.
 */
const HeroButton = ({
  place,
  label,
  icon,
  text,
  tone,
  isPreferred = false,
  onFocused,
  onBlurred,
  onPress,
}: HeroButtonProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { remember } = useOpenerFocus({ place, shelf: HOME_BANDS.hero, view })
  // Asks for Play once it is drawn, where Home opens on it.
  useOpeningCard({ view, isAsked: isPreferred, place, shelf: HOME_BANDS.hero })
  const { settle } = useOpeningFocus()
  const styles = usePictureStyles()
  const toneStyles = useToneStyles({ isOverPicture: true })
  const palette = useTheme((theme) => theme.overPicture)
  const colour = tone === BUTTON_TONES.primary ? palette.onAccent : palette.text
  return (
    <Pressable
      ref={view}
      accessibilityLabel={label}
      accessibilityRole="button"
      hasTVPreferredFocus={isPreferred}
      onBlur={onBlurred}
      onFocus={() => {
        settle()
        onFocused()
      }}
      onPress={() => {
        remember()
        onPress()
      }}
      style={({ focused }) => [
        styles.button,
        toneStyles[tone].button,
        focused && styles.focusedButton,
      ]}
    >
      {({ focused }) => (
        <>
          {icon !== null && (
            <Icon colour={colour} isFocused={focused} name={icon} size={TV_SIZES.textLg} />
          )}
          <Text style={[styles.buttonLabel, toneStyles[tone].label]}>{text}</Text>
        </>
      )}
    </Pressable>
  )
}

/**
 * Home's hero on a TV, a billboard: one title at a time across the page, from the side menu to
 * the screen's edge, its art, its line, Play and Details over its backdrop, and along the foot a
 * bar with a piece for each title the server features, any number of them. It moves on every few
 * seconds while the remote is elsewhere and Home is in front, and holds still while the remote is
 * on it, or when the system asks for less motion. On the bar, left and right step through the
 * titles. Play takes the remote's focus as Home opens, and the hero stands whole at the top of
 * the view whenever the remote is on it.
 */
const HomeHeroBody = ({ slides, onOpen, isPreferred }: HomeHeroProps) => {
  const count = slides.length
  const screen = useRoute().key
  const [turn, setTurn] = useState<HeroTurn>({ at: 0, from: null })
  const [isFocusedIn, setFocusedIn] = useState(false)
  const isReduced = useReduceMotion((state) => state.isReduced)
  const isInFront = useIsFocused()
  const { isOpening } = useOpeningFocus()
  const menuRoom = useSideMenuRoom()
  const { width, onLayout } = useMeasuredWidth({ fallback: tvSize(TV_DESIGN_WIDTH) - menuRoom })
  const styles = usePictureStyles()
  const at = turn.at % Math.max(count, 1)
  const isHeld = isReduced || isFocusedIn || !isInFront || count < 2

  useEffect(() => {
    if (isHeld) return undefined
    const timer = setTimeout(() => setTurn(nextTurn({ at, count })), HERO_MS)
    return () => clearTimeout(timer)
  }, [isHeld, at, count])

  const slide = slides[at]
  if (slide === undefined) return null

  const { play } = slide
  const reach = () => {
    setFocusedIn(true)
    raiseShelf({ screen, shelf: HOME_BANDS.hero })
  }
  const leave = () => setFocusedIn(false)
  const pick = (index: number) => {
    reach()
    if (index !== at) setTurn({ at: index, from: at })
  }

  return (
    <ShelfSlot shelf={HOME_BANDS.hero}>
      <View accessibilityLabel={HERO_COPY.featured} onLayout={onLayout} style={styles.hero}>
        <HeroBackdrops slides={slides} turn={{ at, from: turn.from }} width={width} />
        <Words key={slide.key} slide={slide} />
        <FocusBand>
          <View style={styles.buttons}>
            {play !== null && (
              <HeroButton
                icon={APP_ICONS.play}
                isPreferred={isOpening && isPreferred}
                label={HERO_COPY.playTitle(slide.title)}
                onBlurred={leave}
                onFocused={reach}
                onPress={() => onOpen(play)}
                place="hero/play"
                text={HERO_COPY.play}
                tone={BUTTON_TONES.primary}
              />
            )}
            <HeroButton
              icon={null}
              isPreferred={isOpening && isPreferred && play === null}
              label={HERO_COPY.detailsOf(slide.title)}
              onBlurred={leave}
              onFocused={reach}
              onPress={() => onOpen(slide.details)}
              place="hero/details"
              text={HERO_COPY.details}
              tone={BUTTON_TONES.quiet}
            />
            <Text numberOfLines={1} style={styles.facts}>
              {[slide.eyebrow, ...slide.facts].join(HERO_COPY.separator)}
            </Text>
          </View>
        </FocusBand>
        {count > 1 && (
          <HeroBar at={at} onBlurred={leave} onOpen={onOpen} onPick={pick} slides={slides} />
        )}
      </View>
    </ShelfSlot>
  )
}

const HomeHero = memo(HomeHeroBody, isSameDrawing<HomeHeroProps>)

export const focusHero: HeroKit = { HomeHero, hasTitleArt: true }

const usePictureStyles = pictureStyles((colours) =>
  StyleSheet.create({
    hero: {
      height: HERO_HEIGHT,
      justifyContent: 'flex-end',
      gap: tvSize(20),
      paddingHorizontal: HERO_PADDING,
      paddingBottom: tvSize(28),
      overflow: 'hidden',
      backgroundColor: colours.ground,
    },
    words: { gap: tvSize(20), alignItems: 'flex-start' },
    title: { color: colours.text, maxWidth: LINE_WIDTH },
    line: {
      color: colours.text,
      fontSize: TV_SIZES.textLg,
      lineHeight: TV_SIZES.textLg * LINE_RATIO,
      maxWidth: LINE_WIDTH,
    },
    buttons: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space2 },
    button: {
      minHeight: TV_SIZES.controlLarge,
      minWidth: TV_SIZES.controlLarge,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: TV_SIZES.space2,
      paddingHorizontal: TV_SIZES.space4,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
    },
    focusedButton: { borderColor: colours.text },
    buttonLabel: { fontSize: TV_SIZES.textLg, fontWeight: 'bold' },
    facts: {
      flexShrink: 1,
      color: colours.muted,
      fontSize: TV_SIZES.text,
      paddingLeft: TV_SIZES.space3,
    },
  }),
)
