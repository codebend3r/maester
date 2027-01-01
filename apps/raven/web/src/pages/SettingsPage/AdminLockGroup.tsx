import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ADMIN_LOCK_STATES, type AdminLock, plural } from '@raven/core'
import { type ComponentType, type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { BUTTON_TONES, Button } from '@raven/ui'
import { KeyedView, SETTING_SCOPES, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { FieldRow } from '@/components/SettingRows/FieldRow'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { api } from '@/lib/api'
import { adminLockQuery } from '@/lib/queries'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import { COMMON_COPY } from '@/lib/copy'

const COPY = SETTINGS_COPY.adminLock

type CountdownProps = { deadline: number }

// Whole seconds until `deadline`, counted down as they pass.
const Countdown = ({ deadline }: CountdownProps) => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1_000))
  return plural({
    n: seconds,
    one: COPY.second,
    many: COPY.seconds,
  })
}

const LOCKED_HINT_KEYS = { available: 'available', unavailable: 'unavailable' } as const
type LockedHintKey = (typeof LOCKED_HINT_KEYS)[keyof typeof LOCKED_HINT_KEYS]

const AvailableHint = () => COPY.onHint

const UnavailableHint = () => (
  <>
    {COPY.unavailableSet} <code>{COPY.unavailableEnvVar}</code> {COPY.unavailableIn}{' '}
    <code>{COMMON_COPY.envFile}</code> {COPY.unavailableTurnOff}
  </>
)

const LOCKED_HINTS = {
  [LOCKED_HINT_KEYS.available]: AvailableHint,
  [LOCKED_HINT_KEYS.unavailable]: UnavailableHint,
} as const satisfies Record<LockedHintKey, ComponentType>

type LockedHintProps = { isAvailable: boolean }

// The lock is on: turning it off asks for the password, or needs one set first.
const LockedHint = ({ isAvailable }: LockedHintProps) => {
  const Hint = LOCKED_HINTS[isAvailable ? LOCKED_HINT_KEYS.available : LOCKED_HINT_KEYS.unavailable]
  return <Hint />
}

type TurningOnHintProps = { deadline: number }

const TurningOnHint = ({ deadline }: TurningOnHintProps) => (
  <>
    {COPY.turnsOnIn} <Countdown deadline={deadline} />
    {COPY.turnsOnUntil}
  </>
)

const OffHint = () => COPY.offHint

type LockHintViewProps = {
  [ADMIN_LOCK_STATES.on]: LockedHintProps
  [ADMIN_LOCK_STATES.turningOn]: TurningOnHintProps
  [ADMIN_LOCK_STATES.off]: Record<never, never>
}

const LOCK_HINTS = {
  [ADMIN_LOCK_STATES.on]: LockedHint,
  [ADMIN_LOCK_STATES.turningOn]: TurningOnHint,
  [ADMIN_LOCK_STATES.off]: OffHint,
} as const satisfies ViewsOf<LockHintViewProps>

type AdminLockHintProps = { lock: AdminLock; readAt: number }

// Which hint the lock's state takes, with what it needs; `readAt` is when the lock was read, its countdown's start.
type LockHintViewOfProps = AdminLockHintProps

const lockHintViewOf = ({ lock, readAt }: LockHintViewOfProps): ViewOf<LockHintViewProps> => {
  switch (lock.state) {
    case ADMIN_LOCK_STATES.on:
      return { key: lock.state, props: { isAvailable: lock.available } }
    case ADMIN_LOCK_STATES.turningOn:
      return { key: lock.state, props: { deadline: readAt + lock.remainingMs } }
    case ADMIN_LOCK_STATES.off:
      return { key: lock.state, props: {} }
    default: {
      const unknown: never = lock
      return unknown
    }
  }
}

type ToggleProps = { from: AdminLock; isOn: boolean }

/**
 * The admin lock, which guards managing while accounts are off. It holds in every browser until
 * the admin password is entered there. Turned back on, it waits a moment before it holds, and
 * turned off again in that moment it needs no password, so a slip of the finger costs nothing.
 */
export const AdminLockGroup = () => {
  const passwordProblemId = useId()
  const queryClient = useQueryClient()
  const lock = useQuery(adminLockQuery)
  const current = lock.data
  const [isAsking, setAsking] = useState(false)
  const [password, setPassword] = useState('')
  const passwordInput = useRef<HTMLInputElement>(null)
  const settle = (next: AdminLock) => queryClient.setQueryData(adminLockQuery.queryKey, next)
  const unlock = useMutation({
    mutationFn: (entered: string) => api.unlockAdmin(entered),
    onSuccess: (next) => {
      settle(next)
      setAsking(false)
    },
    onSettled: () => setPassword(''),
  })
  const turnOn = useMutation({ mutationFn: () => api.lockAdmin(), onSuccess: settle })
  const keepOff = useMutation({
    mutationFn: () => api.keepAdminUnlocked(),
    onSuccess: settle,
    // Too late, it holds already: read again, it asks for the password.
    onError: () => queryClient.invalidateQueries({ queryKey: adminLockQuery.queryKey }),
  })
  const isBusy = unlock.isPending || turnOn.isPending || keepOff.isPending
  const failure = turnOn.error ?? keepOff.error
  const isAskingNow = isAsking && (current?.state ?? null) === ADMIN_LOCK_STATES.on

  useEffect(() => {
    if (isAskingNow) passwordInput.current?.focus()
  }, [isAskingNow])

  const toggle = ({ from, isOn }: ToggleProps): void => {
    switch (from.state) {
      case ADMIN_LOCK_STATES.on:
        unlock.reset()
        setAsking(!isOn)
        return
      case ADMIN_LOCK_STATES.turningOn:
        if (!isOn) keepOff.mutate()
        return
      case ADMIN_LOCK_STATES.off:
        if (isOn) turnOn.mutate()
        return
      default: {
        const unknown: never = from
        return unknown
      }
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    unlock.mutate(password)
  }

  return (
    <SettingGroup heading={COPY.heading} scope={SETTING_SCOPES.everyone} note={COPY.note}>
      <QueryRows query={lock} label={COPY.reading} count={1}>
        {(read) => (
          <SwitchRow
            label={COPY.label}
            hint={
              <KeyedView<LockHintViewProps>
                views={LOCK_HINTS}
                view={lockHintViewOf({ lock: read, readAt: lock.dataUpdatedAt })}
              />
            }
            isOn={read.state !== ADMIN_LOCK_STATES.off && !isAskingNow}
            isDisabled={isBusy || (read.state === ADMIN_LOCK_STATES.on && !read.available)}
            onChange={(isOn) => toggle({ from: read, isOn })}
          />
        )}
      </QueryRows>
      {failure && <RowProblem>{failure.message}</RowProblem>}
      {isAskingNow && (
        <form onSubmit={submit}>
          <FieldRow
            ref={passwordInput}
            label={COPY.password}
            problemId={unlock.isError ? passwordProblemId : undefined}
            type="password"
            autoComplete="current-password"
            value={password}
            onType={setPassword}
          >
            <Button
              type="submit"
              tone={BUTTON_TONES.primary}
              disabled={password === '' || unlock.isPending}
            >
              {COPY.turnOff}
            </Button>
            <Button onClick={() => setAsking(false)}>{COMMON_COPY.cancel}</Button>
          </FieldRow>
          {unlock.isError && <RowProblem id={passwordProblemId}>{unlock.error.message}</RowProblem>}
        </form>
      )}
    </SettingGroup>
  )
}
