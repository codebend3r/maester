import { STUDIOS_COPY, STEPS, type Step } from '@raven/core'
import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, type ReactNode, type RefObject, useRef } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { StudioArt } from '@/layouts/StudioArt'
import { StudioLogo } from '@/layouts/StudioLogo'
import { Text } from '@/layouts/Text'
import { useFocusOnMount, useOpeningFocus } from '@/layouts/focus'
import { STEP_LOOKS, type StudioLayoutProps } from '@/layouts/studioKit'
import type { StudioStepFace } from '@/queries/studioCards'
import { STUDIO_COLOURS } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { studioGroundOf } from '@/theme/studioGround'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

const HERO_HEIGHT = tvSize(700)

const HERO_LOGO = { width: tvSize(520), height: tvSize(190) } as const

// Three posters stand from the middle of the screen to its far edge.
const HERO_ART = { posters: 3, share: 0.78 } as const

const STEP_LOGO = { width: tvSize(140), height: tvSize(42) } as const

export type PlateView = ComponentRef<typeof Pressable>

type PlateProps = {
  label: string
  onPress: () => void
  // The page's one action, filled, and what the remote opens on: the view to send the remote back to. Left out for the rest.
  main?: RefObject<PlateView | null>
  isBusy?: boolean
  children: ReactNode
}

/**
 * A pill the remote moves to, ringed while focused: on the picture's dark glass, or filled as
 * the page's one action, which takes the opening focus and lets go once anything has had it.
 */
const Plate = ({ label, onPress, main, isBusy = false, children }: PlateProps) => {
  const own = useRef<PlateView>(null)
  const view = main ?? own
  const isMain = main !== undefined
  const styles = useStyles()
  const { isOpening, settle } = useOpeningFocus()
  const isPreferred = isMain && isOpening
  useFocusOnMount({ view, isAsked: isPreferred })
  return (
    <Pressable
      ref={view}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy: isBusy }}
      hasTVPreferredFocus={isPreferred}
      onFocus={settle}
      onPress={onPress}
      style={({ focused }) => [
        styles.ring,
        isMain ? styles.mainRing : styles.glass,
        focused && styles.focused,
      ]}
    >
      <View style={[styles.plate, isMain && styles.main]}>{children}</View>
    </Pressable>
  )
}

type WayProps = { icon: IconName; text: string; onPress: () => void }

// A way off the page, by its icon and its word.
const Way = ({ icon, text, onPress }: WayProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  return (
    <Plate label={text} onPress={onPress}>
      <Icon colour={colour} name={icon} size={TV_SIZES.textLg} />
      <Text style={styles.plateText}>{text}</Text>
    </Plate>
  )
}

type StepPlateProps = {
  studio: StudioStepFace
  step: Step
  onChange: StudioLayoutProps['onChange']
}

// The studio before or after, by its logo. The remote stays on the one it pressed, so it steps on and on.
const StepPlate = ({ studio, step, onChange }: StepPlateProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const { labelOf, before, after } = STEP_LOOKS[step]
  return (
    <Plate label={labelOf(studio.face.name)} onPress={() => onChange(studio.studioKey)}>
      {before !== null && <Icon colour={colour} name={before} size={TV_SIZES.textLg} />}
      <View style={styles.stepLogo}>
        <StudioLogo box={STEP_LOGO} studio={studio.face} />
      </View>
      {after !== null && <Icon colour={colour} name={after} size={TV_SIZES.textLg} />}
    </Plate>
  )
}

type StudioHeroProps = Pick<
  StudioLayoutProps,
  'studio' | 'play' | 'onChange' | 'onAll' | 'onClose'
> &
  Required<Pick<PlateProps, 'main'>>

/**
 * The top of the page: the ways off it at its corners, the logo as large as a title over art
 * from the studio's titles, then something of it to play, what it holds, and the studios either
 * side. Each row is a band, so Up and Down land on it from anywhere across the screen.
 */
export const StudioHero = ({ studio, play, main, onChange, onAll, onClose }: StudioHeroProps) => {
  const styles = useStyles()
  const { width } = useWindowDimensions()
  return (
    <View style={styles.hero}>
      <StudioArt
        behind={studio.behind}
        ground={studioGroundOf(studio.face.tint)}
        height={HERO_HEIGHT}
        most={HERO_ART.posters}
        share={HERO_ART.share}
        width={width}
      />
      <FocusBand>
        <View style={styles.ways}>
          <Way icon={APP_ICONS.grid} onPress={onAll} text={STUDIOS_COPY.allStudios} />
          <Way icon={APP_ICONS.close} onPress={onClose} text={STUDIOS_COPY.close} />
        </View>
      </FocusBand>
      <View style={styles.about}>
        <View accessibilityLabel={studio.face.name} accessibilityRole="header" accessible>
          <StudioLogo box={HERO_LOGO} isLeading studio={studio.face} />
        </View>
        <FocusBand>
          <View style={styles.controls}>
            {play !== null && (
              <Plate
                isBusy={play.isWaiting}
                label={STUDIOS_COPY.playSomething}
                main={main}
                onPress={play.onPress}
              >
                <Icon colour={STUDIO_COLOURS.base} name={APP_ICONS.play} size={TV_SIZES.textLg} />
                <Text style={[styles.plateText, styles.mainText]}>
                  {STUDIOS_COPY.playSomething}
                </Text>
              </Plate>
            )}
            <Text style={styles.counts}>{studio.counts}</Text>
            {studio.steps !== null && (
              <View style={styles.steps}>
                <StepPlate
                  onChange={onChange}
                  step={STEPS.previous}
                  studio={studio.steps.previous}
                />
                <StepPlate onChange={onChange} step={STEPS.next} studio={studio.steps.next} />
              </View>
            )}
          </View>
        </FocusBand>
      </View>
    </View>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    hero: {
      height: HERO_HEIGHT,
      justifyContent: 'space-between',
      paddingTop: TV_SIZES.space6,
      paddingHorizontal: TV_GUTTER,
      paddingBottom: TV_SIZES.space4,
    },
    ways: { flexDirection: 'row', justifyContent: 'space-between' },
    about: { gap: TV_SIZES.space4 },
    controls: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space4 },
    counts: { flex: 1, color: colours.text, fontSize: TV_SIZES.textLg },
    steps: { flexDirection: 'row', gap: TV_SIZES.space3 },
    stepLogo: { width: STEP_LOGO.width },
    ring: {
      borderRadius: TV_SIZES.radiusPill,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    glass: { backgroundColor: colours.raised },
    // The filled plate is the ring's own colour, so the ring stands off it with the ground between.
    mainRing: { padding: TV_SIZES.space0 },
    focused: { borderColor: colours.text },
    plate: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: TV_SIZES.space2,
      minHeight: TV_SIZES.controlLarge,
      paddingHorizontal: TV_SIZES.space4,
      borderRadius: TV_SIZES.radiusPill,
    },
    main: { backgroundColor: colours.text },
    plateText: { color: colours.text, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    mainText: { color: STUDIO_COLOURS.base },
  }),
)
