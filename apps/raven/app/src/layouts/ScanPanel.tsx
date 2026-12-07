import { QrCode } from '@raven/native'
import {
  BUTTON_TONES,
  DEVICE_LINK_STATES,
  DEVICE_SCAN_COPY,
  type DeviceLink,
  type ScanPanelProps,
} from '@raven/native/headless'
import type { ComponentType } from 'react'
import { StyleSheet, View } from 'react-native'

import type { FormButtonProps } from '@/layouts/formKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import type { Sizes } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

type ScanPanelOfProps = {
  // The scale the panel is drawn at: a TV's, sized to its screen, or the touch layouts'.
  sizes: Sizes
  // The QR code's side, large enough for a phone to read from where the device stands.
  qrSide: number
  // What the viewer is asked to do, naming the device the phone approves.
  note: string
  // The form's own button, for a new code once the last ran out.
  FormButton: ComponentType<FormButtonProps>
}

/**
 * Sign-in without typing, as a form kit draws it: a QR code a phone scans to approve this device
 * on raven's web app or in raven on the phone, where it is already signed in, with the address to
 * type instead and the code in letters; or, once the codes ran out, a button for a new one.
 */
export const scanPanelOf = ({ sizes, qrSide, note, FormButton }: ScanPanelOfProps) => {
  const usePanelStyles = themedStyles((colours) =>
    StyleSheet.create({
      panel: {
        backgroundColor: colours.raised,
        borderColor: colours.line,
        borderRadius: sizes.radiusLg,
        borderWidth: 1,
        gap: sizes.space3,
        maxWidth: qrSide + sizes.space6 * 2,
        padding: sizes.space5,
      },
      title: { color: colours.text, fontSize: sizes.textXl, textAlign: 'center' },
      note: { color: colours.muted, fontSize: sizes.textSm, textAlign: 'center' },
      qr: { alignSelf: 'center', borderRadius: sizes.radius, overflow: 'hidden' },
      // The letters stand apart, so each reads alone.
      code: {
        alignSelf: 'center',
        color: colours.text,
        fontSize: sizes.textXl,
        fontWeight: 'bold',
        letterSpacing: sizes.space1,
      },
    }),
  )

  const ScanCode = ({ link }: ScanPanelProps) => {
    const panelStyles = usePanelStyles()
    return (
      link.kind === DEVICE_LINK_STATES.ready && (
        <View style={panelStyles.panel}>
          <Text variant={TEXT_VARIANTS.display} style={panelStyles.title}>
            {DEVICE_SCAN_COPY.title}
          </Text>
          <Text style={panelStyles.note}>{note}</Text>
          <View style={panelStyles.qr}>
            <QrCode label={DEVICE_SCAN_COPY.qrLabel} size={qrSide} value={link.url} />
          </View>
          <Text style={panelStyles.note}>{DEVICE_SCAN_COPY.orOpen(link.address)}</Text>
          <Text accessibilityLabel={DEVICE_SCAN_COPY.codeLabel(link.code)} style={panelStyles.code}>
            {link.code}
          </Text>
        </View>
      )
    )
  }

  const ScanExpired = ({ onRenew }: ScanPanelProps) => {
    const panelStyles = usePanelStyles()
    return (
      <View style={panelStyles.panel}>
        <Text variant={TEXT_VARIANTS.display} style={panelStyles.title}>
          {DEVICE_SCAN_COPY.title}
        </Text>
        <Text accessibilityLiveRegion="polite" style={panelStyles.note}>
          {DEVICE_SCAN_COPY.expired}
        </Text>
        <FormButton label={DEVICE_SCAN_COPY.renew} onPress={onRenew} tone={BUTTON_TONES.quiet} />
      </View>
    )
  }

  const SCAN_VIEWS = {
    [DEVICE_LINK_STATES.ready]: ScanCode,
    [DEVICE_LINK_STATES.expired]: ScanExpired,
  } as const satisfies Record<DeviceLink['kind'], ComponentType<ScanPanelProps>>

  const ScanPanel = ({ link, onRenew }: ScanPanelProps) => {
    const Panel = SCAN_VIEWS[link.kind]
    return <Panel link={link} onRenew={onRenew} />
  }
  return ScanPanel
}
