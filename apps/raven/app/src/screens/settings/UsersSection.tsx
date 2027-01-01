import { type Account, MEMBER_STATUSES, type MemberStatusChange } from '@raven/core'
import {
  RAVEN_SERVER,
  RESET_NOTICES,
  type ResetOutcome,
  requestPasswordReset,
} from '@raven/native/headless'
import {
  SETTING_ROWS,
  SETTING_SCOPES,
  USERS_ACTION_COPY as ACTIONS,
  memberGroupsOf,
  memberOfferOf,
  memberStandingOf,
  useServerMembers,
} from '@raven/ui/headless'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { Alert } from 'react-native'

import { SettingsGroup, SettingsItem, SettingsNotice } from '@/layouts'
import { SETTINGS_TONES } from '@/layouts/settingsKit'
import { useDateFormat } from '@/queries/accountPreferences'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { type OwnerProps, forOwner } from '@/screens/settings/sectionViews'

const ROWS = SETTING_ROWS.users
const COPY = SETTINGS_COPY.users

type StatusChange = MemberStatusChange['status']

type MemberChangeProps = { member: Account; onChange: (status: StatusChange) => void }

/**
 * Remove access asks first, in the system's alert, which a finger and a remote both answer:
 * Cancel, Suspend (an account already suspended is not offered it again) or Remove access.
 */
const askToRemove = ({ member, onChange }: MemberChangeProps): void =>
  Alert.alert(ROWS.removeAsk(member.email), ROWS.removeHint, [
    { text: SETTINGS_COPY.cancel, style: 'cancel' },
    ...(member.status === MEMBER_STATUSES.suspended
      ? []
      : [{ text: ROWS.suspend, onPress: () => onChange(MEMBER_STATUSES.suspended) }]),
    {
      text: ACTIONS.remove,
      style: 'destructive',
      onPress: () => onChange(MEMBER_STATUSES.revoked),
    },
  ])

const MEMBER_ACTIONS = { reset: 'reset', remove: 'remove' } as const

type MemberRowProps = MemberChangeProps & {
  // Emails the account a link to choose a new password; one is sent at a time.
  onReset: () => void
  isResetting: boolean
}

/**
 * One account, when it signed up and what can be done to it: let in with a button, the rest in
 * its menu. The owner's row has no actions: the owner cannot lose access from here, and resets
 * their own password from the sign-in page.
 */
const MemberRow = ({ member, onChange, onReset, isResetting }: MemberRowProps) => {
  const dateFormat = useDateFormat()
  const { letIn, canReset, canRemove } = memberOfferOf(member)
  const resetAction = {
    key: MEMBER_ACTIONS.reset,
    label: ACTIONS.reset,
    isDestructive: false,
    isDisabled: isResetting,
    onPress: onReset,
  }
  const removeAction = {
    key: MEMBER_ACTIONS.remove,
    label: ACTIONS.remove,
    isDestructive: true,
    onPress: () => askToRemove({ member, onChange }),
  }
  const actions = [...(canReset ? [resetAction] : []), ...(canRemove ? [removeAction] : [])]
  const button =
    letIn === null
      ? null
      : {
          text: letIn.label,
          name: letIn.nameFor(member.email),
          tone: SETTINGS_TONES.primary,
          onPress: () => onChange(MEMBER_STATUSES.approved),
        }
  const menu = actions.length === 0 ? null : { name: COPY.more(member.email), actions }
  return (
    <SettingsItem
      button={button}
      hint={memberStandingOf({ member, format: dateFormat })}
      label={member.email}
      menu={menu}
      tvValue={ROWS.manage}
      value={member.isOwner ? ROWS.owner : null}
    />
  )
}

type SendResetProps = { email: string }

// Emails one account the reset link; it answers every failure as its outcome.
const sendReset = ({ email }: SendResetProps): Promise<ResetOutcome> =>
  requestPasswordReset({ origin: RAVEN_SERVER.origin, email })

type ChangeProps = { member: Account; status: StatusChange }

/**
 * Who may use this Raven: the accounts waiting, the ones let in and the ones kept out. What a
 * change or a password reset came to is said under the account it was for. The server's say-so
 * wins over the account's own flag: a refusal as not the owner takes them away.
 */
export const UsersSection = forOwner(({ session: { api, queries }, ownerId }: OwnerProps) => {
  const { members, setStatus, isRefused } = useServerMembers({ api, queries, userId: ownerId })
  const [changedId, setChangedId] = useState<string | null>(null)
  // One password reset at a time; while it is on its way, what the last one came to is gone.
  const reset = useMutation({ mutationFn: sendReset })
  const change = ({ member, status }: ChangeProps) => {
    setChangedId(member.id)
    setStatus.mutate({ id: member.id, change: { status } })
  }
  const groups = isRefused ? [] : Object.values(memberGroupsOf(members.data ?? []))
  return groups.map(
    ({ heading, nobody, note, members: shown }, index) =>
      (index === 0 || members.data !== undefined) && (
        <SettingsGroup key={heading} heading={heading} note={note} scope={SETTING_SCOPES.everyone}>
          {members.isPending && <SettingsNotice text={COPY.reading} />}
          {index === 0 && members.error !== null && (
            <SettingsNotice isAlert text={members.error.message} />
          )}
          {members.data !== undefined && shown.length === 0 && <SettingsNotice text={nobody} />}
          {shown.map((member) => (
            <Fragment key={member.id}>
              <MemberRow
                isResetting={reset.isPending}
                member={member}
                onChange={(status) => change({ member, status })}
                onReset={() => reset.mutate({ email: member.email })}
              />
              {reset.data !== undefined && reset.variables.email === member.email && (
                <SettingsNotice
                  isAlert={reset.data !== RESET_NOTICES.sent}
                  text={COPY.reset[reset.data](member.email)}
                />
              )}
              {setStatus.failure !== null && changedId === member.id && (
                <SettingsNotice isAlert text={COPY.changeFailed(setStatus.failure.message)} />
              )}
            </Fragment>
          ))}
        </SettingsGroup>
      ),
  )
})

// How many accounts wait to be let in; nothing while none does.
export const UsersValue = forOwner(({ session: { queries }, ownerId }: OwnerProps) => {
  const { data } = useQuery(queries.membersQuery(ownerId))
  const waiting = data?.filter(({ status }) => status === MEMBER_STATUSES.pending).length ?? 0
  return waiting > 0 && ROWS.countWaiting(waiting)
})
