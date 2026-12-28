import { BUTTON_TONES, Button, useToasts } from '@raven/ui'
import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { areRavensPicks, choicesNow, keepChoices } from '@/components/WelcomeDialog/choices'
import { WELCOME_COPY } from '@/components/WelcomeDialog/copy'
import styles from '@/components/WelcomeDialog/WelcomeDialog.module.scss'
import { WelcomeRows } from '@/components/WelcomeDialog/WelcomeRows'
import { COMMON_COPY } from '@/lib/copy'
import { useModal } from '@/lib/useModal'
import { isWelcomeOwed, useWelcome } from '@/stores/welcome'

type WelcomeDialogProps = { onClose: () => void }

/**
 * What a device asks its viewer once: the language to listen in, the most picture a video plays
 * at, whether subtitles show, and how they look, each a row that says what is set now. Save keeps
 * the choices; Not now, the X and Escape keep what was there; a toast then says where to change
 * them. A dialog in the middle of a wide window, a sheet from the foot of a phone's, so it draws
 * its own frame instead of `ModalFrame`'s.
 */
const WelcomeDialog = ({ onClose }: WelcomeDialogProps) => {
  const headingId = useId()
  const introId = useId()
  const { dialog, close, keepKeys } = useModal()
  const showToast = useToasts((state) => state.show)
  // Read once as the dialog opens: it edits a copy, and writes it back only on Save.
  const [choices, setChoices] = useState(choicesNow)
  const [intro] = useState(() =>
    areRavensPicks(choices) ? WELCOME_COPY.picked : WELCOME_COPY.chosen,
  )
  // Read by the dialog's close event, which hears every way out alike.
  const isSaved = useRef(false)

  const save = (event: FormEvent) => {
    event.preventDefault()
    keepChoices(choices)
    isSaved.current = true
    close()
  }
  const leave = () => {
    showToast(isSaved.current ? WELCOME_COPY.saved : WELCOME_COPY.kept)
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={headingId}
      aria-describedby={introId}
      onClose={leave}
      onKeyDown={keepKeys}
    >
      <form className={styles.form} onSubmit={save}>
        <header className={styles.header}>
          <h2 id={headingId} className={styles.title}>
            {WELCOME_COPY.title}
          </h2>
          <Button
            tone={BUTTON_TONES.ghost}
            icon="close"
            className={styles.close}
            aria-label={COMMON_COPY.close}
            onClick={close}
          />
          <p id={introId} className={styles.intro}>
            {intro}
          </p>
        </header>
        <div className={styles.body}>
          <WelcomeRows
            choices={choices}
            onChange={(changed) => setChoices((kept) => ({ ...kept, ...changed }))}
          />
        </div>
        <footer className={styles.footer}>
          <Button tone={BUTTON_TONES.ghost} className={styles.later} onClick={close}>
            {WELCOME_COPY.later}
          </Button>
          <Button type="submit" tone={BUTTON_TONES.primary} className={styles.save}>
            {WELCOME_COPY.save}
          </Button>
        </footer>
      </form>
    </dialog>
  )
}

/**
 * The welcome, shown once per edition on a device: to a signed-in viewer who has not been shown
 * the one this build asks, so raising the edition asks everyone once more. It counts as seen the
 * moment it opens, not as it closes, so a reload, a closed tab or a page left with the dialog
 * still up never shows it again. Only a new edition or clearing the site's storage does. A browser
 * a script drives has no viewer to ask.
 */
export const Welcome = () => {
  const [isOpen, setIsOpen] = useState(() => isWelcomeOwed() && !navigator.webdriver)
  useEffect(() => {
    if (isOpen) useWelcome.getState().markSeen()
  }, [isOpen])
  return isOpen && <WelcomeDialog onClose={() => setIsOpen(false)} />
}
