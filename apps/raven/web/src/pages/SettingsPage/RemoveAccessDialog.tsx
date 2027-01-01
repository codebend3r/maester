import { useEffect, useId, useRef } from 'react'
import { type Account, type MemberStatusChange, MEMBER_STATUSES } from '@raven/core'
import { BUTTON_TONES, Button, type ButtonTone } from '@raven/ui'
import { MODAL_WIDTHS, ModalFrame } from '@/components/Modal/Modal'
import { COMMON_COPY } from '@/lib/copy'
import { useModal } from '@/lib/useModal'
import { REMOVE_ACCESS_COPY } from '@/pages/SettingsPage/removeAccessCopy'
import styles from '@/pages/SettingsPage/RemoveAccessDialog.module.scss'

const CHOICE_KEYS = { suspend: 'suspend', remove: 'remove' } as const
type ChoiceKey = (typeof CHOICE_KEYS)[keyof typeof CHOICE_KEYS]

// What each choice says and how it looks, the status it leaves the account in, and its name for a screen reader.
const CHOICES = {
  [CHOICE_KEYS.suspend]: {
    label: REMOVE_ACCESS_COPY.suspend,
    tone: BUTTON_TONES.quiet,
    status: MEMBER_STATUSES.suspended,
    nameFor: REMOVE_ACCESS_COPY.suspendFor,
  },
  [CHOICE_KEYS.remove]: {
    label: REMOVE_ACCESS_COPY.remove,
    tone: BUTTON_TONES.danger,
    status: MEMBER_STATUSES.revoked,
    nameFor: REMOVE_ACCESS_COPY.removeFor,
  },
} as const satisfies Record<
  ChoiceKey,
  {
    label: string
    tone: ButtonTone
    status: MemberStatusChange['status']
    nameFor: (email: string) => string
  }
>

// The choices for each status: a suspended account can only be removed, and a removed one is never asked about.
const CHOICES_FOR = {
  [MEMBER_STATUSES.pending]: [CHOICE_KEYS.suspend, CHOICE_KEYS.remove],
  [MEMBER_STATUSES.approved]: [CHOICE_KEYS.suspend, CHOICE_KEYS.remove],
  [MEMBER_STATUSES.suspended]: [CHOICE_KEYS.remove],
  [MEMBER_STATUSES.revoked]: [],
} as const satisfies Record<Account['status'], readonly ChoiceKey[]>

type RemoveAccessDialogProps = {
  member: Account
  onChoose: (status: MemberStatusChange['status']) => void
  onClose: () => void
}

/**
 * What Remove access asks, in a modal dialog naming the account: remove its access, suspend it,
 * or cancel. Opened modal, it moves focus to Cancel and keeps it inside until it closes; Escape
 * cancels.
 */
export const RemoveAccessDialog = ({ member, onChoose, onClose }: RemoveAccessDialogProps) => {
  const modal = useModal()
  const hintId = useId()
  const choices: readonly ChoiceKey[] = CHOICES_FOR[member.status]
  const hint = choices.includes(CHOICE_KEYS.suspend)
    ? `${REMOVE_ACCESS_COPY.hint} ${REMOVE_ACCESS_COPY.suspendHint}`
    : REMOVE_ACCESS_COPY.hint
  const cancelButton = useRef<HTMLButtonElement>(null)
  // After `useModal` opens it, so the safe choice holds focus whichever button the browser picks.
  useEffect(() => cancelButton.current?.focus(), [])

  return (
    <ModalFrame
      modal={modal}
      width={MODAL_WIDTHS.compact}
      title={REMOVE_ACCESS_COPY.title(member.email)}
      describedBy={hintId}
      onClose={onClose}
    >
      <div className={styles.body}>
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
        <div className={styles.actions}>
          <Button
            ref={cancelButton}
            aria-label={REMOVE_ACCESS_COPY.cancelFor(member.email)}
            onClick={onClose}
          >
            {COMMON_COPY.cancel}
          </Button>
          {choices.map((key) => (
            <Button
              key={key}
              tone={CHOICES[key].tone}
              aria-label={CHOICES[key].nameFor(member.email)}
              onClick={() => onChoose(CHOICES[key].status)}
            >
              {CHOICES[key].label}
            </Button>
          ))}
        </div>
      </div>
    </ModalFrame>
  )
}
