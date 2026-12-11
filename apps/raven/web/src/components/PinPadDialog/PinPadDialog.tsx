import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KEYS, type LockState } from '@raven/core'
import { type ComponentType, type KeyboardEvent, useId, useState } from 'react'
import { Button, Icon, classNames } from '@raven/ui'
import { queryKeys } from '@raven/ui/headless'
import { PIN_PAD_COPY } from '@/components/PinPadDialog/copy'
import styles from '@/components/PinPadDialog/PinPadDialog.module.scss'
import { api } from '@/lib/api'
import { COMMON_COPY } from '@/lib/copy'
import { lockQuery } from '@/lib/queries'
import { useModal } from '@/lib/useModal'
import { DialogFrame, DIALOG_WIDTHS } from '@/components/DialogFrame/DialogFrame'

// The pad's three rows of digits; zero sits under them, between Backspace and Unlock.
const PAD_ROW_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const PAD_ZERO = '0'

type PadDigit = (typeof PAD_ROW_DIGITS)[number] | typeof PAD_ZERO

const isPadDigit = (key: string): key is PadDigit =>
  key === PAD_ZERO || PAD_ROW_DIGITS.some((digit) => digit === key)

// Longer than any PIN worth typing on a pad, so a held key cannot run on.
const PIN_MAX_DIGITS = 12

const HOUR_MS = 60 * 60_000

type DigitKeyProps = { digit: PadDigit; onPress: (digit: PadDigit) => void }

const DigitKey = ({ digit, onPress }: DigitKeyProps) => (
  <button type="button" className={styles.key} onClick={() => onPress(digit)}>
    {digit}
  </button>
)

type TriesProps = { allowed: number; used: number }

// One mark a try, the used ones filled; read out as words, since the marks are only drawn.
const Tries = ({ allowed, used }: TriesProps) => (
  <span className={styles.tries}>
    <span className="visually-hidden">{PIN_PAD_COPY.triesUsed({ used, allowed })}</span>
    {Array.from({ length: allowed }, (_, index) => (
      <span
        key={`try-${index}`}
        aria-hidden="true"
        className={classNames([styles.try, index < used && styles.tryUsed])}
      />
    ))}
  </span>
)

const PAD_VIEW_KEYS = { pad: 'pad', paused: 'paused' } as const

type PadViewKey = (typeof PAD_VIEW_KEYS)[keyof typeof PAD_VIEW_KEYS]

type PadViewProps = {
  titleId: string
  describedId: string
  pin: string
  lock: LockState | undefined
  error: Error | null
  isPending: boolean
  onPress: (digit: PadDigit) => void
  onTakeBack: () => void
  onSubmit: () => void
  onClose: () => void
  // When the dialog opened, which a pause is reckoned from.
  now: number
}

// The pad: the PIN as dots, the digits, and how many wrong tries are left once one is used.
const PadView = ({
  titleId,
  pin,
  lock,
  error,
  isPending,
  onPress,
  onTakeBack,
  onSubmit,
  onClose,
}: PadViewProps) => {
  const isEmpty = pin === ''
  const allowed = lock?.triesAllowed ?? null
  const left = lock?.triesLeft ?? null
  const isWrong = error !== null
  const wrongText = left !== null && left > 0 ? PIN_PAD_COPY.wrong(left) : (error?.message ?? '')
  return (
    <div className={styles.body}>
      <h2 id={titleId} className={styles.title}>
        {PIN_PAD_COPY.title}
      </h2>
      <p className={styles.hint}>{PIN_PAD_COPY.hint}</p>
      <p className={classNames([styles.entered, isWrong && styles.wrong])} aria-live="polite">
        <span aria-hidden="true" className={isEmpty ? styles.empty : styles.dots}>
          {isEmpty ? PIN_PAD_COPY.empty : PIN_PAD_COPY.dot.repeat(pin.length)}
        </span>
        <span className="visually-hidden">{PIN_PAD_COPY.entered(pin.length)}</span>
      </p>
      {isWrong && (
        <p role="alert" className={styles.error}>
          {wrongText}
          {allowed !== null && left !== null && <Tries allowed={allowed} used={allowed - left} />}
        </p>
      )}
      <fieldset className={styles.pad} aria-label={PIN_PAD_COPY.pad}>
        {PAD_ROW_DIGITS.map((digit) => (
          <DigitKey key={digit} digit={digit} onPress={onPress} />
        ))}
        <button
          type="button"
          className={styles.key}
          aria-label={PIN_PAD_COPY.backspace}
          disabled={isEmpty}
          onClick={onTakeBack}
        >
          <Icon name="backspace" size={24} />
        </button>
        <DigitKey digit={PAD_ZERO} onPress={onPress} />
        <button
          type="button"
          className={styles.enter}
          aria-label={PIN_PAD_COPY.unlock}
          disabled={isEmpty || isPending}
          onClick={onSubmit}
        >
          <Icon name="unlock" size={24} />
        </button>
      </fieldset>
      <div className={styles.actions}>
        <Button onClick={onClose}>{COMMON_COPY.cancel}</Button>
      </div>
    </div>
  )
}

// Every wrong try used: the pad gives way to when unlocking may be tried again.
const PausedView = ({ titleId, describedId, lock, onClose, now }: PadViewProps) => {
  const until = lock?.pausedUntil ?? now
  const allowed = lock?.triesAllowed ?? null
  const hours = Math.max(1, Math.ceil((until - now) / HOUR_MS))
  return (
    <div className={styles.body}>
      <span className={styles.pausedIcon} aria-hidden="true">
        <Icon name="lock" size={36} />
      </span>
      <h2 id={titleId} className={styles.title}>
        {PIN_PAD_COPY.pausedTitle}
      </h2>
      <p id={describedId} className={styles.hint}>
        {PIN_PAD_COPY.pausedFor({ hours, until })}
      </p>
      {allowed !== null && <Tries allowed={allowed} used={allowed} />}
      <p className={styles.note}>{PIN_PAD_COPY.pausedEverywhere}</p>
      <Button className={styles.close} onClick={onClose}>
        {PIN_PAD_COPY.close}
      </Button>
    </div>
  )
}

const PAD_VIEWS = {
  [PAD_VIEW_KEYS.pad]: PadView,
  [PAD_VIEW_KEYS.paused]: PausedView,
} as const satisfies Record<PadViewKey, ComponentType<PadViewProps>>

type PadViewOfProps = { lock: LockState | undefined; now: number }

// Paused while the server says unlocking waits until later than now.
const padViewOf = ({ lock, now }: PadViewOfProps): PadViewKey => {
  const pausedUntil = lock?.pausedUntil ?? null
  return pausedUntil !== null && pausedUntil > now ? PAD_VIEW_KEYS.paused : PAD_VIEW_KEYS.pad
}

type PinPadDialogProps = { onClose: () => void }

/**
 * Asks the owner for the PIN on a pad of digits, which the keyboard's digits, Backspace and
 * Enter work too. Only an Unlock press opens it; once the PIN opens, it closes and every page
 * reads again with the unlock. A wrong PIN says how many tries are left, as the server counts
 * them, and once they are used up the pad gives way to when it can be tried again.
 */
export const PinPadDialog = ({ onClose }: PinPadDialogProps) => {
  const { dialog, keepKeys, close } = useModal()
  const titleId = useId()
  const describedId = useId()
  const queryClient = useQueryClient()
  const lock = useQuery(lockQuery).data
  const [pin, setPin] = useState('')
  const [now] = useState(() => Date.now())
  const unlock = useMutation({
    mutationFn: (entered: string) => api.unlock(entered),
    onSuccess: (opened) => {
      close()
      queryClient.setQueryData(queryKeys.lock, opened)
      return queryClient.invalidateQueries()
    },
    onError: () => {
      setPin('')
      return queryClient.invalidateQueries({ queryKey: queryKeys.lock })
    },
  })
  const viewKey = padViewOf({ lock, now })
  const isPaused = viewKey === PAD_VIEW_KEYS.paused
  const canUnlock = pin !== '' && !unlock.isPending && !isPaused

  const press = (digit: PadDigit) => {
    unlock.reset()
    setPin((current) => (current.length < PIN_MAX_DIGITS ? `${current}${digit}` : current))
  }
  const takeBack = () => setPin((current) => current.slice(0, -1))
  const submit = () => {
    if (canUnlock) unlock.mutate(pin)
  }

  // Enter always unlocks rather than pressing the focused key, so typed digits never repeat one.
  const keyActions: Record<string, () => void> = {
    [KEYS.backspace]: takeBack,
    [KEYS.enter]: submit,
  }

  const pressKey = (event: KeyboardEvent) => {
    keepKeys(event)
    if (isPaused || event.metaKey || event.ctrlKey || event.altKey) return
    const { key } = event
    const action = isPadDigit(key) ? () => press(key) : keyActions[key]
    if (!action) return
    event.preventDefault()
    action()
  }

  const View = PAD_VIEWS[viewKey]
  return (
    <DialogFrame
      dialog={dialog}
      width={DIALOG_WIDTHS.narrow}
      labelledBy={titleId}
      describedBy={isPaused ? describedId : undefined}
      onClose={onClose}
      onKeyDown={pressKey}
    >
      <View
        titleId={titleId}
        describedId={describedId}
        pin={pin}
        lock={lock}
        error={unlock.error}
        isPending={unlock.isPending}
        onPress={press}
        onTakeBack={takeBack}
        onSubmit={submit}
        onClose={close}
        now={now}
      />
    </DialogFrame>
  )
}
