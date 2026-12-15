import {
  type Account,
  ApiError,
  AUTH_REFUSALS,
  MEMBER_STATUSES,
  type MemberStatusChange,
  signedUpLabel,
} from '@raven/core'
import {
  RAVEN_SERVER,
  RESET_NOTICES,
  type ResetOutcome,
  requestPasswordReset,
} from '@raven/native/headless'
import {
  memberStatusEdits,
  mutationKeys,
  useOptimisticMutation,
} from '@raven/ui/headless'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentType, useState } from 'react'
import { Alert } from 'react-native'

import { SettingsButton, SettingsChoice, SettingsLine, SettingsSection } from '@/layouts'
import type { AppQueries } from '@/queries/useAppQueries'
import { ADMIN_COPY, MEMBER_STATUS_LABELS, NOBODY_LABELS } from '@/screens/adminCopy'

type MemberStatus = Account['status']
type StatusChange = MemberStatusChange['status']

const STATUSES: readonly MemberStatus[] = Object.values(MEMBER_STATUSES)

const ACTION_KEYS = {
  approve: 'approve',
  restore: 'restore',
  reset: 'reset',
  remove: 'remove',
} as const
type ActionKey = (typeof ACTION_KEYS)[keyof typeof ACTION_KEYS]

type MemberActionsProps = {
  member: Account
  onChange: (status: StatusChange) => void
  // Emails the member a link to choose a new password.
  onReset: () => void
  isResetting: boolean
}

// What sending a member a password reset came to, in the owner's words.
const RESET_COPY = {
  [RESET_NOTICES.sent]: ADMIN_COPY.resetSent,
  [RESET_NOTICES.rateLimited]: ADMIN_COPY.resetRateLimited,
  [RESET_NOTICES.unreachable]: ADMIN_COPY.resetUnreachable,
} as const satisfies Record<ResetOutcome, (email: string) => string>

type SendResetProps = { email: string }

// Emails one account the reset link; it answers every failure as its outcome.
const sendReset = ({ email }: SendResetProps): Promise<ResetOutcome> =>
  requestPasswordReset({ origin: RAVEN_SERVER.origin, email })

/**
 * Remove access asks first, in the system's alert, which a finger and a remote both answer:
 * Cancel, Suspend (an account already suspended is not offered it again) or Remove access.
 */
const askToRemove = ({ member, onChange }: MemberActionsProps): void =>
  Alert.alert(ADMIN_COPY.removeAsk(member.email), ADMIN_COPY.removeHint, [
    { text: ADMIN_COPY.cancel, style: 'cancel' },
    ...(member.status === MEMBER_STATUSES.suspended
      ? []
      : [{ text: ADMIN_COPY.suspend, onPress: () => onChange(MEMBER_STATUSES.suspended) }]),
    {
      text: ADMIN_COPY.remove,
      style: 'destructive',
      onPress: () => onChange(MEMBER_STATUSES.revoked),
    },
  ])

const approve = ({ onChange }: MemberActionsProps): void => onChange(MEMBER_STATUSES.approved)

const askForReset = ({ onReset }: MemberActionsProps): void => onReset()

/**
 * What each action says, how a screen reader names it among many rows, and what a press does: a
 * change at once, the question Remove access asks, or the password reset email.
 */
const ACTIONS = {
  [ACTION_KEYS.approve]: {
    label: ADMIN_COPY.approve,
    nameFor: ADMIN_COPY.approveFor,
    press: approve,
  },
  [ACTION_KEYS.restore]: {
    label: ADMIN_COPY.restore,
    nameFor: ADMIN_COPY.restoreFor,
    press: approve,
  },
  [ACTION_KEYS.reset]: {
    label: ADMIN_COPY.reset,
    nameFor: ADMIN_COPY.resetFor,
    press: askForReset,
  },
  [ACTION_KEYS.remove]: {
    label: ADMIN_COPY.remove,
    nameFor: ADMIN_COPY.removeFor,
    press: askToRemove,
  },
} as const satisfies Record<
  ActionKey,
  {
    label: string
    nameFor: (email: string) => string
    press: (props: MemberActionsProps) => void
  }
>

/**
 * What each status's row offers, and whether it names its status above its buttons. Every account
 * that can still sign in can be sent a password reset; a removed one cannot use this Raven.
 */
const ROW_ACTIONS = {
  [MEMBER_STATUSES.pending]: {
    isTagged: false,
    actions: [ACTION_KEYS.approve, ACTION_KEYS.reset, ACTION_KEYS.remove],
  },
  [MEMBER_STATUSES.approved]: {
    isTagged: false,
    actions: [ACTION_KEYS.reset, ACTION_KEYS.remove],
  },
  [MEMBER_STATUSES.revoked]: { isTagged: false, actions: [ACTION_KEYS.approve] },
  [MEMBER_STATUSES.suspended]: {
    isTagged: true,
    actions: [ACTION_KEYS.restore, ACTION_KEYS.reset, ACTION_KEYS.remove],
  },
} as const satisfies Record<MemberStatus, { isTagged: boolean; actions: readonly ActionKey[] }>

const OwnerActions = () => <SettingsLine text={ADMIN_COPY.owner} />

const StatusActions = (props: MemberActionsProps) => {
  const { member } = props
  const { isTagged, actions } = ROW_ACTIONS[member.status]
  return (
    <>
      {isTagged && <SettingsLine text={MEMBER_STATUS_LABELS[member.status]} />}
      {actions.map((action) => (
        <SettingsButton
          key={action}
          // One password reset is sent at a time.
          isDisabled={action === ACTION_KEYS.reset && props.isResetting}
          name={ACTIONS[action].nameFor(member.email)}
          onPress={() => ACTIONS[action].press(props)}
          text={ACTIONS[action].label}
        />
      ))}
    </>
  )
}

const ROW_STATES = { owner: 'owner', actions: 'actions' } as const
type RowState = (typeof ROW_STATES)[keyof typeof ROW_STATES]

const MEMBER_ACTIONS = {
  [ROW_STATES.owner]: OwnerActions,
  [ROW_STATES.actions]: StatusActions,
} as const satisfies Record<RowState, ComponentType<MemberActionsProps>>

type AdminUsersProps = { session: AppQueries; ownerId: string }

/**
 * Admin's Users, as the web's: the accounts by access, picked as the web's tabs are, each with
 * when it signed up and what can be done to it. Removing asks first, in the system's alert, and
 * offers to suspend the account instead. Send password reset emails the account the link sign-in's
 * Forgot password? sends, and the section says what it came to. A refusal as not the owner takes
 * the section away, since the server's say-so wins over the account's own flag.
 */
export const AdminUsers = ({ session: { api, queries }, ownerId }: AdminUsersProps) => {
  const queryClient = useQueryClient()
  const members = useQuery(queries.membersQuery(ownerId))
  const setStatus = useOptimisticMutation({
    mutationKey: mutationKeys.members,
    mutationFn: (request: Parameters<typeof api.setMemberStatus>[0]) =>
      api.setMemberStatus(request),
    edits: ({ id, change }) => memberStatusEdits({ queries, userId: ownerId, id, change }),
    settle: () =>
      queryClient.invalidateQueries({ queryKey: queries.membersQuery(ownerId).queryKey }),
  })
  const [tab, setTab] = useState<MemberStatus>(MEMBER_STATUSES.pending)
  // One password reset at a time; while it is on its way, what the last one came to is gone.
  const reset = useMutation({ mutationFn: sendReset })
  const isRefused =
    members.error instanceof ApiError &&
    (members.error.refusal?.reason ?? null) === AUTH_REFUSALS.notOwner
  const withStatus = (status: MemberStatus) =>
    members.data?.filter((member) => member.status === status) ?? []
  const shown = withStatus(tab)
  const options = STATUSES.map((status) => ({
    key: status,
    label: ADMIN_COPY.tabLabel({
      status: MEMBER_STATUS_LABELS[status],
      count: withStatus(status).length,
    }),
  }))

  type ChangeProps = { member: Account; status: StatusChange }

  const change = ({ member, status }: ChangeProps) =>
    setStatus.mutate({ id: member.id, change: { status } })
  return (
    !isRefused && (
      <SettingsSection note={ADMIN_COPY.usersHint} title={ADMIN_COPY.users}>
        {members.isPending && <SettingsLine text={ADMIN_COPY.reading} />}
        {members.error !== null && <SettingsLine isAlert text={members.error.message} />}
        {setStatus.failure !== null && (
          <SettingsLine isAlert text={`${ADMIN_COPY.changeFailed}${setStatus.failure.message}`} />
        )}
        {members.data !== undefined && (
          <SettingsChoice
            label={ADMIN_COPY.accounts}
            onChoose={setTab}
            options={options}
            value={tab}
          />
        )}
        {/* Under the picker, so it stays where it was pressed when the line shows. */}
        {reset.data !== undefined && (
          <SettingsLine
            isAlert={reset.data !== RESET_NOTICES.sent}
            text={RESET_COPY[reset.data](reset.variables.email)}
          />
        )}
        {members.data !== undefined && shown.length === 0 && (
          <SettingsLine text={NOBODY_LABELS[tab]} />
        )}
        {shown.map((member) => {
          const Actions = MEMBER_ACTIONS[member.isOwner ? ROW_STATES.owner : ROW_STATES.actions]
          return (
            <SettingsSection
              key={member.id}
              note={signedUpLabel({ signedUpAt: member.signedUpAt })}
              title={member.email}
            >
              <Actions
                isResetting={reset.isPending}
                member={member}
                onChange={(status) => change({ member, status })}
                onReset={() => reset.mutate({ email: member.email })}
              />
            </SettingsSection>
          )
        })}
      </SettingsSection>
    )
  )
}
