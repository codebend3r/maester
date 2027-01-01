import { VIDEO_QUALITIES } from '@raven/core'
import {
  AUTOPLAY_COUNTDOWN_SECONDS,
  CONTROLS_LINGER_SECONDS,
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { ChoiceRow, choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SliderRow } from '@/components/SettingRows/SliderRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { useAppHost } from '@/stores/appHost'

const { quality: QUALITY, upNext: UP_NEXT, player: PLAYER } = SETTING_ROWS

const VIDEO_QUALITY_CHOICES = choicesFrom({
  values: Object.values(VIDEO_QUALITIES),
  words: SETTING_CHOICES.videoQuality,
})

// The most picture this device plays a video at; the player's own list still picks another for one video.
const QualityGroup = () => {
  const videoQuality = usePlayerPrefs((prefs) => prefs.videoQuality)
  const setVideoQuality = usePlayerPrefs((prefs) => prefs.setVideoQuality)
  return (
    <SettingGroup heading={QUALITY.heading} scope={SETTING_SCOPES.device}>
      <ChoiceRow
        label={QUALITY.video}
        hint={QUALITY.videoHint}
        choices={VIDEO_QUALITY_CHOICES}
        value={videoQuality}
        onChange={setVideoQuality}
      />
    </SettingGroup>
  )
}

const UpNextGroup = () => {
  const isAutoplayOn = usePlayerPrefs((prefs) => prefs.autoplay)
  const setAutoplay = usePlayerPrefs((prefs) => prefs.setAutoplay)
  const countdown = usePlayerPrefs((prefs) => prefs.autoplayCountdownSeconds)
  const setCountdown = usePlayerPrefs((prefs) => prefs.setAutoplayCountdownSeconds)
  const shouldSkipIntro = usePlayerPrefs((prefs) => prefs.autoSkipIntro)
  const setAutoSkipIntro = usePlayerPrefs((prefs) => prefs.setAutoSkipIntro)
  return (
    <SettingGroup heading={UP_NEXT.heading} scope={SETTING_SCOPES.device}>
      <SwitchRow
        label={UP_NEXT.autoplay}
        hint={UP_NEXT.autoplayHint}
        isOn={isAutoplayOn}
        onChange={setAutoplay}
      />
      <SliderRow
        label={UP_NEXT.countdown}
        hint={UP_NEXT.countdownHint}
        min={AUTOPLAY_COUNTDOWN_SECONDS.min}
        max={AUTOPLAY_COUNTDOWN_SECONDS.max}
        value={countdown}
        words={UP_NEXT.secondsFor(countdown)}
        onChange={setCountdown}
      />
      <SwitchRow
        label={UP_NEXT.skipIntros}
        hint={UP_NEXT.skipIntrosHint}
        isOn={shouldSkipIntro}
        onChange={setAutoSkipIntro}
      />
    </SettingGroup>
  )
}

/**
 * The player itself: how long its controls linger, and in a browser whether it offers Raven.
 * That is off by default: a page cannot tell whether Raven is installed, and a `raven://` link
 * nothing handles does nothing in Chrome and shows an error in Safari.
 */
const PlayerGroup = () => {
  const { canHandOffToRaven } = useAppHost()
  const linger = usePlayerPrefs((prefs) => prefs.controlsLingerSeconds)
  const setLinger = usePlayerPrefs((prefs) => prefs.setControlsLingerSeconds)
  const isOpenedInRaven = usePlayerPrefs((prefs) => prefs.opensInRavenPlayer)
  const setOpensInRavenPlayer = usePlayerPrefs((prefs) => prefs.setOpensInRavenPlayer)
  return (
    <SettingGroup heading={PLAYER.heading} scope={SETTING_SCOPES.device}>
      <SliderRow
        label={PLAYER.linger}
        hint={PLAYER.lingerHint}
        min={CONTROLS_LINGER_SECONDS.min}
        max={CONTROLS_LINGER_SECONDS.max}
        value={linger}
        words={UP_NEXT.secondsFor(linger)}
        onChange={setLinger}
      />
      {canHandOffToRaven && (
        <SwitchRow
          label={PLAYER.openInRaven}
          hint={PLAYER.openInRavenHint}
          isOn={isOpenedInRaven}
          onChange={setOpensInRavenPlayer}
        />
      )}
    </SettingGroup>
  )
}

// How video plays here, which this browser, or Raven, keeps for itself.
export const PlaybackSection = () => (
  <>
    <QualityGroup />
    <UpNextGroup />
    <PlayerGroup />
  </>
)
