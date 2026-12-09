import { QrCode } from '@raven/native'
import {
  DEVICE_LINK_STATES,
  DEVICE_SCAN_COPY,
  type DeviceLink,
  type ScanPanelProps,
} from '@raven/native/headless'
import { BRAND, SIGN_IN_COPY } from '@raven/wren'
import type { ComponentType } from 'react'
import { Text, View } from 'react-native'

import { themedStyles } from '@/theme/wrenTheme'
import { RADIUS, SIGN_IN_SIZES, SPACE, TYPE } from '@/theme/wrenTokens'
import { BUTTON_VARIANTS, Button } from '@/ui/Button'

// Drawn on the brand's Night half, so its words wear the brand's bark in both themes.
const useStyles = themedStyles(() => ({
  panel: { alignItems: 'center', gap: SPACE.s4 },
  qr: { borderRadius: RADIUS.item, overflow: 'hidden' },
  words: { alignItems: 'center', gap: SPACE.s2, maxWidth: SIGN_IN_SIZES.taglineWidth },
  title: { ...TYPE.section, color: BRAND.bark, textAlign: 'center' },
  note: { ...TYPE.body, color: BRAND.bark, textAlign: 'center' },
  code: {
    ...TYPE.cardTitle,
    color: BRAND.bark,
    letterSpacing: SIGN_IN_SIZES.codeTracking,
    textAlign: 'center',
  },
}))

type ScanViewProps = ScanPanelProps & {
  // The side the code is drawn at, which the frame fits to its half.
  size: number
}

// The code to scan, with the address to type instead and the code itself in letters.
function ScanCode({ link, size }: ScanViewProps) {
  const styles = useStyles()
  return (
    link.kind === DEVICE_LINK_STATES.ready && (
      <View style={styles.panel}>
        <View style={styles.words}>
          <Text style={styles.title}>{DEVICE_SCAN_COPY.title}</Text>
          <Text style={styles.note}>{SIGN_IN_COPY.tabletScanNote}</Text>
        </View>
        <View style={styles.qr}>
          <QrCode label={DEVICE_SCAN_COPY.qrLabel} size={size} value={link.url} />
        </View>
        <View style={styles.words}>
          <Text style={styles.note}>{DEVICE_SCAN_COPY.orOpen(link.address)}</Text>
          <Text accessibilityLabel={DEVICE_SCAN_COPY.codeLabel(link.code)} style={styles.code}>
            {link.code}
          </Text>
        </View>
      </View>
    )
  )
}

// A code that ran out on a screen left open, and the button for another.
function ScanExpired({ onRenew }: ScanViewProps) {
  const styles = useStyles()
  return (
    <View style={styles.panel}>
      <View style={styles.words}>
        <Text style={styles.title}>{DEVICE_SCAN_COPY.title}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {DEVICE_SCAN_COPY.expired}
        </Text>
      </View>
      <Button label={DEVICE_SCAN_COPY.renew} onPress={onRenew} variant={BUTTON_VARIANTS.primary} />
    </View>
  )
}

const SCAN_VIEWS = {
  [DEVICE_LINK_STATES.ready]: ScanCode,
  [DEVICE_LINK_STATES.expired]: ScanExpired,
} as const satisfies Record<DeviceLink['kind'], ComponentType<ScanViewProps>>

/**
 * A tablet's sign-in without typing: a QR code a phone scans to approve this tablet, where the
 * phone is already signed in. It stands on the brand's half, beside the form.
 */
export function ScanPanel({ link, onRenew, size }: ScanViewProps) {
  const Panel = SCAN_VIEWS[link.kind]
  return <Panel link={link} onRenew={onRenew} size={size} />
}
