import { type KeyboardEvent, type ReactNode, useId, useState } from 'react'
import { BUTTON_TONES, Button, type IconName } from '@raven/ui'
import { MODAL_COPY } from '@/components/Modal/copy'
import styles from '@/components/Modal/Modal.module.scss'
import { classNames } from '@raven/ui'
import { COMMON_COPY } from '@/lib/copy'
import { useModal } from '@/lib/useModal'

// The two sizes a modal has: its own, framed over the page, or the whole window.
const MODAL_SIZES = { framed: 'framed', full: 'full' } as const

type ModalSize = (typeof MODAL_SIZES)[keyof typeof MODAL_SIZES]

/**
 * How wide a framed modal is, each a share of the window so none stands narrow on a wide screen:
 * compact for a question or a pad of keys, regular for a form, wide for an editor of pictures.
 */
export const MODAL_WIDTHS = { compact: 'compact', regular: 'regular', wide: 'wide' } as const

type ModalWidth = (typeof MODAL_WIDTHS)[keyof typeof MODAL_WIDTHS]

const WIDTH_CLASSES = {
  [MODAL_WIDTHS.compact]: styles.compact,
  [MODAL_WIDTHS.regular]: '',
  [MODAL_WIDTHS.wide]: styles.wide,
} as const satisfies Record<ModalWidth, string>

type SizeLook = {
  className: string
  // The size button's drawing, its name, and whether it reads as pressed.
  icon: IconName
  label: string
  isPressed: boolean
  // The size the button switches to.
  next: ModalSize
}

const SIZE_LOOKS = {
  [MODAL_SIZES.framed]: {
    className: styles.modal,
    icon: 'fullscreen',
    label: MODAL_COPY.fullScreen,
    isPressed: false,
    next: MODAL_SIZES.full,
  },
  [MODAL_SIZES.full]: {
    className: `${styles.modal} ${styles.full}`,
    icon: 'fullscreenExit',
    label: MODAL_COPY.leaveFullScreen,
    isPressed: true,
    next: MODAL_SIZES.framed,
  },
} as const satisfies Record<ModalSize, SizeLook>

type ModalProps = {
  // The heading over the body, which also names the dialog.
  title: string
  // Heard on every way out: the X, Escape, or the dialog closing itself.
  onClose: () => void
  children: ReactNode
  // Its framed width; full screen fills the window whatever it is.
  width?: ModalWidth
}

type ModalFrameProps = ModalProps & {
  // The dialog `useModal` opens as it mounts, held by the caller so its own buttons can close it.
  modal: ReturnType<typeof useModal>
  describedBy?: string
  // What a key pressed inside does: `useModal`'s `keepKeys`, unless the dialog answers keys itself.
  onKeyDown?: (event: KeyboardEvent) => void
  // What the dialog adds to the frame's look, as a menu docked at the foot does.
  className?: string
}

/**
 * Every modal dialog's frame: the native `<dialog>` at a width that follows the window's, with
 * the X on the left of its header and Full screen on the right, which fills the window and back,
 * over a body that scrolls on its own. A dialog whose own buttons close it calls `useModal` and
 * hands it over as `modal`; one that only hears `onClose` renders `Modal`.
 */
export const ModalFrame = ({
  modal: { dialog, close, keepKeys },
  title,
  onClose,
  children,
  width = MODAL_WIDTHS.regular,
  describedBy,
  onKeyDown = keepKeys,
  className,
}: ModalFrameProps) => {
  const headingId = useId()
  const [size, setSize] = useState<ModalSize>(MODAL_SIZES.framed)
  const look = SIZE_LOOKS[size]

  return (
    <dialog
      ref={dialog}
      className={classNames([look.className, WIDTH_CLASSES[width], className])}
      aria-labelledby={headingId}
      aria-describedby={describedBy}
      onClose={onClose}
      onKeyDown={onKeyDown}
    >
      <header className={styles.header}>
        <Button
          tone={BUTTON_TONES.ghost}
          icon="close"
          className={styles.close}
          aria-label={COMMON_COPY.close}
          onClick={close}
        />
        <h2 id={headingId} className={styles.title}>
          {title}
        </h2>
        <Button
          tone={BUTTON_TONES.ghost}
          icon={look.icon}
          className={styles.size}
          aria-label={look.label}
          aria-pressed={look.isPressed}
          onClick={() => setSize(look.next)}
        />
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  )
}

/**
 * A modal dialog that opens as it mounts and makes the page behind it inert, so only one is
 * ever open: the page's other buttons cannot be pressed until it closes.
 */
export const Modal = (props: ModalProps) => {
  const modal = useModal()
  return <ModalFrame {...props} modal={modal} />
}
