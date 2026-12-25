import { STUDIOS_COPY, STEPS, type Step } from '@raven/core'
import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { StudioArt } from '@/layouts/StudioArt'
import { StudioLogo } from '@/layouts/StudioLogo'
import { Text } from '@/layouts/Text'
import { STEP_LOOKS, type StudioLayoutProps } from '@/layouts/studioKit'
import type { StudioStepFace } from '@/queries/studioCards'
import { OPACITIES, SIZES, STUDIO_COLOURS } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { studioGroundOf } from '@/theme/studioGround'
import { pictureStyles, useTheme } from '@/theme/useTheme'

// The top of the page by whether the window is wide: how much of the window it takes, its logo's box and its art.
const HEROES = {
  narrow: {
    share: 0.66,
    most: 560,
    logo: { width: 240, height: 110 },
    art: { height: 0.68, posters: 2, share: 1 },
  },
  wide: {
    share: 0.62,
    most: 620,
    logo: { width: 340, height: 130 },
    art: { height: 1, posters: 3, share: 0.78 },
  },
} as const

// The least the top of the page stands, so all it holds fits on a phone held sideways.
const HERO_LEAST = 440

const STEP_LOGO = { width: 84, height: 26 } as const

const STEP_HEIGHT = 48

type GlassButtonProps = { icon: IconName; label: string; text?: string; onPress: () => void }

// A way off the page, on the picture's dark glass: its icon, and its words where there is room.
const GlassButton = ({ icon, label, text, onPress }: GlassButtonProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={SIZES.space1}
      onPress={onPress}
      style={({ pressed }) => [styles.glass, styles.way, pressed && styles.pressed]}
    >
      <Icon colour={colour} name={icon} size={SIZES.textLg} />
      {text !== undefined && <Text style={styles.wayText}>{text}</Text>}
    </Pressable>
  )
}

type StudioWaysProps = Pick<StudioLayoutProps, 'onAll' | 'onClose'> & { isWide: boolean }

// The ways off the page, over its top corners however far it is scrolled or swiped.
export const StudioWays = ({ onAll, onClose, isWide }: StudioWaysProps) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.ways,
        {
          top: insets.top + SIZES.space2,
          left: insets.left + SIZES.space3,
          right: insets.right + SIZES.space3,
        },
      ]}
    >
      <GlassButton
        icon={APP_ICONS.grid}
        label={STUDIOS_COPY.allStudios}
        onPress={onAll}
        text={STUDIOS_COPY.allStudios}
      />
      <GlassButton
        icon={APP_ICONS.close}
        label={STUDIOS_COPY.close}
        onPress={onClose}
        text={isWide ? STUDIOS_COPY.close : undefined}
      />
    </View>
  )
}

type PlayButtonProps = { play: NonNullable<StudioLayoutProps['play']>; isWide: boolean }

const PlayButton = ({ play, isWide }: PlayButtonProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={STUDIOS_COPY.playSomething}
      accessibilityRole="button"
      accessibilityState={{ busy: play.isWaiting }}
      onPress={play.onPress}
      style={({ pressed }) => [styles.play, isWide && styles.playWide, pressed && styles.pressed]}
    >
      <Icon colour={STUDIO_COLOURS.base} name={APP_ICONS.play} size={SIZES.textLg} />
      <Text style={styles.playText}>{STUDIOS_COPY.playSomething}</Text>
    </Pressable>
  )
}

type StepButtonProps = {
  studio: StudioStepFace
  step: Step
  isWide: boolean
  onStep: (step: Step) => void
}

// The studio before or after, by its logo.
const StepButton = ({ studio, step, isWide, onStep }: StepButtonProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const { labelOf, before, after } = STEP_LOOKS[step]
  return (
    <Pressable
      accessibilityLabel={labelOf(studio.face.name)}
      accessibilityRole="button"
      onPress={() => onStep(step)}
      style={({ pressed }) => [
        styles.glass,
        styles.step,
        !isWide && styles.stepFilling,
        pressed && styles.pressed,
      ]}
    >
      {before !== null && <Icon colour={colour} name={before} size={SIZES.text} />}
      <View style={[styles.stepLogo, !isWide && styles.stepLogoFilling]}>
        <StudioLogo box={STEP_LOGO} studio={studio.face} />
      </View>
      {after !== null && <Icon colour={colour} name={after} size={SIZES.text} />}
    </Pressable>
  )
}

type StudioHeroProps = Pick<StudioLayoutProps, 'studio' | 'play'> & {
  isWide: boolean
  onStep: (step: Step) => void
}

/**
 * The top of a studio's page: its logo as large as a title over art from its titles, what it
 * holds, something of it to play, and the studios before and after it. A phone stacks them; a
 * wide window stands them in a row under the logo.
 */
export const StudioHero = ({ studio, play, isWide, onStep }: StudioHeroProps) => {
  const styles = useStyles()
  const window = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const look = isWide ? HEROES.wide : HEROES.narrow
  const height = Math.max(HERO_LEAST, Math.min(window.height * look.share, look.most))
  const counts = <Text style={styles.counts}>{studio.counts}</Text>
  return (
    <View
      style={[
        styles.hero,
        {
          minHeight: height,
          paddingTop: insets.top + SIZES.space8,
          paddingLeft: insets.left + SIZES.space3,
          paddingRight: insets.right + SIZES.space3,
        },
      ]}
    >
      <StudioArt
        behind={studio.behind}
        ground={studioGroundOf(studio.face.tint)}
        height={height * look.art.height}
        most={look.art.posters}
        share={look.art.share}
        width={window.width}
      />
      <View accessibilityLabel={studio.face.name} accessibilityRole="header" accessible>
        <StudioLogo box={look.logo} isLeading studio={studio.face} />
      </View>
      {!isWide && counts}
      <View style={isWide ? styles.controlsWide : styles.controls}>
        {play !== null && <PlayButton isWide={isWide} play={play} />}
        {isWide && <View style={styles.countsWide}>{counts}</View>}
        {studio.steps !== null && (
          <View accessibilityLabel={STUDIOS_COPY.changeStudio} style={styles.steps}>
            <StepButton
              isWide={isWide}
              onStep={onStep}
              step={STEPS.previous}
              studio={studio.steps.previous}
            />
            <StepButton
              isWide={isWide}
              onStep={onStep}
              step={STEPS.next}
              studio={studio.steps.next}
            />
          </View>
        )}
      </View>
    </View>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    pressed: { opacity: OPACITIES.pressed },
    glass: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: SIZES.radiusPill,
      backgroundColor: colours.raised,
    },
    ways: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
    way: {
      gap: SIZES.space2,
      minWidth: SIZES.fieldHeight,
      minHeight: SIZES.fieldHeight,
      paddingHorizontal: SIZES.space3,
    },
    wayText: { color: colours.text, fontSize: SIZES.textSm, fontWeight: '600' },
    hero: { justifyContent: 'flex-end', gap: SIZES.space3, paddingBottom: SIZES.space2 },
    counts: { color: colours.text, fontSize: SIZES.text },
    countsWide: { flex: 1 },
    controls: { gap: SIZES.space3 },
    controlsWide: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space3 },
    play: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SIZES.space2,
      minHeight: STEP_HEIGHT,
      borderRadius: SIZES.radiusPill,
      backgroundColor: colours.text,
    },
    playWide: { paddingHorizontal: SIZES.space4 },
    playText: { color: STUDIO_COLOURS.base, fontSize: SIZES.text, fontWeight: 'bold' },
    steps: { flexDirection: 'row', gap: SIZES.space2 },
    step: { minHeight: STEP_HEIGHT, gap: SIZES.space2, paddingHorizontal: SIZES.space3 },
    stepFilling: { flex: 1 },
    stepLogo: { alignItems: 'center' },
    // Only in a button of a set width: in one as wide as its logo, it would take the whole window.
    stepLogoFilling: { flexGrow: 1 },
  }),
)
