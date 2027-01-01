import { CAPTION_COLOURS, CAPTION_COLOUR_VALUES, CAPTION_SIZES } from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES, useCaptionStyle } from '@raven/ui/headless'
import { CaptionPreview } from '@/components/CaptionPreview/CaptionPreview'
import { choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { RowBlock } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/SubtitlesSection.module.scss'

const ROWS = SETTING_ROWS.subtitles

const SIZES = choicesFrom({
  values: Object.values(CAPTION_SIZES),
  words: SETTING_CHOICES.captionSize,
})

const COLOURS = choicesFrom({
  values: Object.values(CAPTION_COLOURS),
  words: SETTING_CHOICES.captionColour,
}).map((choice) => ({ ...choice, dot: CAPTION_COLOUR_VALUES[choice.value] }))

/**
 * How subtitles look on this device, drawn as they are picked: one size and one colour for
 * every video it plays. Each device keeps its own, so a desktop and a TV can differ.
 */
export const SubtitlesSection = () => {
  const { style, change } = useCaptionStyle()
  return (
    <SettingGroup heading={ROWS.heading} scope={SETTING_SCOPES.device} note={ROWS.note}>
      <RowBlock>
        <CaptionPreview
          look={style}
          label={SETTINGS_COPY.captionPreview}
          line={ROWS.preview}
          className={styles.preview}
        />
      </RowBlock>
      <SegmentRow
        label={ROWS.size}
        choices={SIZES}
        value={style.size}
        onChange={(size) => change({ size })}
      />
      <SegmentRow
        label={ROWS.colour}
        choices={COLOURS}
        value={style.colour}
        onChange={(colour) => change({ colour })}
      />
    </SettingGroup>
  )
}
