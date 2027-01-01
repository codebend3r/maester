import {
  type Account,
  MEMBER_STATUSES,
  type MemberStatusChange,
  RESET_NOTICES,
  type ResetOutcome,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import {
  SETTING_ROWS,
  SETTING_SCOPES,
  USERS_ACTION_COPY as ACTIONS,
  memberGroupsOf,
  memberOfferOf,
  memberStandingOf,
  useServerMembers,
} from '@raven/ui/headless'
import { type ComponentType, useRef, useState } from 'react'
import { RowMenu, type RowMenuAction } from '@/components/SettingRows/RowMenu'
import { RowProblem, RowSaid, WaitingRows } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { ROW_FOLDS, RowList, SettingRow } from '@/components/SettingRows/SettingRow'
import { useDateFormat } from '@/lib/accountPreferences'
import { api } from '@/lib/api'
import { ravenQueries } from '@/lib/queries'
import { usePasswordReset } from '@/lib/usePasswordReset'
import { useReturnFocus } from '@/lib/useReturnFocus'
import { MemberBudget } from '@/pages/SettingsPage/MemberBudget'
import { RemoveAccessDialog } from '@/pages/SettingsPage/RemoveAccessDialog'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/MembersGroups.module.scss'

const ROWS = SETTING_ROWS.users
const COPY = SETTINGS_COPY.users

type MemberRowProps = {
  member: Account
  isAsking: boolean
  onLetIn: () => void
  onAsk: () => void
  // Emails the account a link to choose a new password; one is sent at a time.
  onReset: () => void
  isResetting: boolean
}

/**
 * One account, when it signed up and what can be done to it: let in with a button, the rest in
 * its menu, and its daily request budget once it is let in. Remove access asks first, in a
 * dialog, and focus comes back to the menu once it closes. The owner's row has no actions: the
 * owner cannot lose access from here, and resets their own password from the sign-in page.
 */
const MemberRow = ({ member, isAsking, onLetIn, onAsk, onReset, isResetting }: MemberRowProps) => {
  const dateFormat = useDateFormat()
  const menuButton = useRef<HTMLButtonElement>(null)
  useReturnFocus({ isOpen: isAsking, target: menuButton })
  const { letIn, canReset, canRemove } = memberOfferOf(member)
  const actions = [
    ...(canReset
      ? [
          {
            key: ACTIONS.reset,
            label: ACTIONS.reset,
            icon: 'reset',
            isDisabled: isResetting,
            onPick: onReset,
          } as const satisfies RowMenuAction,
        ]
      : []),
    ...(canRemove
      ? [
          {
            key: ACTIONS.remove,
            label: ACTIONS.remove,
            icon: 'close',
            isDanger: true,
            onPick: onAsk,
          } as const satisfies RowMenuAction,
        ]
      : []),
  ]
  const hasBudget = member.status === MEMBER_STATUSES.approved && !member.isOwner
  const standing = memberStandingOf({ member, format: dateFormat })
  return (
    <li>
      <SettingRow
        label={member.email}
        hint={standing !== null && <time dateTime={member.signedUpAt}>{standing}</time>}
        fold={hasBudget ? ROW_FOLDS.control : undefined}
      >
        {hasBudget && <MemberBudget member={member} />}
        {member.isOwner && <span className={styles.owner}>{ROWS.owner}</span>}
        {letIn !== null && (
          <Button
            tone={BUTTON_TONES.primary}
            aria-label={letIn.nameFor(member.email)}
            onClick={onLetIn}
          >
            {letIn.label}
          </Button>
        )}
        {actions.length > 0 && (
          <RowMenu label={COPY.more(member.email)} actions={actions} button={menuButton} />
        )}
      </SettingRow>
    </li>
  )
}

type ResetLineProps = { text: string }

const ResetSentLine = ({ text }: ResetLineProps) => <output className={styles.said}>{text}</output>

const ResetFailedLine = ({ text }: ResetLineProps) => <RowProblem>{text}</RowProblem>

// What a password reset came to: word that it went, or an alert that it did not.
const RESET_LINES = {
  [RESET_NOTICES.sent]: ResetSentLine,
  [RESET_NOTICES.rateLimited]: ResetFailedLine,
  [RESET_NOTICES.unreachable]: ResetFailedLine,
} as const satisfies Record<ResetOutcome, ComponentType<ResetLineProps>>

type ResetLineOfProps = { email: string; outcome: ResetOutcome }

const ResetLine = ({ email, outcome }: ResetLineOfProps) => {
  const Line: ComponentType<ResetLineProps> = RESET_LINES[outcome]
  return <Line text={COPY.reset[outcome](email)} />
}

type ChangeProps = { member: Account; status: MemberStatusChange['status'] }

type MembersGroupsProps = { userId: string }

/**
 * Who may use this Raven, for its owner `userId`: the accounts waiting, the ones let in, and
 * the ones kept out. The server's say-so wins over the account's own flag: a refusal as not
 * the owner takes them away.
 */
export const MembersGroups = ({ userId }: MembersGroupsProps) => {
  const { members, setStatus, isRefused } = useServerMembers({
    api,
    queries: ravenQueries,
    userId,
  })
  const reset = usePasswordReset()
  const [asking, setAsking] = useState<string | null>(null)

  const groups = Object.values(memberGroupsOf(members.data ?? []))
  const askingAbout = members.data?.find((member) => member.id === asking) ?? null

  const change = ({ member, status }: ChangeProps) => {
    setAsking(null)
    setStatus.mutate({ id: member.id, change: { status } })
  }

  return (
    !isRefused && (
      <>
        {members.isError && <RowProblem>{members.error.message}</RowProblem>}
        {setStatus.failure && (
          <RowProblem>{COPY.changeFailed(setStatus.failure.message)}</RowProblem>
        )}
        {reset.last !== null && <ResetLine {...reset.last} />}
        {members.isPending && (
          <SettingGroup heading={ROWS.waiting} scope={SETTING_SCOPES.everyone}>
            <WaitingRows label={COPY.reading} />
          </SettingGroup>
        )}
        {members.data &&
          groups.map(({ heading, nobody, note, members: shown }) => (
            <SettingGroup
              key={heading}
              heading={heading}
              scope={SETTING_SCOPES.everyone}
              note={note}
            >
              {shown.length === 0 && <RowSaid>{nobody}</RowSaid>}
              {shown.length > 0 && (
                <RowList label={heading}>
                  {shown.map((member) => (
                    <MemberRow
                      key={member.id}
                      member={member}
                      isAsking={asking === member.id}
                      onLetIn={() => change({ member, status: MEMBER_STATUSES.approved })}
                      onAsk={() => setAsking(member.id)}
                      onReset={() => reset.send(member.email)}
                      isResetting={reset.isSending}
                    />
                  ))}
                </RowList>
              )}
            </SettingGroup>
          ))}
        {askingAbout !== null && (
          <RemoveAccessDialog
            member={askingAbout}
            onChoose={(status) => change({ member: askingAbout, status })}
            onClose={() => setAsking(null)}
          />
        )}
      </>
    )
  )
}
