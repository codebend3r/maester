import { BUTTON_TONES, Button, useCanGoBack, useKeyShortcut } from '@raven/ui'
import { type ComponentType, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { RavenLoader } from '@/components/RavenLoader/RavenLoader'
import { handled } from '@/lib/handled'
import { PLAYER_MESSAGE_COPY } from '@/player/copy'
import styles from '@/pages/WatchPage/WatchPage.module.scss'
import { Alert } from '@/components/Alert/Alert'

// Whether the player waits for the video or says why it will not play.
const MESSAGE_KINDS = { waiting: 'waiting', refused: 'refused' } as const

type MessageKind = (typeof MESSAGE_KINDS)[keyof typeof MESSAGE_KINDS]

type MessageLineProps = { message: string | null }

const WaitingLine = () => <RavenLoader shouldShowLabel={false} />

type RefusedLineProps = MessageLineProps

const RefusedLine = ({ message }: RefusedLineProps) => <Alert>{message}</Alert>

const MESSAGE_LINES = {
  [MESSAGE_KINDS.waiting]: WaitingLine,
  [MESSAGE_KINDS.refused]: RefusedLine,
} as const satisfies Record<MessageKind, ComponentType<MessageLineProps>>

type PlayerMessageProps = {
  message: string | null
  fallback: string
}

/**
 * The player's place for a video that is not playing: waiting for it (a null message), or
 * saying why it will not. The player's routes sit outside the side menu and the window has no
 * Back of its own, so Back and Escape always lead out: to the page behind, or `fallback`.
 */
export const PlayerMessage = ({ message, fallback }: PlayerMessageProps) => {
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()
  const leave = useCallback(
    () =>
      handled(Promise.resolve(canGoBack ? navigate(-1) : navigate(fallback, { replace: true }))),
    [canGoBack, navigate, fallback],
  )
  useKeyShortcut({ key: 'escape', onPress: leave })
  const isWaiting = message === null
  const Line = MESSAGE_LINES[isWaiting ? MESSAGE_KINDS.waiting : MESSAGE_KINDS.refused]
  return (
    <main className={styles.page} aria-busy={isWaiting}>
      <Line message={message} />
      <Button tone={BUTTON_TONES.pill} icon="back" className={styles.back} onClick={leave}>
        {PLAYER_MESSAGE_COPY.back}
      </Button>
    </main>
  )
}
