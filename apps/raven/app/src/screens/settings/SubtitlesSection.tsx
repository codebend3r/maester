import { CAPTION_COLOURS, CAPTION_COLOUR_VALUES, CAPTION_SIZES } from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES, useCaptionStyle } from '@raven/ui/headless'

import { SettingsCaption, SettingsChoice, SettingsGroup } from '@/layouts'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { optionsFrom } from '@/screens/settings/options'

const ROWS = SETTING_ROWS.subtitles

const SIZE_OPTIONS = optionsFrom({
  values: Object.values(CAPTION_SIZES),
  words: SETTING_CHOICES.captionSize,
})

const COLOUR_OPTIONS = Object.values(CAPTION_COLOURS).map((colour) => ({
  key: colour,
  ...SETTING_CHOICES.captionColour[colour],
  dot: CAPTION_COLOUR_VALUES[colour],
}))

// How subtitles look on this device, over a picture that shows it; each device keeps its own.
export const SubtitlesSection = () => {
  const { style, change } = useCaptionStyle()
  return (
    <SettingsGroup heading={ROWS.heading} note={ROWS.note} scope={SETTING_SCOPES.device}>
      <SettingsCaption caption={ROWS.preview} look={style} />
      <SettingsChoice
        label={ROWS.size}
        onChoose={(size) => change({ size })}
        options={SIZE_OPTIONS}
        value={style.size}
      />
      <SettingsChoice
        label={ROWS.colour}
        onChoose={(colour) => change({ colour })}
        options={COLOUR_OPTIONS}
        value={style.colour}
      />
    </SettingsGroup>
  )
}

export const SubtitlesValue = () => {
  const { style } = useCaptionStyle()
  return SETTINGS_COPY.summary({
    first: SETTING_CHOICES.captionSize[style.size].label,
    second: SETTING_CHOICES.captionColour[style.colour].label,
  })
}
