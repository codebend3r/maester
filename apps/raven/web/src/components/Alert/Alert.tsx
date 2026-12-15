import { Icon, classNames } from '@raven/ui'
import type { ReactNode } from 'react'
import styles from '@/components/Alert/Alert.module.scss'

// How an alert looks: boxed, marked, in the accent's ink, quiet, or as its container has it.
export const ALERT_TONES = {
  callout: 'callout',
  icon: 'icon',
  error: 'error',
  muted: 'muted',
  plain: 'plain',
} as const

export type AlertTone = (typeof ALERT_TONES)[keyof typeof ALERT_TONES]

const TONE_CLASSES = {
  [ALERT_TONES.callout]: styles.callout,
  [ALERT_TONES.icon]: styles.icon,
  [ALERT_TONES.error]: styles.error,
  [ALERT_TONES.muted]: styles.muted,
  [ALERT_TONES.plain]: undefined,
} as const satisfies Record<AlertTone, string | undefined>

type AlertProps = {
  tone?: AlertTone
  // The container's own class: where the alert sits, and anything its place adds.
  className?: string
  id?: string
  children: ReactNode
}

/**
 * A line a screen reader announces as it appears: why something failed or was refused. The
 * `icon` tone puts the alert mark before the words.
 */
export const Alert = ({ tone = ALERT_TONES.plain, className, id, children }: AlertProps) => {
  const names = classNames([TONE_CLASSES[tone], className])
  return (
    <p id={id} className={names === '' ? undefined : names} role="alert">
      {tone === ALERT_TONES.icon && <Icon name="alert" size={16} />}
      {children}
    </p>
  )
}
