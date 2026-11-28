import {
  type Account,
  ApiError,
  AUTH_REFUSALS,
  MEMBER_STATUSES,
  type MemberStatusChange,
  signedUpLabel,
} from '@raven/core'
import {
  memberStatusEdits,
  mutationKeys,
  queryKeys,
  useOptimisticMutation,
} from '@raven/ui/headless'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentType, useState } from 'react'
import { Alert } from 'react-native'

import { SettingsButton, SettingsChoice, SettingsLine, SettingsSection } from '@/layouts'
import type { AppQueries } from '@/queries/useAppQueries'
import { ADMIN_COPY, MEMBER_STATUS_LABELS, NOBODY_LABELS } from '@/screens/adminCopy'

type MemberStatus = Account['status']
type StatusChange = MemberStatusChange['status']

const STATUSES: readonly MemberStatus[] = Object.values(MEMBER_STATUSES)

const ACTION_KEYS = { approve: 'approve', restore: 'restore', remove: 'remove' } as const
type ActionKey = (typeof ACTION_KEYS)[keyof typeof ACTION_KEYS]

type MemberActionsProps = { member: Account; onChange: (status: StatusChange) => void }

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

/**
 * What each action says, how a screen reader names it among many rows, and what a press does: a
 * change at once, or the question Remove access asks.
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

/** What each status's row offers, and whether it names its status above its buttons. */
const ROW_ACTIONS = {
  [MEMBER_STATUSES.pending]: {
    isTagged: false,
    actions: [ACTION_KEYS.approve, ACTION_KEYS.remove],
  },
  [MEMBER_STATUSES.approved]: { isTagged: false, actions: [ACTION_KEYS.remove] },
  [MEMBER_STATUSES.revoked]: { isTagged: false, actions: [ACTION_KEYS.approve] },
  [MEMBER_STATUSES.suspended]: {
    isTagged: true,
    actions: [ACTION_KEYS.restore, ACTION_KEYS.remove],
  },
} as const satisfies Record<MemberStatus, { isTagged: boolean; actions: readonly ActionKey[] }>

const OwnerActions = () => <SettingsLine text={ADMIN_COPY.owner} />

const StatusActions = ({ member, onChange }: MemberActionsProps) => {
  const { isTagged, actions } = ROW_ACTIONS[member.status]
  return (
    <>
      {isTagged && <SettingsLine text={MEMBER_STATUS_LABELS[member.status]} />}
      {actions.map((action) => (
        <SettingsButton
          key={action}
          isDisabled={false}
          name={ACTIONS[action].nameFor(member.email)}
          onPress={() => ACTIONS[action].press({ member, onChange })}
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
 * offers to suspend the account instead. A refusal as not the owner takes the section away,
 * since the server's say-so wins over the account's own flag.
 */
export const AdminUsers = ({ session: { api, queries }, ownerId }: AdminUsersProps) => {
  const queryClient = useQueryClient()
  const members = useQuery(queries.membersQuery(ownerId))
  const setStatus = useOptimisticMutation({
    mutationKey: mutationKeys.members,
    mutationFn: (request: Parameters<typeof api.setMemberStatus>[0]) =>
      api.setMemberStatus(request),
    edits: ({ id, change }) => memberStatusEdits({ userId: ownerId, id, change }),
    settle: () => queryClient.invalidateQueries({ queryKey: queryKeys.members(ownerId) }),
  })
  const [tab, setTab] = useState<MemberStatus>(MEMBER_STATUSES.pending)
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
              <Actions member={member} onChange={(status) => change({ member, status })} />
            </SettingsSection>
          )
        })}
      </SettingsSection>
    )
  )
}
