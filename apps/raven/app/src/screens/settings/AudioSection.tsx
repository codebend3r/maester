import { VISUALIZER_ORDER } from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES, usePlayerPrefs } from '@raven/ui/headless'

import { SettingsChoice, SettingsGroup } from '@/layouts'
import { optionsFrom } from '@/screens/settings/options'

const ROWS = SETTING_ROWS.nowPlaying

const VISUALIZER_OPTIONS = optionsFrom({
  values: VISUALIZER_ORDER,
  words: SETTING_CHOICES.visualizer,
})

/**
 * Which equalizer Now Playing draws over its cover. The players here change nothing about the
 * sound itself, so nothing about it is offered.
 */
export const AudioSection = () => {
  const visualizer = usePlayerPrefs((prefs) => prefs.visualizer)
  const setVisualizer = usePlayerPrefs((prefs) => prefs.setVisualizer)
  return (
    <SettingsGroup heading={ROWS.heading} scope={SETTING_SCOPES.device}>
      <SettingsChoice
        hint={ROWS.coverHint}
        label={ROWS.cover}
        onChoose={setVisualizer}
        options={VISUALIZER_OPTIONS}
        value={visualizer}
      />
    </SettingsGroup>
  )
}

export const AudioValue = () =>
  SETTING_CHOICES.visualizer[usePlayerPrefs((prefs) => prefs.visualizer)].label
