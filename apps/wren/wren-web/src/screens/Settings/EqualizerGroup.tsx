import { VISUALIZER_COPY, VISUALIZER_ORDER } from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { CheckChoices } from '@/screens/Settings/CheckChoices'
import { NotedGroup } from '@/screens/Settings/NotedGroup'

const CHOICES = VISUALIZER_ORDER.map((key) => ({ key, label: VISUALIZER_COPY.labels[key] }))

// How the equalizer over Now Playing's cover is drawn: one of core's five, kept with the player's other choices.
export function EqualizerGroup() {
  const visualizer = usePlayerPrefs((prefs) => prefs.visualizer)
  const setVisualizer = usePlayerPrefs((prefs) => prefs.setVisualizer)
  return (
    <NotedGroup heading={VISUALIZER_COPY.setting} note={VISUALIZER_COPY.hint}>
      <CheckChoices
        choices={CHOICES}
        label={VISUALIZER_COPY.setting}
        onSelect={setVisualizer}
        selected={visualizer}
      />
    </NotedGroup>
  )
}
