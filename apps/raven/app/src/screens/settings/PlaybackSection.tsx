import { VIDEO_QUALITIES } from '@raven/core'
import {
  AUTOPLAY_COUNTDOWN_SECONDS,
  CONTROLS_LINGER_SECONDS,
  HEIGHT_CHOICES,
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  usePlayerPrefs,
} from '@raven/ui/headless'

import { SettingsChoice, SettingsGroup, SettingsSlider, SettingsToggle } from '@/layouts'
import { heightChooserOf, heightKeyOf, optionsFrom } from '@/screens/settings/options'
import { useAppPrefs } from '@/stores/appPrefs'

const { quality: QUALITY, upNext: UP_NEXT, player: PLAYER } = SETTING_ROWS

const VIDEO_OPTIONS = optionsFrom({
  values: Object.values(VIDEO_QUALITIES),
  words: SETTING_CHOICES.videoQuality,
})

const AWAY_OPTIONS = optionsFrom({
  values: HEIGHT_CHOICES,
  words: SETTING_CHOICES.maxHeight,
})

// How far one press of the remote moves each: the countdown runs to a minute, so by five.
const COUNTDOWN_STEP = 5
const LINGER_STEP = 1

// How large a picture this device asks for, at home and away, and whether the server may convert for it.
const QualityGroup = () => {
  const videoQuality = usePlayerPrefs((prefs) => prefs.videoQuality)
  const setVideoQuality = usePlayerPrefs((prefs) => prefs.setVideoQuality)
  const awayMaxHeight = useAppPrefs((prefs) => prefs.awayMaxHeight)
  const shouldPreferDirectPlay = useAppPrefs((prefs) => prefs.shouldPreferDirectPlay)
  const isTranscodeAllowed = useAppPrefs((prefs) => prefs.isTranscodeAllowed)
  const change = useAppPrefs((prefs) => prefs.change)
  return (
    <SettingsGroup heading={QUALITY.heading} scope={SETTING_SCOPES.device}>
      {/* A quality is reached by converting, so there is none to choose while that is off. */}
      <SettingsChoice
        hint={QUALITY.videoHint}
        isDisabled={!isTranscodeAllowed}
        label={QUALITY.video}
        onChoose={setVideoQuality}
        options={VIDEO_OPTIONS}
        value={videoQuality}
      />
      <SettingsChoice
        hint={QUALITY.awayHint}
        label={QUALITY.away}
        onChoose={heightChooserOf({ set: (height) => change({ awayMaxHeight: height }) })}
        options={AWAY_OPTIONS}
        value={heightKeyOf(awayMaxHeight)}
      />
      <SettingsToggle
        hint={QUALITY.originalHint}
        isOn={shouldPreferDirectPlay}
        label={QUALITY.original}
        onToggle={(isOn) => change({ shouldPreferDirectPlay: isOn })}
      />
      <SettingsToggle
        hint={QUALITY.conversionHint}
        isOn={isTranscodeAllowed}
        label={QUALITY.conversion}
        onToggle={(isOn) => change({ isTranscodeAllowed: isOn })}
      />
    </SettingsGroup>
  )
}

// What happens as one video ends and the next begins.
const UpNextGroup = () => {
  const isAutoplayOn = usePlayerPrefs((prefs) => prefs.autoplay)
  const setAutoplay = usePlayerPrefs((prefs) => prefs.setAutoplay)
  const countdown = usePlayerPrefs((prefs) => prefs.autoplayCountdownSeconds)
  const setCountdown = usePlayerPrefs((prefs) => prefs.setAutoplayCountdownSeconds)
  const shouldSkipIntro = usePlayerPrefs((prefs) => prefs.autoSkipIntro)
  const setAutoSkipIntro = usePlayerPrefs((prefs) => prefs.setAutoSkipIntro)
  return (
    <SettingsGroup heading={UP_NEXT.heading} scope={SETTING_SCOPES.device}>
      <SettingsToggle
        hint={UP_NEXT.autoplayHint}
        isOn={isAutoplayOn}
        label={UP_NEXT.autoplay}
        onToggle={setAutoplay}
      />
      <SettingsSlider
        format={UP_NEXT.secondsFor}
        hint={UP_NEXT.countdownHint}
        label={UP_NEXT.countdown}
        onChange={setCountdown}
        range={AUTOPLAY_COUNTDOWN_SECONDS}
        step={COUNTDOWN_STEP}
        value={countdown}
      />
      <SettingsToggle
        hint={UP_NEXT.skipIntrosHint}
        isOn={shouldSkipIntro}
        label={UP_NEXT.skipIntros}
        onToggle={setAutoSkipIntro}
      />
    </SettingsGroup>
  )
}

const PlayerGroup = () => {
  const linger = usePlayerPrefs((prefs) => prefs.controlsLingerSeconds)
  const setLinger = usePlayerPrefs((prefs) => prefs.setControlsLingerSeconds)
  return (
    <SettingsGroup heading={PLAYER.heading} scope={SETTING_SCOPES.device}>
      <SettingsSlider
        format={UP_NEXT.secondsFor}
        hint={PLAYER.lingerHint}
        label={PLAYER.linger}
        onChange={setLinger}
        range={CONTROLS_LINGER_SECONDS}
        step={LINGER_STEP}
        value={linger}
      />
    </SettingsGroup>
  )
}

// How video plays on this device; each device keeps its own.
export const PlaybackSection = () => (
  <>
    <QualityGroup />
    <UpNextGroup />
    <PlayerGroup />
  </>
)

export const PlaybackValue = () =>
  SETTING_CHOICES.videoQuality[usePlayerPrefs((prefs) => prefs.videoQuality)].label
