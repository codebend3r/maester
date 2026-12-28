import { usePlayerPrefs } from '@raven/ui/headless'
import { volumeIconOf } from '@raven/ui/iconDrawings'
import { useState } from 'react'
import { type GestureResponderEvent, View } from 'react-native'

import { IconButton } from '@/layouts/PlayerButtons.touch'
import { ICON_SIZES, useTouchChromeStyles } from '@/layouts/PlayerChromeStyles.touch'
import { PLAYER_COPY } from '@/layouts/playerKit'
import { VOLUME_ACTION_LIST, volumeAfterAction, volumeAtY } from '@/layouts/volumeKit'

type VolumeSliderProps = { shown: number; onVolume: (volume: number) => void }

/**
 * The volume as a line standing up, on a glass plate over its speaker: full at the top, silent at
 * the foot, set by a finger anywhere on it. VoiceOver reads it as a percentage and moves it by a
 * swipe.
 */
const VolumeSlider = ({ shown, onVolume }: VolumeSliderProps) => {
  const [height, setHeight] = useState(0)
  const styles = useTouchChromeStyles()
  const drag = (event: GestureResponderEvent) =>
    onVolume(volumeAtY({ y: event.nativeEvent.locationY, height }))
  const share: `${number}%` = `${shown * 100}%`
  return (
    <View
      accessible
      accessibilityActions={VOLUME_ACTION_LIST}
      accessibilityLabel={PLAYER_COPY.volume}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
      onAccessibilityAction={({ nativeEvent }) =>
        onVolume(volumeAfterAction({ volume: shown, name: nativeEvent.actionName }))
      }
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={drag}
      onResponderMove={drag}
      onStartShouldSetResponder={() => true}
      style={styles.volumeSlider}
    >
      <View pointerEvents="none" style={styles.volumeLine}>
        <View style={[styles.volumeFilled, { height: share }]} />
      </View>
      <View pointerEvents="none" style={[styles.volumeThumb, { bottom: share }]} />
    </View>
  )
}

type VolumeControlProps = {
  // Whether the controls are up: the slider goes with them.
  isShown: boolean
}

/**
 * The speaker, which mutes, in a slot of its own width. Held, it opens the volume slider standing
 * over it, which a second hold, or the controls going, puts away; so the slider never lies over
 * the glass icons beside it, as the web's horizontal one did at full volume.
 */
export const VolumeControl = ({ isShown }: VolumeControlProps) => {
  const [isOpen, setOpen] = useState(false)
  const [wasShown, setWasShown] = useState(isShown)
  const styles = useTouchChromeStyles()
  const volume = usePlayerPrefs((prefs) => prefs.volume)
  const isMuted = usePlayerPrefs((prefs) => prefs.muted)
  const setVolume = usePlayerPrefs((prefs) => prefs.setVolume)
  // The slider goes with the controls, settled as they change rather than a render later.
  if (wasShown !== isShown) {
    setWasShown(isShown)
    if (!isShown) setOpen(false)
  }
  const shown = isMuted ? 0 : volume
  return (
    <View pointerEvents="box-none" style={styles.volumeSlot}>
      {isOpen && (
        <View style={styles.volumePlate}>
          <VolumeSlider
            onVolume={(next) => setVolume({ volume: next, muted: false })}
            shown={shown}
          />
        </View>
      )}
      <IconButton
        hold={{
          label: PLAYER_COPY.volumeAction,
          hint: PLAYER_COPY.volumeHint,
          onHold: () => setOpen((open) => !open),
        }}
        icon={volumeIconOf({ volume, isMuted })}
        label={isMuted ? PLAYER_COPY.unmute : PLAYER_COPY.mute}
        onPress={() => setVolume({ volume, muted: !isMuted })}
        size={ICON_SIZES.pill}
      />
    </View>
  )
}
