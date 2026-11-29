import { cleanDeviceCode, spokenDeviceCode } from '@raven/core'
import {
  DEVICE_APPROVAL_VIEWS,
  type DeviceApproval,
  type DeviceApprovalView,
  useDeviceApproval,
} from '@raven/native/headless'
import { LINK_COPY, SETTINGS_COPY } from '@raven/wren'
import { accountServers, useWrenAccount } from '@raven/wren-native'
import { useRouter } from 'expo-router'
import { type ComponentType, type ReactNode, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'

import { CodeCamera } from '@/screens/link/CodeCamera'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SPACE, TYPE } from '@/theme/wrenTokens'
import { BUTTON_VARIANTS, Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { PageHeader } from '@/ui/PageHeader'
import { TextField } from '@/ui/TextField'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  page: { gap: SPACE.s6 },
  card: { gap: SPACE.s4, padding: SPACE.s5 },
  title: { ...TYPE.cardTitle, color: colors.text },
  note: { ...TYPE.body, color: colors.text2 },
  code: { ...TYPE.dialogTitle, color: colors.text },
  actions: { gap: SPACE.s3 },
}))

type ViewProps = DeviceApproval & {
  /** The account the TV would sign in as. */
  email: string
  /** Leaves the screen, for Not my TV and Done. */
  onLeave: () => void
}

type StepCardProps = { title?: string; note: string; children?: ReactNode }

/** A step of the approval: its title, what it says, and its controls. */
function StepCard({ title, note, children }: StepCardProps) {
  const styles = useStyles()
  return (
    <Card style={styles.card}>
      {title !== undefined && (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      )}
      <Text accessibilityLiveRegion="polite" style={styles.note}>
        {note}
      </Text>
      {children}
    </Card>
  )
}

type CodeFormProps = Pick<ViewProps, 'enter' | 'scan'> & { title?: string; note: string }

/** The code typed, or the camera, to read it off the TV's QR code instead. */
function CodeForm({ title, note, enter, scan }: CodeFormProps) {
  const styles = useStyles()
  const [typed, setTyped] = useState('')
  return (
    <StepCard note={note} title={title}>
      <TextField
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
        label={LINK_COPY.code}
        onChangeText={setTyped}
        onSubmitEditing={({ nativeEvent }) => enter(nativeEvent.text)}
        placeholder={LINK_COPY.codePlaceholder}
        returnKeyType="go"
        value={typed}
      />
      <View style={styles.actions}>
        <Button
          isDisabled={cleanDeviceCode(typed) === null}
          label={LINK_COPY.continue}
          onPress={() => enter(typed)}
        />
        <Button label={LINK_COPY.scan} onPress={scan} variant={BUTTON_VARIANTS.secondary} />
      </View>
    </StepCard>
  )
}

function Enter({ enter, scan }: ViewProps) {
  return <CodeForm enter={enter} note={LINK_COPY.enterNote} scan={scan} />
}

function Unknown({ enter, scan }: ViewProps) {
  return (
    <CodeForm
      enter={enter}
      note={LINK_COPY.unknownNote}
      scan={scan}
      title={LINK_COPY.unknownTitle}
    />
  )
}

/** The camera, looking for the TV's QR code; a code it reads goes straight on to the confirm step. */
function Scan({ scanned, type }: ViewProps) {
  const styles = useStyles()
  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {LINK_COPY.scan}
      </Text>
      <CodeCamera onScanned={scanned} />
      <Button label={LINK_COPY.typeInstead} onPress={type} variant={BUTTON_VARIANTS.secondary} />
    </Card>
  )
}

function Checking() {
  return <StepCard note={LINK_COPY.checking} />
}

/*
 * The ask itself. It names the device, the account it would sign in as and the code, because a
 * scanned code says nothing about who made it: the listener checks the code against their own TV.
 */
function Confirm({ shown, deviceName, email, isBusy, approve, onLeave }: ViewProps) {
  const styles = useStyles()
  return (
    <StepCard note={LINK_COPY.asks({ device: deviceName, email })} title={LINK_COPY.confirmTitle}>
      <Text style={styles.note}>{LINK_COPY.onlyIf}</Text>
      <Text accessibilityLabel={spokenDeviceCode(shown)} style={styles.code}>
        {shown}
      </Text>
      <View style={styles.actions}>
        <Button isLoading={isBusy} label={LINK_COPY.approve} onPress={approve} />
        <Button
          isDisabled={isBusy}
          label={LINK_COPY.notMine}
          onPress={onLeave}
          variant={BUTTON_VARIANTS.secondary}
        />
      </View>
    </StepCard>
  )
}

function Approved({ onLeave }: ViewProps) {
  return (
    <StepCard note={LINK_COPY.approvedNote} title={LINK_COPY.approvedTitle}>
      <Button label={LINK_COPY.done} onPress={onLeave} />
    </StepCard>
  )
}

function Failed({ retry }: ViewProps) {
  return (
    <StepCard note={LINK_COPY.failedNote} title={LINK_COPY.failedTitle}>
      <Button label={LINK_COPY.tryAgain} onPress={retry} />
    </StepCard>
  )
}

const VIEWS = {
  [DEVICE_APPROVAL_VIEWS.enter]: Enter,
  [DEVICE_APPROVAL_VIEWS.scan]: Scan,
  [DEVICE_APPROVAL_VIEWS.checking]: Checking,
  [DEVICE_APPROVAL_VIEWS.unknown]: Unknown,
  [DEVICE_APPROVAL_VIEWS.confirm]: Confirm,
  [DEVICE_APPROVAL_VIEWS.approved]: Approved,
  [DEVICE_APPROVAL_VIEWS.failed]: Failed,
} as const satisfies Record<DeviceApprovalView, ComponentType<ViewProps>>

/**
 * `/link`, from Settings' Sign in a TV: approves the code a TV shows, read off its QR code by the
 * camera or typed, so the TV signs in as the listener signed in here, as Wren on the web's
 * `/link` does. The account's database does the work (`accountServers`' two calls); the screen
 * always names the device, the account and the code before it approves, since a scanned code
 * proves nothing about who made it.
 */
export function DeviceLink() {
  const styles = useStyles()
  const insets = usePageInsets()
  const router = useRouter()
  const userId = useWrenAccount((state) => state.session?.userId ?? null)
  const email = useWrenAccount((state) => state.session?.email ?? '')
  const approval = useDeviceApproval({ approver: accountServers, userId })
  const Step = VIEWS[approval.view]
  const leave = () => router.back()
  return (
    <ScrollView contentContainerStyle={[styles.page, insets]} keyboardShouldPersistTaps="handled">
      <PageHeader back={{ label: SETTINGS_COPY.title, onPress: leave }} title={LINK_COPY.title} />
      <Step {...approval} email={email} onLeave={leave} />
    </ScrollView>
  )
}
