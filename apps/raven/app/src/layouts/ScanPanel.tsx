import { QrCode } from '@raven/native'
import {
  BUTTON_TONES,
  DEVICE_LINK_STATES,
  DEVICE_SCAN_COPY,
  type DeviceLink,
  type ScanPanelProps,
} from '@raven/native/headless'
import type { ComponentType } from 'react'
import { type StyleProp, StyleSheet, type TextStyle, View, useWindowDimensions } from 'react-native'

import { SCAN_NOTES } from '@/layouts/copy'
import type { FormButtonProps } from '@/layouts/formKit'
import { SCREEN_CLASSES, isSideways, screenClassOf } from '@/layouts/screenSizes'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { deviceKind } from '@/platform/devicePlatform'
import type { Sizes } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

type ScanPanelOfProps = {
  // The scale the panel is drawn at: a TV's, sized to its screen, or the touch layouts'.
  sizes: Sizes
  // The QR code's side, large enough for a phone to read from where the device stands.
  qrSide: number
  /**
   * The code's side on a phone, small enough beside its words for the whole panel to be on the
   * first screen, under the form; left out by a TV, whose one side is `qrSide`.
   */
  phoneQrSide?: number
  // The form's own button, for a new code once the last ran out.
  FormButton: ComponentType<FormButtonProps>
}

type ReadyLink = Extract<DeviceLink, { kind: typeof DEVICE_LINK_STATES.ready }>

type ReadyCodeProps = {
  link: ReadyLink
  // The QR code's side.
  side: number
}

type LettersProps = { link: ReadyLink; style: StyleProp<TextStyle> }

// The code in letters, which a screen reader says one at a time.
const Letters = ({ link, style }: LettersProps) => (
  <Text accessibilityLabel={DEVICE_SCAN_COPY.codeLabel(link.code)} style={style}>
    {link.code}
  </Text>
)

/**
 * Where the QR code stands: among its words, one under the other, on a TV, an iPad and a phone
 * held sideways; or beside them, for a phone held upright, whose panel is under the form.
 */
const CODE_LAYOUTS = { amongWords: 'amongWords', besideWords: 'besideWords' } as const

type CodeLayout = (typeof CODE_LAYOUTS)[keyof typeof CODE_LAYOUTS]

/**
 * Sign-in without typing, as a form kit draws it: a QR code a phone scans to approve this device
 * on raven's web app or in raven on the phone, where it is already signed in, with the address to
 * type instead and the code in letters; or, once the codes ran out, a button for a new one.
 */
export const scanPanelOf = ({
  sizes,
  qrSide,
  phoneQrSide = qrSide,
  FormButton,
}: ScanPanelOfProps) => {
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
      phonePanel: {
        alignItems: 'center',
        flexDirection: 'row',
        maxWidth: '100%',
        width: '100%',
        padding: sizes.space3,
      },
      words: { flex: 1, gap: sizes.space1 },
      phoneTitle: { color: colours.text, fontSize: sizes.text },
      phoneNote: { color: colours.muted, fontSize: sizes.textXs },
      phoneCode: {
        color: colours.text,
        fontSize: sizes.text,
        fontWeight: 'bold',
        letterSpacing: sizes.space1 / 2,
      },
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

  const Qr = ({ link, side }: ReadyCodeProps) => (
    <View style={usePanelStyles().qr}>
      <QrCode label={DEVICE_SCAN_COPY.qrLabel} size={side} value={link.url} />
    </View>
  )

  const AmongWords = ({ link, side }: ReadyCodeProps) => {
    const panelStyles = usePanelStyles()
    return (
      <View style={panelStyles.panel}>
        <Text variant={TEXT_VARIANTS.display} style={panelStyles.title}>
          {DEVICE_SCAN_COPY.title}
        </Text>
        <Text style={panelStyles.note}>{SCAN_NOTES[deviceKind()]}</Text>
        <Qr link={link} side={side} />
        <Text style={panelStyles.note}>{DEVICE_SCAN_COPY.orOpen(link.address)}</Text>
        <Letters link={link} style={panelStyles.code} />
      </View>
    )
  }

  const BesideWords = ({ link, side }: ReadyCodeProps) => {
    const panelStyles = usePanelStyles()
    return (
      <View style={[panelStyles.panel, panelStyles.phonePanel]}>
        <Qr link={link} side={side} />
        <View style={panelStyles.words}>
          <Text variant={TEXT_VARIANTS.display} style={panelStyles.phoneTitle}>
            {DEVICE_SCAN_COPY.title}
          </Text>
          <Text style={panelStyles.phoneNote}>{SCAN_NOTES[deviceKind()]}</Text>
          <Text style={panelStyles.phoneNote}>{DEVICE_SCAN_COPY.orOpen(link.address)}</Text>
          <Letters link={link} style={panelStyles.phoneCode} />
        </View>
      </View>
    )
  }

  const CODE_VIEWS = {
    [CODE_LAYOUTS.amongWords]: AmongWords,
    [CODE_LAYOUTS.besideWords]: BesideWords,
  } as const satisfies Record<CodeLayout, ComponentType<ReadyCodeProps>>

  const ScanCode = ({ link }: ScanPanelProps) => {
    const size = useWindowDimensions()
    const isPhone = screenClassOf(size) === SCREEN_CLASSES.phone
    // A phone held sideways has the panel beside the form, as an iPad does.
    const isUnderForm = isPhone && !isSideways(size)
    const Code = CODE_VIEWS[isUnderForm ? CODE_LAYOUTS.besideWords : CODE_LAYOUTS.amongWords]
    return (
      link.kind === DEVICE_LINK_STATES.ready && (
        <Code link={link} side={isPhone ? phoneQrSide : qrSide} />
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
