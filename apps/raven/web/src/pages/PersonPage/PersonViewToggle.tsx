import { TIMELINE_COPY, isPersonView } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import styles from '@/pages/PersonPage/PersonViewToggle.module.scss'
import { usePersonView } from '@/stores/personView'

// Timeline or Films as one segmented control, the one shown lit; a pick holds for every person.
export const PersonViewToggle = () => {
  const view = usePersonView((state) => state.view)
  const setView = usePersonView((state) => state.setView)
  return (
    <fieldset className={styles.views}>
      <legend className="visually-hidden">{TIMELINE_COPY.switcher}</legend>
      {isPersonView.values.map((option) => (
        <Button
          key={option}
          tone={BUTTON_TONES.ghost}
          className={styles.view}
          aria-pressed={view === option}
          onClick={() => setView(option)}
        >
          {TIMELINE_COPY.views[option]}
        </Button>
      ))}
    </fieldset>
  )
}
