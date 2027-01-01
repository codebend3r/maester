import { REQUEST_LIMIT_MOST, type Account, type RequestLimits } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useId, useState } from 'react'
import { api } from '@/lib/api'
import { useCanManage } from '@/lib/management'
import { requestLimitsQuery } from '@/lib/queries'
import styles from '@/pages/SettingsPage/MemberBudget.module.scss'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'

const COPY = SETTINGS_COPY.memberBudget

type OwnLimitOfProps = { limits: RequestLimits | undefined; member: Account }

const ownLimitOf = ({ limits, member }: OwnLimitOfProps): number | null =>
  limits?.limits.find(({ accountId }) => accountId === member.id)?.dailyLimit ?? null

type MemberBudgetProps = { member: Account }

/**
 * How many requests a day a member may make, in their row: the default
 * unless the owner gives them a number of their own, which Use default
 * takes back.
 */
export const MemberBudget = ({ member }: MemberBudgetProps) => {
  const fieldId = useId()
  const queryClient = useQueryClient()
  const limits = useQuery(requestLimitsQuery(useCanManage()))
  const own = ownLimitOf({ limits: limits.data, member })
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (own === null ? '' : `${own}`)
  const save = useMutation({
    mutationFn: (dailyLimit: number | null) =>
      api.setRequestLimit({ account: member.id, dailyLimit }),
    onSuccess: (next) => {
      queryClient.setQueryData(KEY_PREFIXES.requestLimits, next)
      setDraft(null)
    },
  })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number.parseInt(shown, 10)
    save.mutate(Number.isInteger(value) ? value : null)
  }
  return (
    <form className={styles.budget} onSubmit={submit}>
      <label htmlFor={fieldId} className="visually-hidden">
        {COPY.labelFor(member.email)}
      </label>
      <input
        id={fieldId}
        className={styles.field}
        type="number"
        inputMode="numeric"
        min={0}
        max={REQUEST_LIMIT_MOST}
        step={1}
        value={shown}
        placeholder={limits.data === undefined ? '' : COPY.byDefault(limits.data.defaultLimit)}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button type="submit" disabled={save.isPending || draft === null}>
        {COPY.save}
      </Button>
      {own !== null && (
        <Button
          tone={BUTTON_TONES.ghost}
          disabled={save.isPending}
          onClick={() => save.mutate(null)}
        >
          {COPY.reset}
        </Button>
      )}
    </form>
  )
}
