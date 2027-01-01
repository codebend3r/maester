import {
  type Account,
  type DateFormat,
  MEMBER_STATUSES,
  type MemberStatusChange,
  signedUpLabel,
} from '@raven/core'
import { SETTING_ROWS, SETTING_SCOPES, memberGroupsOf, useServerMembers } from '@raven/ui/settings'
import type { ComponentType } from 'react'

import { useAccountDateFormat } from '@/account/accountData'
import { QueryRows } from '@/components/settings/QueryRows'
import { FactRow, FailureRow, LineRow, SheetRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { VEGA_COPY } from '@/copy'
import { queries, useMe } from '@/queries/queries'
import type { SettingsSectionProps } from '@/screens/settings/sectionProps'
import { api } from '@/server/server'
import { refusalOf } from '@/settings/failure'
import { type MemberAction, memberActionsOf } from '@/settings/members'
import {
  type SettingsSheet,
  type SheetOption,
  confirmSheetOf,
  useSettingsSheet,
} from '@/settings/sheet'

const { users: USERS } = SETTING_ROWS

// How an account with no access lost it, and what a press of any other opens.
const MEMBER_VALUES = {
  [MEMBER_STATUSES.pending]: USERS.manage,
  [MEMBER_STATUSES.approved]: USERS.manage,
  [MEMBER_STATUSES.suspended]: USERS.suspended,
  [MEMBER_STATUSES.revoked]: USERS.removed,
} as const satisfies Record<Account['status'], string>

type StatusRequest = { id: string; change: MemberStatusChange }

type MemberSheetProps = { member: Account; onChange: (status: MemberAction['status']) => void }

// What may be done to an account. Whatever takes access away, or gives it back, asks first in a sheet of its own.
const memberSheetOf = ({ member, onChange }: MemberSheetProps): SettingsSheet => {
  const optionOf = ({ label, status, ask }: MemberAction): SheetOption => ({
    key: status,
    label,
    hint: ask?.note ?? null,
    isChosen: false,
    onChoose: () =>
      ask === null
        ? onChange(status)
        : useSettingsSheet.getState().swap(
            confirmSheetOf({
              title: ask.titleFor(member.email),
              note: ask.note,
              action: label,
              onConfirm: () => onChange(status),
            }),
          ),
  })
  return { title: member.email, note: null, options: memberActionsOf(member).map(optionOf) }
}

type MemberRowProps = {
  member: Account
  dateFormat: DateFormat
  onChange: (request: StatusRequest) => void
}

const signedUpHintOf = ({ member, dateFormat }: MemberRowProps): string | null =>
  signedUpLabel({ signedUpAt: member.signedUpAt, format: dateFormat })

// The owner's own account, only read.
const OwnerRow = (props: MemberRowProps) => (
  <FactRow hint={signedUpHintOf(props)} label={props.member.email} value={USERS.owner} />
)

// Anyone else's account, and what Select opens over it.
const ManagedRow = (props: MemberRowProps) => {
  const { member, onChange } = props
  return (
    <SheetRow
      hint={signedUpHintOf(props)}
      label={member.email}
      sheet={memberSheetOf({
        member,
        onChange: (status) => onChange({ id: member.id, change: { status } }),
      })}
      value={MEMBER_VALUES[member.status]}
    />
  )
}

const MEMBER_KINDS = { owner: 'owner', managed: 'managed' } as const

type MemberKind = (typeof MEMBER_KINDS)[keyof typeof MEMBER_KINDS]

const MEMBER_ROWS = {
  [MEMBER_KINDS.owner]: OwnerRow,
  [MEMBER_KINDS.managed]: ManagedRow,
} as const satisfies Record<MemberKind, ComponentType<MemberRowProps>>

const MemberRow = (props: MemberRowProps) => {
  const Row = MEMBER_ROWS[props.member.isOwner ? MEMBER_KINDS.owner : MEMBER_KINDS.managed]
  return <Row {...props} />
}

// Who may use this server: who waits, who is in, and who has no access any more.
export const UsersSection = ({ focusList }: SettingsSectionProps) => {
  const userId = useMe().data?.id ?? null
  const { members, setStatus } = useServerMembers({ api, queries, userId })
  const dateFormat = useAccountDateFormat()
  const { waiting, approved, noAccess } = memberGroupsOf(members.data ?? [])
  const refusal = refusalOf({ error: setStatus.failure, say: VEGA_COPY.settings.notChanged })
  const change = (request: StatusRequest) => {
    // The account's row leaves for another group, so the remote goes to the list instead of back to it.
    useSettingsSheet.getState().landOn(focusList)
    setStatus.mutate(request)
  }
  const rowOf = (member: Account) => (
    <MemberRow key={member.id} dateFormat={dateFormat} member={member} onChange={change} />
  )
  return (
    <>
      <SettingsGroup heading={waiting.heading} scope={SETTING_SCOPES.everyone}>
        <FailureRow text={refusal} />
        <QueryRows query={members}>
          {waiting.members.length === 0 && <LineRow text={waiting.nobody} />}
          {waiting.members.map(rowOf)}
        </QueryRows>
      </SettingsGroup>
      {approved.members.length > 0 && (
        <SettingsGroup heading={approved.heading} scope={SETTING_SCOPES.everyone}>
          {approved.members.map(rowOf)}
        </SettingsGroup>
      )}
      {noAccess.members.length > 0 && (
        <SettingsGroup heading={noAccess.heading} scope={SETTING_SCOPES.everyone}>
          {noAccess.members.map(rowOf)}
        </SettingsGroup>
      )}
    </>
  )
}
