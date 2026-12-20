import { QrCode } from '@raven/ui'
import { DEVICE_LINK_STATES, DEVICE_SCAN_COPY, type ScanPanelProps } from '@raven/ui/headless'
import { SIGN_IN_COPY } from '@raven/wren'
import type { ComponentType } from 'react'
import { BUTTON_VARIANTS, Button } from '@/ui/Button/Button'
import styles from '@/screens/SignIn/ScanPanel.module.scss'

// The code to scan, with the address to type instead and the code itself in letters.
function ScanCode({ link }: ScanPanelProps) {
  return (
    link.kind === DEVICE_LINK_STATES.ready && (
      <section aria-label={DEVICE_SCAN_COPY.title} className={styles.panel}>
        <hgroup className={styles.words}>
          <h2 className={styles.title}>{DEVICE_SCAN_COPY.title}</h2>
          <p className={styles.note}>{SIGN_IN_COPY.macScanNote}</p>
        </hgroup>
        <span className={styles.qr}>
          <QrCode label={DEVICE_SCAN_COPY.qrLabel} value={link.url} />
        </span>
        <p className={styles.note}>{DEVICE_SCAN_COPY.orOpen(link.address)}</p>
        <p aria-label={DEVICE_SCAN_COPY.codeLabel(link.code)} className={styles.code}>
          {link.code}
        </p>
      </section>
    )
  )
}

// A code that ran out on a screen left open, and the button for another.
function ScanExpired({ onRenew }: ScanPanelProps) {
  return (
    <section aria-label={DEVICE_SCAN_COPY.title} className={styles.panel}>
      <hgroup className={styles.words}>
        <h2 className={styles.title}>{DEVICE_SCAN_COPY.title}</h2>
        <p aria-live="polite" className={styles.note}>
          {DEVICE_SCAN_COPY.expired}
        </p>
      </hgroup>
      <Button label={DEVICE_SCAN_COPY.renew} onPress={onRenew} variant={BUTTON_VARIANTS.primary} />
    </section>
  )
}

const SCAN_VIEWS = {
  [DEVICE_LINK_STATES.ready]: ScanCode,
  [DEVICE_LINK_STATES.expired]: ScanExpired,
} as const satisfies Record<ScanPanelProps['link']['kind'], ComponentType<ScanPanelProps>>

/**
 * Wren for Mac's sign-in without typing, as a tablet's: a QR code a phone already signed in
 * scans to approve this Mac. It stands on the brand's half, in the large mark's place.
 */
export function ScanPanel({ link, onRenew }: ScanPanelProps) {
  const Panel = SCAN_VIEWS[link.kind]
  return <Panel link={link} onRenew={onRenew} />
}
