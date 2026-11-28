import {
  DEVICE_APPROVAL_STATES,
  DEVICE_LINK_PARAM,
  cleanDeviceCode,
  deviceApprovalStateOf,
  scannedDeviceCode,
  shownDeviceCode,
} from '@raven/core'
import { QR_SCANNER_STATES, type QrScannerState, canScanQr, useQrScanner } from '@raven/ui'
import { LINK_COPY } from '@raven/wren'
import { useMutation, useQuery } from '@tanstack/react-query'
import { type ComponentType, type FormEvent, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAccountData } from '@/lib/accountData'
import { queries } from '@/lib/queries'
import { WREN_ROUTES } from '@/routes'
import { Page } from '@/shell/Page/Page'
import { BUTTON_VARIANTS, Button } from '@/ui/Button/Button'
import { Card } from '@/ui/Card/Card'
import { PageHeader } from '@/ui/PageHeader/PageHeader'
import { TextField } from '@/ui/TextField/TextField'
import styles from '@/screens/DeviceLink/DeviceLink.module.scss'

/** The query that asks which device a code belongs to; never kept, since a code is spent in minutes. */
const DEVICE_QUERY_KEY = 'device-sign-in'

/** What the screen shows: where the approval stands, or the camera while it looks for the code. */
const VIEW_KEYS = { ...DEVICE_APPROVAL_STATES, scan: 'scan' } as const

type ViewKey = (typeof VIEW_KEYS)[keyof typeof VIEW_KEYS]

type ViewProps = {
  /** The whole code being asked about, as the TV shows it, or the empty string. */
  shown: string
  deviceName: string
  email: string
  isBusy: boolean
  onEnter: (code: string) => void
  onScan: () => void
  onScanned: (text: string) => void
  onType: () => void
  onApprove: () => void
  onLeave: () => void
  onRetry: () => void
}

type CodeFormProps = Pick<ViewProps, 'onEnter' | 'onScan'> & { title: string; note: string }

/** The code typed, and the camera where the browser has one. */
function CodeForm({ title, note, onEnter, onScan }: CodeFormProps) {
  const [typed, setTyped] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onEnter(typed)
  }
  return (
    <Card className={styles.card}>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.note}>{note}</p>
      <form className={styles.form} noValidate onSubmit={submit}>
        <TextField
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          label={LINK_COPY.code}
          onChangeText={setTyped}
          placeholder={LINK_COPY.codePlaceholder}
          value={typed}
        />
        <div className={styles.actions}>
          <Button
            isDisabled={cleanDeviceCode(typed) === null}
            isSubmit
            label={LINK_COPY.continue}
          />
          {canScanQr() && (
            <Button label={LINK_COPY.scan} onPress={onScan} variant={BUTTON_VARIANTS.secondary} />
          )}
        </div>
      </form>
    </Card>
  )
}

function Enter({ onEnter, onScan }: ViewProps) {
  return (
    <CodeForm
      note={LINK_COPY.enterNote}
      onEnter={onEnter}
      onScan={onScan}
      title={LINK_COPY.title}
    />
  )
}

function Unknown({ onEnter, onScan }: ViewProps) {
  return (
    <CodeForm
      note={LINK_COPY.unknownNote}
      onEnter={onEnter}
      onScan={onScan}
      title={LINK_COPY.unknownTitle}
    />
  )
}

/** What the camera's card says as it starts, looks, or cannot look. */
const SCAN_NOTES = {
  [QR_SCANNER_STATES.starting]: LINK_COPY.starting,
  [QR_SCANNER_STATES.scanning]: LINK_COPY.scanNote,
  [QR_SCANNER_STATES.denied]: LINK_COPY.noCamera,
  [QR_SCANNER_STATES.unavailable]: LINK_COPY.noCamera,
} as const satisfies Record<QrScannerState, string>

/** The camera, looking for the TV's QR code; a code it reads goes straight to the confirm step. */
function Scan({ onScanned, onType }: ViewProps) {
  const { videoRef, state } = useQrScanner({ onScan: onScanned })
  return (
    <Card className={styles.card}>
      <h2 className={styles.title}>{LINK_COPY.scan}</h2>
      <p aria-live="polite" className={styles.note}>
        {SCAN_NOTES[state]}
      </p>
      <video
        ref={videoRef}
        aria-label={LINK_COPY.camera}
        className={styles.camera}
        muted
        playsInline
      />
      <div className={styles.actions}>
        <Button
          label={LINK_COPY.typeInstead}
          onPress={onType}
          variant={BUTTON_VARIANTS.secondary}
        />
      </div>
    </Card>
  )
}

function Checking() {
  return (
    <Card className={styles.card}>
      <p aria-live="polite" className={styles.note}>
        {LINK_COPY.checking}
      </p>
    </Card>
  )
}

/*
 * The ask itself. It names the device, the account it would sign in as and the code, because a
 * scanned link says nothing about who made it: the listener checks the code against their own TV.
 */
function Confirm({ shown, deviceName, email, isBusy, onApprove, onLeave }: ViewProps) {
  return (
    <Card className={styles.card}>
      <h2 className={styles.title}>{LINK_COPY.confirmTitle}</h2>
      <p className={styles.note}>{LINK_COPY.asks({ device: deviceName, email })}</p>
      <p className={styles.note}>{LINK_COPY.onlyIf}</p>
      <output className={styles.code}>{shown}</output>
      <div className={styles.actions}>
        <Button isLoading={isBusy} label={LINK_COPY.approve} onPress={onApprove} />
        <Button
          isDisabled={isBusy}
          label={LINK_COPY.notMine}
          onPress={onLeave}
          variant={BUTTON_VARIANTS.secondary}
        />
      </div>
    </Card>
  )
}

function Approved({ onLeave }: ViewProps) {
  return (
    <Card className={styles.card}>
      <h2 className={styles.title}>{LINK_COPY.approvedTitle}</h2>
      <p aria-live="polite" className={styles.note}>
        {LINK_COPY.approvedNote}
      </p>
      <div className={styles.actions}>
        <Button label={LINK_COPY.done} onPress={onLeave} />
      </div>
    </Card>
  )
}

function Failed({ onRetry }: ViewProps) {
  return (
    <Card className={styles.card}>
      <h2 className={styles.title}>{LINK_COPY.failedTitle}</h2>
      <p className={styles.note}>{LINK_COPY.failedNote}</p>
      <div className={styles.actions}>
        <Button label={LINK_COPY.tryAgain} onPress={onRetry} />
      </div>
    </Card>
  )
}

const VIEWS = {
  [VIEW_KEYS.enter]: Enter,
  [VIEW_KEYS.scan]: Scan,
  [VIEW_KEYS.checking]: Checking,
  [VIEW_KEYS.unknown]: Unknown,
  [VIEW_KEYS.confirm]: Confirm,
  [VIEW_KEYS.approved]: Approved,
  [VIEW_KEYS.failed]: Failed,
} as const satisfies Record<ViewKey, ComponentType<ViewProps>>

/**
 * `/link`: approves the code a TV shows, so the TV signs in as the listener signed in here. The
 * code comes from the TV's QR code read by this device's camera, typed in, or the address's own
 * `?code=`; the page always names the device, the account and the code before it approves,
 * since a scanned code proves nothing about who made it. The account database does the work
 * (`@raven/core`'s `deviceSignInRequest` and `approveDeviceSignIn`), as raven's own `/link` does.
 */
export function DeviceLink() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const code = cleanDeviceCode(params.get(DEVICE_LINK_PARAM) ?? '')
  const { client, userId } = useAccountData()
  const email = useQuery(queries.accountQuery(userId)).data?.email ?? ''
  const [isScanning, setIsScanning] = useState(false)

  const request = useQuery({
    queryKey: [DEVICE_QUERY_KEY, userId, code],
    queryFn: () => client?.deviceSignInRequest({ code: code ?? '' }) ?? null,
    enabled: client !== null && userId !== null && code !== null,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })
  const approve = useMutation({
    mutationFn: async (approved: string) =>
      (await client?.approveDeviceSignIn({ code: approved })) ?? false,
  })

  const approval = deviceApprovalStateOf({
    canAsk: client !== null && userId !== null,
    code,
    deviceName: request.data,
    isApproved: approve.data,
    isFailed: request.isError || approve.isError,
  })
  const View = VIEWS[isScanning ? VIEW_KEYS.scan : approval]
  const askAbout = (typed: string) => {
    approve.reset()
    setParams({ [DEVICE_LINK_PARAM]: typed }, { replace: true })
  }

  return (
    <Page>
      <PageHeader title={LINK_COPY.title} />
      <View
        deviceName={request.data ?? ''}
        email={email}
        isBusy={approve.isPending}
        onApprove={() => {
          if (code !== null) approve.mutate(code)
        }}
        onEnter={askAbout}
        onLeave={() => navigate(WREN_ROUTES.home, { replace: true })}
        onRetry={() => {
          approve.reset()
          void request.refetch()
        }}
        onScan={() => setIsScanning(true)}
        onScanned={(text) => {
          const scanned = scannedDeviceCode(text)
          if (scanned === null) return
          setIsScanning(false)
          askAbout(shownDeviceCode(scanned))
        }}
        onType={() => setIsScanning(false)}
        shown={code === null ? '' : shownDeviceCode(code)}
      />
    </Page>
  )
}
