import { WATCHED_STATES, type WatchedState } from '@raven/core'
import { Button, classNames } from '@raven/ui'
import styles from '@/components/WatchedToggle/WatchedToggle.module.scss'
import { WATCHED_COPY } from '@/components/WatchedToggle/copy'
import { COMMON_COPY } from '@/lib/copy'
import { percentOf } from '@/lib/percent'

const PRESSED = { unwatched: false, partly: 'mixed', watched: true } as const satisfies Record<
  WatchedState,
  boolean | 'mixed'
>

type WatchedToggleProps = {
  state: WatchedState
  onToggle: () => void
  label?: string
  // Whether the label shows beside the check; a header's toggle is the check alone.
  isLabelShown?: boolean
  // How much is watched, in words beside the check, as a header's panel shows it; `label` stays the button's name.
  values?: Record<WatchedState, string>
  // How far through its one video the viewer is, 0 to 1: a ring and its percentage stand in for the check and the word until it is watched.
  progress?: number
  className?: string
}

/**
 * The Watched button of a page or an episode row. `partly` reads as
 * `mixed`: pressing it marks everything watched, and pressing it again
 * everything unwatched. `label` is the name a screen reader hears; the
 * button is its check alone, `label` its hover title, unless `isLabelShown`.
 * A video under way reads as `mixed` too, so pressing it marks it watched.
 */
export const WatchedToggle = ({
  state,
  onToggle,
  label = COMMON_COPY.watched,
  isLabelShown = false,
  values,
  progress = 0,
  className,
}: WatchedToggleProps) => {
  const percent = percentOf(progress)
  const isUnderWay = state !== WATCHED_STATES.watched && percent > 0
  const words = isLabelShown ? label : (values?.[state] ?? null)
  return (
    <Button
      icon={isUnderWay ? undefined : 'check'}
      aria-label={isLabelShown ? undefined : label}
      aria-pressed={isUnderWay ? PRESSED.partly : PRESSED[state]}
      className={classNames([styles.toggle, className])}
      onClick={onToggle}
    >
      {isUnderWay && (
        <span
          className={styles.pie}
          aria-hidden="true"
          style={{
            background: `conic-gradient(currentColor ${percent}%, var(--color-track) 0)`,
          }}
        />
      )}
      {isUnderWay ? WATCHED_COPY.percent(percent) : words}
    </Button>
  )
}
