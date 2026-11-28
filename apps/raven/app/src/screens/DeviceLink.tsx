import { cleanDeviceCode, spokenDeviceCode } from '@raven/core'
import {
  CAMERA_SCAN_STATES,
  type CameraScanState,
  DEVICE_APPROVAL_VIEWS,
  type DeviceApproval,
  type DeviceApprovalView,
  useDeviceApproval,
} from '@raven/native/headless'
import { useRouter } from 'expo-router'
import { type ComponentType, useState } from 'react'

import { useAccountSession } from '@/account/session'
import { BUTTON_TONES, CodeCamera, Field, Form, FormButton, useFormStyles } from '@/layouts'
import { TEXT_VARIANTS, Text } from '@/layouts/Text'
import { LINK_COPY } from '@/screens/copy'
import { accountServers } from '@/stores/activeServer'

type LinkViewProps = DeviceApproval & {
  /** The account the TV would sign in as. */
  email: string
  /** Leaves the screen, for "Not my TV" and once the TV is on its way. */
  onLeave: () => void
}

type LineProps = { text: string }

/** A line saying what a step asks or where it stands, read out as it changes. */
const Note = ({ text }: LineProps) => {
  const formStyles = useFormStyles()
  return (
    <Text accessibilityLiveRegion="polite" style={formStyles.note}>
      {text}
    </Text>
  )
}

type CodeFormProps = Pick<LinkViewProps, 'enter' | 'scan'> & { title: string; lead: string }

/** The code typed by hand, or the camera, to read it off the TV's QR code instead. */
const CodeForm = ({ title, lead, enter, scan }: CodeFormProps) => {
  const [typed, setTyped] = useState('')
  return (
    <Form title={title}>
      <Note text={lead} />
      <Field
        isFirst
        label={LINK_COPY.code}
        onChangeText={setTyped}
        onSubmit={({ text }) => enter(text)}
        placeholder={LINK_COPY.codePlaceholder}
        value={typed}
      />
      <FormButton
        isDisabled={cleanDeviceCode(typed) === null}
        label={LINK_COPY.continue}
        onPress={() => enter(typed)}
        tone={BUTTON_TONES.primary}
      />
      <FormButton label={LINK_COPY.scan} onPress={scan} tone={BUTTON_TONES.quiet} />
    </Form>
  )
}

const Enter = ({ enter, scan }: LinkViewProps) => (
  <CodeForm enter={enter} lead={LINK_COPY.enterLead} scan={scan} title={LINK_COPY.title} />
)

const Unknown = ({ enter, scan }: LinkViewProps) => (
  <CodeForm enter={enter} lead={LINK_COPY.unknownLead} scan={scan} title={LINK_COPY.unknownTitle} />
)

/** What the line over the camera says as it starts, looks, or cannot look. */
const CAMERA_NOTES = {
  [CAMERA_SCAN_STATES.starting]: LINK_COPY.scanStarting,
  [CAMERA_SCAN_STATES.scanning]: LINK_COPY.scanLead,
  [CAMERA_SCAN_STATES.unusable]: LINK_COPY.scanDenied,
} as const satisfies Record<CameraScanState, string>

/** The camera, looking for the TV's QR code; a code it reads goes straight on to the confirm step. */
const Scan = ({ scanned, type }: LinkViewProps) => (
  <Form title={LINK_COPY.scanTitle}>
    <CodeCamera name={LINK_COPY.camera} notes={CAMERA_NOTES} onScanned={scanned} />
    <FormButton label={LINK_COPY.typeInstead} onPress={type} tone={BUTTON_TONES.quiet} />
  </Form>
)

const Checking = () => (
  <Form title={LINK_COPY.title}>
    <Note text={LINK_COPY.checking} />
  </Form>
)

/*
 * The ask itself. It names the device, the account it would sign in as and the code, because a
 * scanned code says nothing about who made it: the viewer checks the code against their own TV.
 */
const Confirm = ({ shown, deviceName, email, isBusy, approve, onLeave }: LinkViewProps) => {
  const formStyles = useFormStyles()
  return (
    <Form title={LINK_COPY.confirmTitle}>
      <Note text={LINK_COPY.asks({ device: deviceName, email })} />
      <Note text={LINK_COPY.onlyIf} />
      <Text
        accessibilityLabel={spokenDeviceCode(shown)}
        style={formStyles.notice}
        variant={TEXT_VARIANTS.display}
      >
        {shown}
      </Text>
      <FormButton
        isDisabled={isBusy}
        label={isBusy ? LINK_COPY.approving : LINK_COPY.approve}
        onPress={approve}
        tone={BUTTON_TONES.primary}
      />
      <FormButton
        isDisabled={isBusy}
        label={LINK_COPY.cancel}
        onPress={onLeave}
        tone={BUTTON_TONES.ghost}
      />
    </Form>
  )
}

const Approved = ({ onLeave }: LinkViewProps) => (
  <Form title={LINK_COPY.approvedTitle}>
    <Note text={LINK_COPY.approvedLead} />
    <FormButton label={LINK_COPY.done} onPress={onLeave} tone={BUTTON_TONES.primary} />
  </Form>
)

const Failed = ({ retry }: LinkViewProps) => (
  <Form title={LINK_COPY.failedTitle}>
    <Note text={LINK_COPY.failedLead} />
    <FormButton label={LINK_COPY.tryAgain} onPress={retry} tone={BUTTON_TONES.primary} />
  </Form>
)

const LINK_VIEWS = {
  [DEVICE_APPROVAL_VIEWS.enter]: Enter,
  [DEVICE_APPROVAL_VIEWS.scan]: Scan,
  [DEVICE_APPROVAL_VIEWS.checking]: Checking,
  [DEVICE_APPROVAL_VIEWS.unknown]: Unknown,
  [DEVICE_APPROVAL_VIEWS.confirm]: Confirm,
  [DEVICE_APPROVAL_VIEWS.approved]: Approved,
  [DEVICE_APPROVAL_VIEWS.failed]: Failed,
} as const satisfies Record<DeviceApprovalView, ComponentType<LinkViewProps>>

/**
 * `/link`, from Settings' Sign in a TV on a phone or a tablet: approves the code a TV shows,
 * read off its QR code by the camera or typed, so the TV signs in as this account, as raven
 * web's `/link` does. The account's database does the work (`accountServers`' two calls); the
 * screen only asks, and says what it is about to let in.
 */
export const DeviceLink = () => {
  const router = useRouter()
  const userId = useAccountSession((state) => state.session?.userId ?? null)
  const email = useAccountSession((state) => state.session?.email ?? '')
  const approval = useDeviceApproval({ approver: accountServers, userId })
  const View = LINK_VIEWS[approval.view]
  return <View {...approval} email={email} onLeave={() => router.back()} />
}
