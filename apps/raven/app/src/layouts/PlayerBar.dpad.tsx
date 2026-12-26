import type { SkipStep } from '@raven/core'
import { useState } from 'react'
import { View } from 'react-native'

import type { IntroOffer } from '@/layouts/introOffer'
import { type Focusable, PillButton, RoundButton } from '@/layouts/PlayerButtons.dpad'
import { ChaptersButton } from '@/layouts/PlayerChapters.dpad'
import { useDpadChromeStyles } from '@/layouts/PlayerChromeStyles.dpad'
import { TrackButton } from '@/layouts/PlayerMenu.dpad'
import {
  PLAYER_COPY,
  type PlayerChromeProps,
  SKIP_DIRECTIONS,
  SKIP_ICONS,
  SKIP_SECONDS,
} from '@/layouts/playerKit'
import { APP_ICONS } from '@/theme/icons'

// The two groups of buttons on the d-pad player's bar: the transport and the settings.

// A skip either way, by the chrome's one ladder.
export type SkipBy = (direction: SkipStep['direction']) => void

type TransportButtonsProps = Pick<PlayerChromeProps, 'transport' | 'next' | 'previous'> & {
  onSkip: SkipBy
  play: Focusable
  // Whether the controls come up on Play or Pause, rather than on the line after a seek.
  isPlayPreferred: boolean
}

/**
 * Back to the start, skip back, Play or Pause, skip forward, and the next episode or film, whose
 * room is kept where there is none.
 */
export const TransportButtons = ({
  transport,
  next,
  previous,
  onSkip,
  play,
  isPlayPreferred,
}: TransportButtonsProps) => {
  // On the player's first appearance the screen is still sliding in, when only the preferred focus takes.
  const [isOpening, setOpening] = useState(true)
  const styles = useDpadChromeStyles()
  return (
    <View style={styles.transport}>
      {transport !== null && (
        <>
          <RoundButton
            icon={APP_ICONS.skipPrevious}
            label={previous?.label ?? PLAYER_COPY.restart}
            onPress={previous?.onPlay ?? (() => transport.onSeek(0))}
          />
          <RoundButton
            icon={SKIP_ICONS[SKIP_DIRECTIONS.back]}
            label={PLAYER_COPY.back(SKIP_SECONDS)}
            onPress={() => onSkip(-1)}
            seconds={SKIP_SECONDS}
          />
          <RoundButton
            icon={transport.isPaused ? APP_ICONS.play : APP_ICONS.pause}
            isLarge
            isPreferred={isOpening && isPlayPreferred}
            label={transport.isPaused ? PLAYER_COPY.play : PLAYER_COPY.pause}
            onFocused={() => setOpening(false)}
            onPress={transport.onTogglePlay}
            view={play}
          />
          <RoundButton
            icon={SKIP_ICONS[SKIP_DIRECTIONS.forward]}
            label={PLAYER_COPY.forward(SKIP_SECONDS)}
            onPress={() => onSkip(1)}
            seconds={SKIP_SECONDS}
          />
        </>
      )}
      {next !== null && (
        <RoundButton icon={APP_ICONS.skipNext} label={next.label} onPress={next.onPlay} />
      )}
      {next === null && <View style={styles.noNext} />}
    </View>
  )
}

// The settings in the order they stand, each with its drawing and its name.
const SETTINGS = [
  { setting: 'audio', icon: APP_ICONS.volume, label: PLAYER_COPY.audio },
  { setting: 'subtitles', icon: APP_ICONS.captions, label: PLAYER_COPY.subtitles },
  { setting: 'quality', icon: APP_ICONS.settings, label: PLAYER_COPY.quality },
] as const

type SettingPickers = Pick<PlayerChromeProps, (typeof SETTINGS)[number]['setting']>

type SettingButtonsProps = Pick<PlayerChromeProps, 'transport' | 'chapters'> & {
  pickers: SettingPickers
  // Skip intro, after its card has prompted, while the video is still inside the intro; null otherwise.
  intro: IntroOffer | null
  onOpenChapters: () => void
  chaptersButton: Focusable
  onPicking: (isPicking: boolean) => void
  // How far the bar reaches up from the bottom of the screen, which the lists stand on.
  foot: number
}

// Skip intro while it lasts, then each setting there is to change, then the chapters.
export const SettingButtons = ({
  transport,
  pickers,
  intro,
  chapters,
  onOpenChapters,
  chaptersButton,
  onPicking,
  foot,
}: SettingButtonsProps) => {
  const styles = useDpadChromeStyles()
  return (
    <View style={styles.settings}>
      {intro !== null && <PillButton onPress={intro.onPress} text={intro.label} />}
      {SETTINGS.map(({ setting, icon, label }) => {
        const picker = pickers[setting]
        return (
          picker !== null && (
            <TrackButton
              key={setting}
              foot={foot}
              icon={icon}
              label={label}
              onPicking={onPicking}
              picker={picker}
            />
          )
        )
      })}
      {transport !== null && chapters.length > 0 && (
        <ChaptersButton
          chapters={chapters}
          onOpen={onOpenChapters}
          position={transport.position}
          view={chaptersButton}
        />
      )}
    </View>
  )
}
