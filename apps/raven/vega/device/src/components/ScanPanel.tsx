import { DEVICE_LINK_STATES, DEVICE_SCAN_COPY, type ScanPanelProps } from '@raven/ui/deviceSignIn'
import type { ComponentType } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { QrCode } from '@/components/QrCode'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, PANEL, RADII, SIGN_IN, SPACE } from '@/theme/tokens'

// The code to scan, with the address to type instead and the code itself in letters.
const ScanCode = ({ link }: ScanPanelProps) =>
  link.kind === DEVICE_LINK_STATES.ready && (
    <>
      <Text style={styles.note}>{DEVICE_SCAN_COPY.note}</Text>
      <QrCode value={link.url} size={SIGN_IN.qr} label={DEVICE_SCAN_COPY.qrLabel} />
      <Text style={styles.note}>{DEVICE_SCAN_COPY.orOpen(link.address)}</Text>
      <Text accessibilityLabel={DEVICE_SCAN_COPY.codeLabel(link.code)} style={styles.code}>
        {link.code}
      </Text>
    </>
  )

// A code that ran out on a screen left open, and the button for another.
const ScanExpired = ({ onRenew }: ScanPanelProps) => (
  <>
    <Text accessibilityLiveRegion="polite" style={styles.note}>
      {DEVICE_SCAN_COPY.expired}
    </Text>
    <ActionButton label={DEVICE_SCAN_COPY.renew} onPress={onRenew} />
  </>
)

const SCAN_VIEWS = {
  [DEVICE_LINK_STATES.ready]: ScanCode,
  [DEVICE_LINK_STATES.expired]: ScanExpired,
} as const satisfies Record<ScanPanelProps['link']['kind'], ComponentType<ScanPanelProps>>

/**
 * Sign-in without typing, as every Raven on a TV has it: a QR code a phone already signed in
 * scans to approve this TV, or, once the codes ran out, a button for a new one.
 */
export const ScanPanel = ({ link, onRenew }: ScanPanelProps) => {
  const Panel = SCAN_VIEWS[link.kind]
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        {DEVICE_SCAN_COPY.title}
      </Text>
      <Panel link={link} onRenew={onRenew} />
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    alignItems: 'center',
    gap: SPACE.medium,
    width: SIGN_IN.panel,
    padding: SPACE.medium,
    borderRadius: RADII.panel,
    borderWidth: PANEL.frame,
    borderColor: COLOURS.line,
    backgroundColor: COLOURS.canopy,
  },
  title: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.title },
  note: { color: COLOURS.lichen, fontSize: FONT_SIZES.small, textAlign: 'center' },
  code: {
    color: COLOURS.bark,
    fontSize: FONT_SIZES.title,
    fontWeight: 'bold',
    letterSpacing: SPACE.small,
  },
})
