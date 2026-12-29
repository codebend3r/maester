import type { DeviceSession } from '@raven/core'
import { BUTTON_TONES, Button, QrCode } from '@raven/ui'
import {
  DEVICE_LINK_STATES,
  DEVICE_SCAN_COPY,
  type ScanPanelProps,
  useDeviceLink,
} from '@raven/ui/headless'
import { useQueryClient } from '@tanstack/react-query'
import { type ComponentType, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { openSignInByCode } from '@/lib/deviceSignIn'
import { callAuth } from '@/lib/session'
import { SCAN_COPY } from '@/pages/SignInPage/copy'
import { APP_HOSTS } from '@/stores/appHost'
import { useDesktopBridge } from '@/stores/desktop'
import styles from '@/pages/SignInPage/ScanSignIn.module.scss'

// The code to scan, with the address to type instead and the code itself in letters.
const ScanCode = ({ link }: ScanPanelProps) =>
  link.kind === DEVICE_LINK_STATES.ready && (
    <>
      <span className={styles.qr}>
        <QrCode label={DEVICE_SCAN_COPY.qrLabel} value={link.url} />
      </span>
      <p className={styles.address}>{DEVICE_SCAN_COPY.orOpen(link.address)}</p>
      <p aria-label={DEVICE_SCAN_COPY.codeLabel(link.code)} className={styles.code}>
        {link.code}
      </p>
    </>
  )

// A code that ran out on a screen left open, and the button for another.
const ScanExpired = ({ onRenew }: ScanPanelProps) => (
  <>
    <output className={styles.scanNote}>{DEVICE_SCAN_COPY.expired}</output>
    <Button tone={BUTTON_TONES.primary} onClick={onRenew}>
      {DEVICE_SCAN_COPY.renew}
    </Button>
  </>
)

const SCAN_VIEWS = {
  [DEVICE_LINK_STATES.ready]: ScanCode,
  [DEVICE_LINK_STATES.expired]: ScanExpired,
} as const satisfies Record<ScanPanelProps['link']['kind'], ComponentType<ScanPanelProps>>

// The code's words for where the page runs: Raven on this computer's system, or a browser.
const useScanCopy = () =>
  useDesktopBridge((state) => SCAN_COPY[state.desktop?.client.platform ?? APP_HOSTS.browser])

// The panel beside the form: its title and note over the code, or over the button for another.
const ScanPanel = ({ link, onRenew }: ScanPanelProps) => {
  const { note } = useScanCopy()
  const View = SCAN_VIEWS[link.kind]
  return (
    <section aria-label={DEVICE_SCAN_COPY.title} className={styles.scan}>
      <header className={styles.scanWords}>
        <h2 className={styles.scanTitle}>{DEVICE_SCAN_COPY.title}</h2>
        <p className={styles.scanNote}>{note}</p>
      </header>
      <View link={link} onRenew={onRenew} />
    </section>
  )
}

// Takes the session a phone handed this page as its own, the cookie written as a typed sign-in writes it.
const signInWith = (session: DeviceSession) =>
  callAuth((client) =>
    client.setSession({
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
    }),
  )

type ScanSignInProps = { returnPath: string }

/**
 * Sign-in without typing, as a TV's: a QR code a phone signed in to Raven scans to approve this
 * browser or this computer, beside the form. Once approved, the session is this page's and the
 * viewer goes on to `returnPath`, as a typed sign-in does. Nothing shows until a code does.
 */
export const ScanSignIn = ({ returnPath }: ScanSignInProps) => {
  const queryClient = useQueryClient()
  const { deviceName } = useScanCopy()
  const navigate = useNavigate()
  const open = useCallback(
    () => openSignInByCode({ queryClient, deviceName }),
    [queryClient, deviceName],
  )
  const { link, renewLink } = useDeviceLink({
    open,
    isAsking: true,
    // A session that will not take shows a new code.
    onApproved: (session) => {
      signInWith(session)
        .then(() => navigate(returnPath, { replace: true }))
        .catch(renewLink)
    },
  })
  return link !== null && <ScanPanel link={link} onRenew={renewLink} />
}
