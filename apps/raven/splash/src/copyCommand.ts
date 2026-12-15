import { SPLASH_COPY } from '@/copy'

const COPY_ATTRIBUTE = 'data-copy'
const CLICK = 'click'
// How long the button says it copied before it offers to again.
const COPIED_MS = 2000

type CopyProps = { button: HTMLButtonElement }

// Puts the text of the element the button names on the clipboard, and says so on the button.
const copyCommand = async ({ button }: CopyProps): Promise<void> => {
  const source = document.getElementById(button.getAttribute(COPY_ATTRIBUTE) ?? '')
  if (source === null) return
  await navigator.clipboard.writeText(source.textContent.trim())
  button.textContent = SPLASH_COPY.copied
  setTimeout(() => {
    button.textContent = SPLASH_COPY.copy
  }, COPIED_MS)
}

/**
 * Every button that names a command by `data-copy` copies it on a click. A browser that
 * refuses the clipboard, as one does off HTTPS, leaves the command to be selected by hand.
 */
export const wireCopyButtons = (): void => {
  document.querySelectorAll<HTMLButtonElement>(`button[${COPY_ATTRIBUTE}]`).forEach((button) => {
    button.addEventListener(CLICK, () => {
      copyCommand({ button }).catch(() => {
        button.textContent = SPLASH_COPY.copyFailed
      })
    })
  })
}
