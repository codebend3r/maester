import { DESKTOP_REQUESTS, type DownloadView, KEYS } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { bytesOnDisk } from '@/downloads/bytesOnDisk'
import { useChangeDownloads } from '@/downloads/downloadsApi'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import styles from '@/downloads/DownloadsPage/DeleteDownload.module.scss'
import { handled } from '@/lib/handled'
import { COMMON_COPY } from '@/lib/copy'

// What a download's row or tile shows: the download, or the question before it is deleted.
export const DELETE_MODES = { view: 'view', asking: 'asking' } as const

export type DeleteMode = (typeof DELETE_MODES)[keyof typeof DELETE_MODES]

type UseDeleteDownloadProps = {
  downloadId: string
  // The row or tile is gone with its buttons, so the page takes the focus.
  onDeleted: () => void
}

/**
 * Deleting one download, asked first: the mode to show, what each answer does, and the refs the
 * item, its Delete and the question's Cancel wear. Focus follows the swap: into the question,
 * then back to Delete, unless the person moved on.
 */
export const useDeleteDownload = ({ downloadId, onDeleted }: UseDeleteDownloadProps) => {
  const holder = useRef<HTMLLIElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const change = useChangeDownloads()
  const [mode, setMode] = useState<DeleteMode>(DELETE_MODES.view)
  const [isDeleting, setIsDeleting] = useState(false)
  const isDeletingNow = useRef(false)
  const previousMode = useRef<DeleteMode>(mode)

  useEffect(() => {
    const previous = previousMode.current
    previousMode.current = mode
    if (mode === DELETE_MODES.asking) return cancelButton.current?.focus()
    if (previous === DELETE_MODES.view) return
    const active = document.activeElement
    const isFocusLost = active === null || active === document.body
    if (!isFocusLost && !(holder.current?.contains(active) ?? false)) return
    deleteButton.current?.focus()
  }, [mode])

  const remove = async () => {
    if (isDeletingNow.current) return
    isDeletingNow.current = true
    setIsDeleting(true)
    const isDeleted = await change({ type: DESKTOP_REQUESTS.deleteDownload, downloadId })
    isDeletingNow.current = false
    setIsDeleting(false)
    setMode(DELETE_MODES.view)
    if (isDeleted) onDeleted()
  }

  return {
    holder,
    deleteButton,
    cancelButton,
    mode,
    isDeleting,
    ask: () => setMode(DELETE_MODES.asking),
    back: () => setMode(DELETE_MODES.view),
    remove: () => handled(remove()),
  }
}

// What the item's faces take: everything but the item's own ref, which the item keeps.
export type DeleteDownload = Omit<ReturnType<typeof useDeleteDownload>, 'holder'>

type DeleteQuestionProps = {
  view: DownloadView
  deletion: Pick<DeleteDownload, 'cancelButton' | 'isDeleting' | 'remove' | 'back'>
  // The container's class, which lays out the question and its answers.
  className: string
}

// The question before a download is deleted, with Delete and Cancel; Escape cancels.
export const DeleteQuestion = ({
  view,
  deletion: { cancelButton, isDeleting, remove, back },
  className,
}: DeleteQuestionProps) => {
  const questionId = useId()
  const backOnEscape = (event: KeyboardEvent) => {
    if (event.key !== KEYS.escape) return
    event.preventDefault()
    back()
  }
  return (
    <div className={className}>
      <p id={questionId} className={styles.question}>
        {DOWNLOAD_ROW_COPY.deleteQuestion({ label: view.label, bytes: bytesOnDisk(view) })}
      </p>
      <div className={styles.confirm}>
        {/* aria-disabled, not disabled: disabling the focused button would drop focus to the page. */}
        <Button
          tone={BUTTON_TONES.danger}
          aria-describedby={questionId}
          aria-disabled={isDeleting}
          onClick={remove}
          onKeyDown={backOnEscape}
        >
          {COMMON_COPY.delete}
        </Button>
        <Button ref={cancelButton} onClick={back} onKeyDown={backOnEscape}>
          {COMMON_COPY.cancel}
        </Button>
      </div>
    </div>
  )
}
