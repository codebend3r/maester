import { useMutation, useQuery } from '@tanstack/react-query'
import { type ComponentType, type FormEvent, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  DEVICE_APPROVAL_STATES,
  DEVICE_LINK_PARAM,
  cleanDeviceCode,
  deviceApprovalStateOf,
  scannedDeviceCode,
  shownDeviceCode,
} from '@raven/core'
import {
  BUTTON_TONES,
  Button,
  QR_SCANNER_STATES,
  type QrScannerState,
  canScanQr,
  useQrScanner,
} from '@raven/ui'
import { CodeField } from '@/components/AuthScreen/AuthFields'
import {
  Address,
  AuthCard,
  AuthForm,
  Fields,
  Lead,
  Status,
  SubmitButton,
} from '@/components/AuthScreen/AuthCard'
import { AUDIENCES, AuthScreen } from '@/components/AuthScreen/AuthScreen'
import { useAccount } from '@/lib/accessState'
import { useAccountKeeping } from '@/lib/accountData'
import { HOME_PATH } from '@/lib/authRoutes'
import { LINK_COPY } from '@/pages/LinkPage/copy'
import styles from '@/pages/LinkPage/LinkPage.module.scss'

/** The query that asks which device a code belongs to; never kept, since a code is spent in minutes. */
const LINK_QUERY_KEY = 'device-sign-in'

/** What the page shows: where the approval stands, or the camera while it looks for the code. */
const LINK_VIEW_KEYS = { ...DEVICE_APPROVAL_STATES, scan: 'scan' } as const

type LinkViewKey = (typeof LINK_VIEW_KEYS)[keyof typeof LINK_VIEW_KEYS]

type LinkViewProps = {
  /** The whole code in the address, as the TV shows it, or the empty string. */
  shown: string
  deviceName: string
  email: string
  isBusy: boolean
  onEnter: (code: string) => void
  /** Opens the camera, to read the TV's QR code instead of typing its code. */
  onScan: () => void
  /** Heard with the text of each QR code the camera reads. */
  onScanned: (text: string) => void
  /** Leaves the camera for the typed code. */
  onType: () => void
  onApprove: () => void
  onCancel: () => void
  onRetry: () => void
}

type CodeFormProps = Pick<LinkViewProps, 'onEnter' | 'onScan'> & { title: string; lead: string }

/**
 * Asks for the code by hand, for a phone that opened the address instead of scanning, and offers
 * the camera wherever the browser has one, as a computer beside the TV does.
 */
const CodeForm = ({ title, lead, onEnter, onScan }: CodeFormProps) => {
  const [typed, setTyped] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onEnter(typed)
  }
  return (
    <AuthForm title={title} lead={<Lead>{lead}</Lead>} onSubmit={submit}>
      <Fields>
        <CodeField label={LINK_COPY.code} value={typed} onChange={setTyped} />
      </Fields>
      <SubmitButton isDisabled={cleanDeviceCode(typed) === null}>{LINK_COPY.continue}</SubmitButton>
      {canScanQr() && (
        <Button type="button" onClick={onScan}>
          {LINK_COPY.scan}
        </Button>
      )}
    </AuthForm>
  )
}

const Enter = ({ onEnter, onScan }: LinkViewProps) => (
  <CodeForm
    title={LINK_COPY.enterTitle}
    lead={LINK_COPY.enterLead}
    onEnter={onEnter}
    onScan={onScan}
  />
)

const Unknown = ({ onEnter, onScan }: LinkViewProps) => (
  <CodeForm
    title={LINK_COPY.unknownTitle}
    lead={LINK_COPY.unknownLead}
    onEnter={onEnter}
    onScan={onScan}
  />
)

/** What the camera's card says as it starts, looks, or cannot look. */
const SCAN_NOTES = {
  [QR_SCANNER_STATES.starting]: LINK_COPY.scanStarting,
  [QR_SCANNER_STATES.scanning]: LINK_COPY.scanLead,
  [QR_SCANNER_STATES.denied]: LINK_COPY.scanDenied,
  [QR_SCANNER_STATES.unavailable]: LINK_COPY.scanDenied,
} as const satisfies Record<QrScannerState, string>

/** The camera, looking for the TV's QR code; a code it reads goes straight to the confirm step. */
const Scan = ({ onScanned, onType }: LinkViewProps) => {
  const { videoRef, state } = useQrScanner({ onScan: onScanned })
  return (
    <AuthCard title={LINK_COPY.scanTitle} lead={<Status>{SCAN_NOTES[state]}</Status>}>
      <video
        ref={videoRef}
        className={styles.camera}
        aria-label={LINK_COPY.camera}
        muted
        playsInline
      />
      <div className={styles.actions}>
        <Button onClick={onType}>{LINK_COPY.typeInstead}</Button>
      </div>
    </AuthCard>
  )
}

const Checking = () => (
  <AuthCard title={LINK_COPY.enterTitle} lead={<Status>{LINK_COPY.checking}</Status>} />
)

/*
 * The ask itself. It names the device, the account it would sign in as and the code, because a
 * scanned link says nothing about who made it: the approver checks the code against their own TV.
 */
const Confirm = ({ shown, deviceName, email, isBusy, onApprove, onCancel }: LinkViewProps) => (
  <AuthCard
    title={LINK_COPY.confirmTitle}
    lead={
      <>
        <Lead>
          <Address>{deviceName}</Address>
          {LINK_COPY.wants}
          <Address>{email}</Address>
          {LINK_COPY.wantsEnd}
        </Lead>
        <Lead>{LINK_COPY.onlyIf}</Lead>
        <output className={styles.code}>{shown}</output>
      </>
    }
  >
    <div className={styles.actions}>
      <Button tone={BUTTON_TONES.primary} disabled={isBusy} onClick={onApprove}>
        {isBusy ? LINK_COPY.approving : LINK_COPY.approve}
      </Button>
      <Button disabled={isBusy} onClick={onCancel}>
        {LINK_COPY.cancel}
      </Button>
    </div>
  </AuthCard>
)

const Approved = () => (
  <AuthCard title={LINK_COPY.approvedTitle} lead={<Status>{LINK_COPY.approvedLead}</Status>} />
)

const Failed = ({ onRetry }: LinkViewProps) => (
  <AuthCard title={LINK_COPY.failedTitle} lead={<Status>{LINK_COPY.failedLead}</Status>}>
    <div className={styles.actions}>
      <Button tone={BUTTON_TONES.primary} onClick={onRetry}>
        {LINK_COPY.tryAgain}
      </Button>
    </div>
  </AuthCard>
)

const LINK_VIEWS = {
  [LINK_VIEW_KEYS.enter]: Enter,
  [LINK_VIEW_KEYS.scan]: Scan,
  [LINK_VIEW_KEYS.checking]: Checking,
  [LINK_VIEW_KEYS.unknown]: Unknown,
  [LINK_VIEW_KEYS.confirm]: Confirm,
  [LINK_VIEW_KEYS.approved]: Approved,
  [LINK_VIEW_KEYS.failed]: Failed,
} as const satisfies Record<LinkViewKey, ComponentType<LinkViewProps>>

/**
 * `/link`: where a phone approves the code a TV shows, opened by the TV's QR code with the code
 * in its address (`?code=`), typed by hand, or read off the TV by this device's own camera. It sits behind the gate, which sends a signed-out
 * phone to sign in and back here, so approving is one tap for a phone already signed in. The
 * database's functions do the work (`@raven/core`'s `deviceSignIn.ts`); the page only asks, and
 * says what it is about to let in.
 */
export const LinkPage = () => {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const code = cleanDeviceCode(params.get(DEVICE_LINK_PARAM) ?? '')
  const keeping = useAccountKeeping()
  const email = useAccount().data?.email ?? ''
  const [isScanning, setIsScanning] = useState(false)

  const request = useQuery({
    queryKey: [LINK_QUERY_KEY, keeping?.userId ?? null, code],
    queryFn: () => keeping?.client.deviceSignInRequest({ code: code ?? '' }) ?? null,
    enabled: keeping !== null && code !== null,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })
  const approve = useMutation({
    mutationFn: async (approved: string) =>
      (await keeping?.client.approveDeviceSignIn({ code: approved })) ?? false,
  })

  // The screen admits only a signed-in account, whose session reaches the store a moment later.
  const approval = deviceApprovalStateOf({
    canAsk: keeping !== null,
    code,
    deviceName: request.data,
    isApproved: approve.data,
    isFailed: request.isError || approve.isError,
  })
  const View = LINK_VIEWS[isScanning ? LINK_VIEW_KEYS.scan : approval]
  const askAbout = (typed: string) => {
    approve.reset()
    setParams({ [DEVICE_LINK_PARAM]: typed }, { replace: true })
  }

  return (
    <AuthScreen audience={AUDIENCES.anyone}>
      <View
        shown={code === null ? '' : shownDeviceCode(code)}
        deviceName={request.data ?? ''}
        email={email}
        isBusy={approve.isPending}
        onEnter={askAbout}
        onScan={() => setIsScanning(true)}
        onScanned={(text) => {
          const scanned = scannedDeviceCode(text)
          if (scanned === null) return
          setIsScanning(false)
          askAbout(shownDeviceCode(scanned))
        }}
        onType={() => setIsScanning(false)}
        onApprove={() => {
          if (code !== null) approve.mutate(code)
        }}
        onCancel={() => navigate(HOME_PATH, { replace: true })}
        onRetry={() => {
          approve.reset()
          void request.refetch()
        }}
      />
    </AuthScreen>
  )
}
