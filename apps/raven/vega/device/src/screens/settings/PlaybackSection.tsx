import { VIDEO_QUALITIES } from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES, usePlayerPrefs } from '@raven/ui/settings'

import { ChoiceRow, StepRow, SwitchRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import type { Nudge } from '@/item/ratingSheet'
import { useDeviceChoices } from '@/prefs/prefs'

const { quality: QUALITY, upNext: UP_NEXT, player: PLAYER } = SETTING_ROWS

const VIDEO_QUALITY_VALUES = Object.values(VIDEO_QUALITIES)

// How a file is sent to this TV, which its next video's plan reads.
const QualityGroup = () => {
  const videoQuality = usePlayerPrefs((prefs) => prefs.videoQuality)
  const setVideoQuality = usePlayerPrefs((prefs) => prefs.setVideoQuality)
  const shouldPreferDirectPlay = useDeviceChoices((choices) => choices.shouldPreferDirectPlay)
  const isTranscodeAllowed = useDeviceChoices((choices) => choices.isTranscodeAllowed)
  const change = useDeviceChoices((choices) => choices.change)
  return (
    <SettingsGroup heading={QUALITY.heading} scope={SETTING_SCOPES.device}>
      {/* A quality is reached by converting, so there is none to choose while that is off. */}
      <ChoiceRow
        choices={SETTING_CHOICES.videoQuality}
        hint={QUALITY.videoHint}
        isDisabled={!isTranscodeAllowed}
        label={QUALITY.video}
        onChoose={setVideoQuality}
        value={videoQuality}
        values={VIDEO_QUALITY_VALUES}
      />
      <SwitchRow
        hint={QUALITY.originalHint}
        isOn={shouldPreferDirectPlay}
        label={QUALITY.original}
        onToggle={(isOn) => change({ shouldPreferDirectPlay: isOn })}
      />
      <SwitchRow
        hint={QUALITY.conversionHint}
        isOn={isTranscodeAllowed}
        label={QUALITY.conversion}
        onToggle={(isOn) => change({ isTranscodeAllowed: isOn })}
      />
    </SettingsGroup>
  )
}

// How far one press moves the countdown: it runs to a minute, so by five.
const COUNTDOWN_STEP = 5

// A held key steps again and again, so each step reads the setting as it then is; the store keeps it in range.
const stepCountdown = (by: Nudge) => {
  const { autoplayCountdownSeconds, setAutoplayCountdownSeconds } = usePlayerPrefs.getState()
  setAutoplayCountdownSeconds(autoplayCountdownSeconds + by * COUNTDOWN_STEP)
}

const stepLinger = (by: Nudge) => {
  const { controlsLingerSeconds, setControlsLingerSeconds } = usePlayerPrefs.getState()
  setControlsLingerSeconds(controlsLingerSeconds + by)
}

const UpNextGroup = () => {
  const isAutoplayOn = usePlayerPrefs((prefs) => prefs.autoplay)
  const setAutoplay = usePlayerPrefs((prefs) => prefs.setAutoplay)
  const countdown = usePlayerPrefs((prefs) => prefs.autoplayCountdownSeconds)
  const shouldSkipIntro = usePlayerPrefs((prefs) => prefs.autoSkipIntro)
  const setAutoSkipIntro = usePlayerPrefs((prefs) => prefs.setAutoSkipIntro)
  return (
    <SettingsGroup heading={UP_NEXT.heading} scope={SETTING_SCOPES.device}>
      <SwitchRow
        hint={UP_NEXT.autoplayHint}
        isOn={isAutoplayOn}
        label={UP_NEXT.autoplay}
        onToggle={setAutoplay}
      />
      <StepRow
        hint={UP_NEXT.countdownHint}
        label={UP_NEXT.countdown}
        onStep={stepCountdown}
        value={UP_NEXT.secondsFor(countdown)}
      />
      <SwitchRow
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
  return (
    <SettingsGroup heading={PLAYER.heading} scope={SETTING_SCOPES.device}>
      <StepRow
        hint={PLAYER.lingerHint}
        label={PLAYER.linger}
        onStep={stepLinger}
        value={UP_NEXT.secondsFor(linger)}
      />
    </SettingsGroup>
  )
}

// This TV's own choices, every one of which its player reads.
export const PlaybackSection = () => (
  <>
    <QualityGroup />
    <UpNextGroup />
    <PlayerGroup />
  </>
)
