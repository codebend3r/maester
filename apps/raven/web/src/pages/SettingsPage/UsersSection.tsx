import { type ComponentType, type RefObject, useId, useRef, useState } from 'react'
import {
  type Account,
  type MemberStatusChange,
  ApiError,
  AUTH_REFUSALS,
  MEMBER_STATUSES,
  RESET_NOTICES,
  type ResetOutcome,
  signedUpLabel,
} from '@raven/core'
import { BUTTON_TONES, Button, type ButtonTone, classNames } from '@raven/ui'
import { MEMBER_STATUS_NAMES, USERS_ACTION_COPY, USERS_NOBODY_COPY } from '@raven/ui/headless'
import { Bone, Loading } from '@/components/Skeleton/Skeleton'
import { Tabs } from '@/components/Tabs/Tabs'
import { useMembers, usePasswordReset } from '@/lib/useMembers'
import { useReturnFocus } from '@/lib/useReturnFocus'
import type { MemberStatus } from '@/pages/SettingsPage/memberStatus'
import { RemoveAccessDialog } from '@/pages/SettingsPage/RemoveAccessDialog'
import { Titled } from '@/pages/SettingsPage/Titled'
import { SETTINGS_COPY, USERS_RESET_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/SettingsPage.module.scss'
import usersStyles from '@/pages/SettingsPage/UsersSection.module.scss'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

const TABS: readonly MemberStatus[] = Object.values(MEMBER_STATUSES)

const NOBODY = USERS_NOBODY_COPY satisfies Record<MemberStatus, string>

type ResetLineProps = { text: string }

const ResetSentLine = ({ text }: ResetLineProps) => <output className={styles.hint}>{text}</output>

const ResetFailedLine = ({ text }: ResetLineProps) => <Alert tone={ALERT_TONES.error}>{text}</Alert>

// How Accounts says what a password reset came to: word that it went, or an alert that it did not.
const RESET_LINES = {
  [RESET_NOTICES.sent]: ResetSentLine,
  [RESET_NOTICES.rateLimited]: ResetFailedLine,
  [RESET_NOTICES.unreachable]: ResetFailedLine,
} as const satisfies Record<ResetOutcome, ComponentType<ResetLineProps>>

type ResetLineOfProps = { email: string; outcome: ResetOutcome }

const ResetLine = ({ email, outcome }: ResetLineOfProps) => {
  const Line: ComponentType<ResetLineProps> = RESET_LINES[outcome]
  return <Line text={USERS_RESET_COPY[outcome](email)} />
}

// The changes a row makes at once, by the status each leaves the account in.
const CHANGE_KEYS = { approve: 'approve', restore: 'restore' } as const
type ChangeKey = (typeof CHANGE_KEYS)[keyof typeof CHANGE_KEYS]

// What each change says and how it looks, which status it leaves the account in, and how a screen reader names it among many rows.
const CHANGES = {
  [CHANGE_KEYS.approve]: {
    label: USERS_ACTION_COPY.approve,
    tone: BUTTON_TONES.primary,
    status: MEMBER_STATUSES.approved,
    nameFor: USERS_ACTION_COPY.approveFor,
  },
  [CHANGE_KEYS.restore]: {
    label: USERS_ACTION_COPY.restore,
    tone: BUTTON_TONES.primary,
    status: MEMBER_STATUSES.approved,
    nameFor: USERS_ACTION_COPY.restoreFor,
  },
} as const satisfies Record<
  ChangeKey,
  {
    label: string
    tone: ButtonTone
    status: MemberStatusChange['status']
    nameFor: (email: string) => string
  }
>

/**
 * What each status's row offers: whether it names its status beside the buttons, the changes it
 * makes at once, whether it can be sent a password reset (every account that can still sign in;
 * a removed one cannot use this Raven), and whether Remove access asks what to do.
 */
const ROW_ACTIONS = {
  [MEMBER_STATUSES.pending]: {
    isTagged: false,
    changes: [CHANGE_KEYS.approve],
    canReset: true,
    canRemove: true,
  },
  [MEMBER_STATUSES.approved]: { isTagged: false, changes: [], canReset: true, canRemove: true },
  [MEMBER_STATUSES.revoked]: {
    isTagged: false,
    changes: [CHANGE_KEYS.approve],
    canReset: false,
    canRemove: false,
  },
  [MEMBER_STATUSES.suspended]: {
    isTagged: true,
    changes: [CHANGE_KEYS.restore],
    canReset: true,
    canRemove: true,
  },
} as const satisfies Record<
  MemberStatus,
  { isTagged: boolean; changes: readonly ChangeKey[]; canReset: boolean; canRemove: boolean }
>

type MemberActionsProps = {
  member: Account
  removeButton: RefObject<HTMLButtonElement | null>
  onChange: (status: MemberStatusChange['status']) => void
  onAsk: () => void
  // Emails the account a link to choose a new password; one is sent at a time.
  onReset: () => void
  isResetting: boolean
}

const OwnerActions = () => <span className={usersStyles.aside}>{SETTINGS_COPY.users.owner}</span>

type StatusActionsProps = MemberActionsProps

const StatusActions = ({
  member,
  removeButton,
  onChange,
  onAsk,
  onReset,
  isResetting,
}: StatusActionsProps) => {
  const { isTagged, changes, canReset, canRemove } = ROW_ACTIONS[member.status]
  return (
    <>
      {isTagged && <span className={usersStyles.tag}>{MEMBER_STATUS_NAMES[member.status]}</span>}
      {changes.map((key) => (
        <Button
          key={key}
          tone={CHANGES[key].tone}
          aria-label={CHANGES[key].nameFor(member.email)}
          onClick={() => onChange(CHANGES[key].status)}
        >
          {CHANGES[key].label}
        </Button>
      ))}
      {canReset && (
        <Button
          tone={BUTTON_TONES.quiet}
          aria-label={USERS_ACTION_COPY.resetFor(member.email)}
          disabled={isResetting}
          onClick={onReset}
        >
          {USERS_ACTION_COPY.reset}
        </Button>
      )}
      {canRemove && (
        <Button
          ref={removeButton}
          tone={BUTTON_TONES.quiet}
          aria-label={USERS_ACTION_COPY.removeFor(member.email)}
          onClick={onAsk}
        >
          {USERS_ACTION_COPY.remove}
        </Button>
      )}
    </>
  )
}

const ROW_STATES = { owner: 'owner', actions: 'actions' } as const
type RowState = (typeof ROW_STATES)[keyof typeof ROW_STATES]

const MEMBER_ACTIONS = {
  [ROW_STATES.owner]: OwnerActions,
  [ROW_STATES.actions]: StatusActions,
} as const satisfies Record<RowState, ComponentType<MemberActionsProps>>

type MemberRowProps = Omit<MemberActionsProps, 'removeButton'> & { isAsking: boolean }

/**
 * One account, when it signed up and what can be done to it. Remove access
 * asks first, in a dialog; once it closes, focus goes back to Remove access.
 * The owner's row has no actions: the owner cannot lose access from here, and
 * resets their own password from the sign-in page.
 */
const MemberRow = ({ member, isAsking, ...actions }: MemberRowProps) => {
  const removeButton = useRef<HTMLButtonElement>(null)
  useReturnFocus({ isOpen: isAsking, target: removeButton })
  const Actions = MEMBER_ACTIONS[member.isOwner ? ROW_STATES.owner : ROW_STATES.actions]
  const signedUp = signedUpLabel({ signedUpAt: member.signedUpAt })

  return (
    <li className={classNames([usersStyles.member, member.isOwner && usersStyles.owner])}>
      <span className={usersStyles.email}>{member.email}</span>
      {signedUp !== null && (
        <time className={usersStyles.signedUp} dateTime={member.signedUpAt}>
          {signedUp}
        </time>
      )}
      <div className={usersStyles.actions}>
        <Actions member={member} removeButton={removeButton} {...actions} />
      </div>
    </li>
  )
}

type UsersSectionProps = { userId: string }

/**
 * Who may use this Raven, for its owner `userId`: the accounts in a tab for
 * each access status, each row with what can be done to it. Send password reset
 * emails an account the link Forgot password sends, and the section says what
 * it came to. The server's say-so wins over the account's own flag: a refusal
 * as not the owner takes the section away.
 */
export const UsersSection = ({ userId }: UsersSectionProps) => {
  const headingId = useId()
  const { members, setStatus } = useMembers({ userId })
  const reset = usePasswordReset()
  const [tab, setTab] = useState<MemberStatus>(MEMBER_STATUSES.pending)
  const [asking, setAsking] = useState<string | null>(null)

  const isRefused =
    members.error instanceof ApiError &&
    (members.error.refusal?.reason ?? null) === AUTH_REFUSALS.notOwner

  const withStatus = (status: MemberStatus) =>
    members.data?.filter((member) => member.status === status) ?? []
  const shown = withStatus(tab)

  const askingAbout = members.data?.find((member) => member.id === asking)

  type ChangeProps = { member: Account; status: MemberStatusChange['status'] }

  const change = ({ member, status }: ChangeProps) => {
    setAsking(null)
    setStatus.mutate({ id: member.id, change: { status } })
  }

  return (
    !isRefused && (
      <section className={styles.section} aria-labelledby={headingId}>
        <header className={styles.sectionHead}>
          <h2 id={headingId} className={styles.heading}>
            <Titled icon="list">{SETTINGS_COPY.users.heading}</Titled>
          </h2>
          <p className={styles.help}>{SETTINGS_COPY.users.help}</p>
        </header>
        {members.isError && <Alert tone={ALERT_TONES.error}>{members.error.message}</Alert>}
        {setStatus.failure && (
          <Alert tone={ALERT_TONES.error}>
            {SETTINGS_COPY.users.changeFailed}
            {setStatus.failure.message}
          </Alert>
        )}
        {members.isPending && (
          <Loading label={SETTINGS_COPY.users.reading}>
            <Bone shape="heading" />
            <Bone shape="heading" />
          </Loading>
        )}
        {members.data && (
          <Tabs
            label={SETTINGS_COPY.users.tabs}
            tabs={TABS.map((status) => ({
              value: status,
              label: MEMBER_STATUS_NAMES[status],
              count: withStatus(status).length,
            }))}
            chosen={tab}
            onChoose={setTab}
          >
            {/* Under the tabs, so they stay where they were pressed when it shows. */}
            {reset.last !== null && <ResetLine {...reset.last} />}
            {shown.length === 0 && <p className={styles.hint}>{NOBODY[tab]}</p>}
            {shown.length > 0 && (
              <ul className={usersStyles.members}>
                {shown.map((member) => (
                  <MemberRow
                    key={member.id}
                    member={member}
                    isAsking={asking === member.id}
                    onChange={(status) => change({ member, status })}
                    onAsk={() => setAsking(member.id)}
                    onReset={() => reset.send(member.email)}
                    isResetting={reset.isSending}
                  />
                ))}
              </ul>
            )}
          </Tabs>
        )}
        {askingAbout !== undefined && (
          <RemoveAccessDialog
            member={askingAbout}
            onChoose={(status) => change({ member: askingAbout, status })}
            onClose={() => setAsking(null)}
          />
        )}
      </section>
    )
  )
}
