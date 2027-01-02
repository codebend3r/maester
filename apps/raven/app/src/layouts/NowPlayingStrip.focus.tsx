import type { IconName } from '@raven/ui/iconDrawings'
import { useRootNavigationState } from 'expo-router'
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react'
import {
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  type TVRemoteEvent,
  View,
  useTVEventHandler,
} from 'react-native'
import { BUTTON_TONES, REMOTE_KEYS, pressedKeyOf } from '@raven/native/headless'

import { useToneStyles } from '@/layouts/formStyles'
import { type IsInFront, useReturnAsks } from '@/layouts/focus'
import { frontRouteKeyOf } from '@/layouts/frontRoute'
import { Icon } from '@raven/native'
import { MUSIC_COPY } from '@/layouts/copy'
import { type NowPlayingStripProps, toggleLabelOf } from '@/layouts/musicKit'
import { Cover, useMusicStyles } from '@/layouts/MusicParts.focus'
import { FocusQualityLine } from '@/layouts/QualityLine'
import { Text } from '@/layouts/Text'
import { requestTVFocus } from '@/layouts/tvFocus'
import { useLastFocus } from '@/stores/lastFocus'
import { useMusicStarts } from '@/stores/musicStarts'
import { isOpeningIn, rememberOpener, takeOpener, useScreenFocus } from '@/stores/screenFocus'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

// The cover in the strip under the screens.
const STRIP_COVER = tvSize(88)

// The strip's place, as the screen in front remembers what opened Now Playing.
const STRIP_PLACE = 'now-playing-strip'

// Hands the remote back to where it was before the strip took it, when a control noted itself.
const focusBack = (): void => {
  const back = useLastFocus.getState().view
  if (back !== null) requestTVFocus(back)
}

type StripRemoteProps = { isOn: () => boolean }

/**
 * Down while the remote is on the strip goes back to where it was before the strip took it, the
 * control that started the music; with none noted, the platform moves it as it would. One
 * listener for the strip's life, as the player's chrome keeps.
 */
const useBackDown = ({ isOn }: StripRemoteProps) => {
  const latest = useRef(isOn)
  useEffect(() => {
    latest.current = isOn
  })
  const [listener] = useState(() => (event: TVRemoteEvent) => {
    if (latest.current() && pressedKeyOf(event) === REMOTE_KEYS.down) focusBack()
  })
  useTVEventHandler(listener)
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      paddingHorizontal: TV_GUTTER,
      paddingVertical: TV_SIZES.space2,
      backgroundColor: colours.raised,
    },
    stripMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      padding: TV_SIZES.space1,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    stripWords: { flex: 1 },
    /**
     * A sliver down the screen's left edge, left of every control, that hands the remote to the
     * strip: Left from the leftmost control on any screen finds it and lands on the strip.
     */
    leftEdge: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 1 },
    stripTitle: { color: colours.text, fontSize: TV_SIZES.textLg },
  }),
)

/**
 * Whether the strip may take the remote's focus, and the key of the screen in front. The strip
 * sits outside the screens, so it stays out of reach while the screen in front still gives its
 * opening focus: tvOS would otherwise be free to open a screen on it.
 */
const useStripFocus = (): { canFocus: boolean; front: string | null } => {
  const front = frontRouteKeyOf({ state: useRootNavigationState() })
  const canFocus = useScreenFocus(
    (state) => front !== null && !isOpeningIn({ state, screen: front }),
  )
  return { canFocus, front }
}

type StripButtonProps = {
  label: string
  icon: IconName
  canFocus: boolean
  onPress: () => void
  onFocus: () => void
  onBlur: () => void
}

// Play or Pause, Next, or the X that stops the music, on a quiet plate beside the strip's words.
const StripButton = ({ label, icon, canFocus, onPress, onFocus, onBlur }: StripButtonProps) => {
  const music = useMusicStyles()
  const plateStyles = useToneStyles()
  const text = useTheme((theme) => theme.palette.text)
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      focusable={canFocus}
      onBlur={onBlur}
      onFocus={onFocus}
      onPress={onPress}
      style={({ focused }) => [
        music.action,
        plateStyles[BUTTON_TONES.quiet].button,
        focused && music.focused,
      ]}
    >
      {({ focused }) => (
        <Icon colour={text} isFocused={focused} name={icon} size={TV_SIZES.textXl} />
      )}
    </Pressable>
  )
}

/**
 * The strip across the top of a TV while a track plays, outside every screen, so it stays put
 * however far down a page the remote goes: the cover, the title and artists, pressed to open Now
 * Playing, with the format and quality of what plays, beside Play or Pause, Next and an X that
 * stops the music and closes the strip, sending the remote back to where it was before the strip
 * took it. Up from a screen's top row reaches it, and so does Left from a screen's leftmost
 * control. Back from Now Playing lands on it again, as a card's screen lands on the card.
 */
export const NowPlayingStrip = ({
  title,
  artists,
  cover,
  quality,
  isPlaying,
  onOpen,
  onToggle,
  onNext,
  onClose,
}: NowPlayingStripProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  // Whether the remote is on one of the strip's controls.
  const focusedOn = useRef(0)
  const music = useMusicStyles()
  const styles = useStyles()
  const { canFocus, front } = useStripFocus()
  // The left edge's guide sends the remote to the strip's main plate once that is drawn.
  const [destinations, setDestinations] = useState<ComponentRef<typeof Pressable>[]>([])
  useEffect(() => {
    if (view.current !== null) setDestinations([view.current])
  }, [])
  // The strip is gone while Now Playing is in front, so it is drawn afresh on the way back.
  useEffect(() => {
    if (front !== null) takeOpener({ screen: front, card: STRIP_PLACE })
  }, [front])
  const latestFront = useRef(front)
  useEffect(() => {
    latestFront.current = front
  })
  const isInFront = useCallback<IsInFront>(({ screen }) => latestFront.current === screen, [])
  useReturnAsks({ screen: front, card: STRIP_PLACE, view, isInFront })
  // Music started: the remote goes up to the strip, to pause or skip at once.
  const startCount = useMusicStarts((starts) => starts.started)
  const met = useMusicStarts((starts) => starts.met)
  const meet = useMusicStarts((starts) => starts.meet)
  useEffect(() => {
    if (startCount <= met || !canFocus) return
    meet(startCount)
    requestTVFocus(view.current)
  }, [startCount, met, meet, canFocus])
  useBackDown({ isOn: () => focusedOn.current > 0 })
  const heard = {
    onFocus: () => {
      focusedOn.current += 1
    },
    onBlur: () => {
      focusedOn.current = Math.max(0, focusedOn.current - 1)
    },
  }
  return (
    <>
      <TVFocusGuideView
        destinations={destinations}
        enabled={canFocus && destinations.length > 0}
        style={styles.leftEdge}
      />
      <View style={styles.strip}>
        <Pressable
          ref={view}
          {...heard}
          accessibilityLabel={MUSIC_COPY.openNowPlaying}
          accessibilityRole="button"
          accessibilityValue={quality === null ? undefined : { text: quality.label }}
          focusable={canFocus}
          onPress={() => {
            if (front !== null) rememberOpener({ screen: front, card: STRIP_PLACE, shelf: null })
            onOpen()
          }}
          style={({ focused }) => [styles.stripMain, focused && music.focused]}
        >
          <Cover cover={cover} size={STRIP_COVER} title={title} />
          <View style={styles.stripWords}>
            <Text numberOfLines={1} style={styles.stripTitle}>
              {title}
            </Text>
            <Text numberOfLines={1} style={music.muted}>
              {artists}
            </Text>
          </View>
          {quality !== null && <FocusQualityLine isInControl quality={quality} />}
        </Pressable>
        <StripButton
          {...heard}
          canFocus={canFocus}
          icon={isPlaying ? APP_ICONS.pause : APP_ICONS.play}
          label={toggleLabelOf(isPlaying)}
          onPress={onToggle}
        />
        <StripButton
          {...heard}
          canFocus={canFocus}
          icon={APP_ICONS.skipNext}
          label={MUSIC_COPY.next}
          onPress={onNext}
        />
        <StripButton
          {...heard}
          canFocus={canFocus}
          icon={APP_ICONS.close}
          label={MUSIC_COPY.closePlayer}
          onPress={() => {
            // The strip goes with the music, so the remote is handed back before it does.
            focusBack()
            onClose()
          }}
        />
      </View>
    </>
  )
}
