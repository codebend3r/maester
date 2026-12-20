import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import { CARD_SIZE_COPY } from '@/components/CardSizeButtons/copy'
import styles from '@/components/CardSizeButtons/CardSizeButtons.module.scss'
import { CARD_SIZE_STEPS, isAtCardSizeEnd, shownCardSizeOf, useCardSize } from '@/stores/cardSize'

// The pair's two buttons, smaller first.
const STEP_BUTTONS = [
  { steps: CARD_SIZE_STEPS.smaller, icon: 'cardSmaller', label: CARD_SIZE_COPY.smaller },
  { steps: CARD_SIZE_STEPS.larger, icon: 'cardLarger', label: CARD_SIZE_COPY.larger },
] as const

type CardSizeButtonsProps = { className?: string }

/**
 * Smaller and larger, as one joined pair: each press moves the cards of the
 * library on screen one size along, its own size and no other library's unless
 * Settings shares one size between them all, and the end that has no further to go is
 * greyed out. The size now is said to a screen reader as it changes.
 */
export const CardSizeButtons = ({ className }: CardSizeButtonsProps) => {
  const size = useCardSize(shownCardSizeOf)
  const step = useCardSize((state) => state.step)
  return (
    <fieldset className={classNames([styles.sizes, className])}>
      <legend className="visually-hidden">{CARD_SIZE_COPY.group}</legend>
      <div className={styles.well}>
        {STEP_BUTTONS.map(({ steps, icon, label }) => (
          <Button
            key={steps}
            tone={BUTTON_TONES.ghost}
            icon={icon}
            className={styles.size}
            aria-label={label}
            title={label}
            disabled={isAtCardSizeEnd({ size, steps })}
            onClick={() => step(steps)}
          />
        ))}
      </div>
      <span className="visually-hidden" aria-live="polite">
        {CARD_SIZE_COPY.sizes[size]}
      </span>
    </fieldset>
  )
}
