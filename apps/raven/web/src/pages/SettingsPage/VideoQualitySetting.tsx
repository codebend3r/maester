import { VIDEO_QUALITIES, type VideoQuality } from '@raven/core'
import { VIDEO_QUALITY_NAMES, usePlayerPrefs } from '@raven/ui/headless'
import { type Choices, Setting } from '@/pages/SettingsPage/Setting'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'

type Choice = Choices<VideoQuality>[VideoQuality]

// A quality's card: its name, and what it means for a larger file.
const choiceOf = (quality: VideoQuality): Choice => ({
  label: VIDEO_QUALITY_NAMES[quality],
  hint: SETTINGS_COPY.videoQualityHints[quality],
})

const CHOICES: Choices<VideoQuality> = {
  [VIDEO_QUALITIES.highest]: choiceOf(VIDEO_QUALITIES.highest),
  [VIDEO_QUALITIES.p2160]: choiceOf(VIDEO_QUALITIES.p2160),
  [VIDEO_QUALITIES.p1440]: choiceOf(VIDEO_QUALITIES.p1440),
  [VIDEO_QUALITIES.p1080]: choiceOf(VIDEO_QUALITIES.p1080),
  [VIDEO_QUALITIES.p720]: choiceOf(VIDEO_QUALITIES.p720),
  [VIDEO_QUALITIES.p480]: choiceOf(VIDEO_QUALITIES.p480),
}

/**
 * The most picture this device plays a video at, which the welcome asks first. A larger file
 * starts converted down to it; the player's Quality list still picks another for one video.
 */
export const VideoQualitySetting = () => {
  const videoQuality = usePlayerPrefs((prefs) => prefs.videoQuality)
  const setVideoQuality = usePlayerPrefs((prefs) => prefs.setVideoQuality)
  return (
    <Setting
      icon="tv"
      label={SETTINGS_COPY.videoQuality}
      values={Object.values(VIDEO_QUALITIES)}
      choices={CHOICES}
      value={videoQuality}
      onChange={setVideoQuality}
    />
  )
}
