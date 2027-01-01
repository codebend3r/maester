import {
  THEMES,
  THEME_TONES,
  type ThemeChoice,
  type ThemeId,
  type ThemeTone,
  isMatchingDevice,
  themeFor,
} from '@raven/core'
import { useSystemTone } from '@raven/ui'
import { SETTING_ROWS, themePickerLabelOf } from '@raven/ui/headless'
import { useState } from 'react'
import { RadioRow } from '@/components/SettingRows/RadioRow'
import { RowBlock } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { ThemePreview } from '@/components/ThemePreview/ThemePreview'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/ThemeGallery.module.scss'
import { useTheme } from '@/stores/theme'

const COPY = SETTINGS_COPY.theme

const CLASSES = { group: styles.gallery, choice: styles.theme, radio: styles.radio } as const

const SLOTS = [
  { value: THEME_TONES.light, label: SETTING_ROWS.theme.light },
  { value: THEME_TONES.dark, label: SETTING_ROWS.theme.dark },
] as const

const TONES = Object.values(THEME_TONES)

type UsedWhenProps = { choice: ThemeChoice; theme: ThemeId }

// When a theme is worn while Raven matches the device; null for one that is not, and with one theme for both.
const usedWhenOf = ({ choice, theme }: UsedWhenProps): string | null => {
  if (!isMatchingDevice(choice)) return null
  const tones = TONES.filter((tone) => themeFor({ choice, tone }) === theme)
  if (tones.length === TONES.length) return COPY.usedAlways
  const tone = tones[0]
  return tone === undefined ? null : COPY.usedWhen[tone]
}

type ThemeCardProps = UsedWhenProps & { name: string }

const ThemeCard = ({ choice, theme, name }: ThemeCardProps) => {
  const usedWhen = usedWhenOf({ choice, theme })
  return (
    <>
      <span className={styles.frame} data-used={usedWhen !== null}>
        <ThemePreview theme={theme} className={styles.preview} />
      </span>
      <span className={styles.name}>{name}</span>
      {usedWhen !== null && <span className={styles.when}>{usedWhen}</span>}
    </>
  )
}

/**
 * Every theme in its own colours. While Raven matches the device it wears two, so the row over
 * the gallery says which of them a pick sets, starting on the one showing now.
 */
export const ThemeGallery = () => {
  const choice = useTheme((state) => state.choice)
  const pick = useTheme((state) => state.pick)
  const [slot, setSlot] = useState<ThemeTone>(useSystemTone())
  return (
    <>
      {isMatchingDevice(choice) && (
        <SegmentRow label={COPY.slot} choices={SLOTS} value={slot} onChange={setSlot} />
      )}
      <RowBlock>
        <RadioRow
          label={themePickerLabelOf({ choice, tone: slot })}
          choices={THEMES.map(({ id, name }) => ({
            key: id,
            label: name,
            content: <ThemeCard choice={choice} theme={id} name={name} />,
          }))}
          selected={themeFor({ choice, tone: slot })}
          onSelect={(theme) => pick({ theme, tone: slot })}
          classes={CLASSES}
        />
      </RowBlock>
    </>
  )
}
