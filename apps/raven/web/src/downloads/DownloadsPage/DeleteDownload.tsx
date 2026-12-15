import { DESKTOP_REQUESTS, DOWNLOAD_STATUS_KINDS, type DownloadView, KEYS } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from 'react'
import { useChangeDownloads } from '@/downloads/downloadsApi'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import styles from '@/downloads/DownloadsPage/DeleteDownload.module.scss'
import { handled } from '@/lib/handled'
import { COMMON_COPY } from '@/lib/copy'

// What a download's row or tile shows: the download, or the question before it is deleted.
export const DELETE_MODES = { view: 'view', asking: 'asking' } as const

export type DeleteMode = (typeof DELETE_MODES)[keyof typeof DELETE_MODES]

// What deleting a download frees: the whole file once ready, else what its status says is on disk.
const bytesOnDisk = ({ status, size }: DownloadView): number => {
  switch (status.kind) {
    case DOWNLOAD_STATUS_KINDS.ready:
      return size
    case DOWNLOAD_STATUS_KINDS.queued:
      return 0
    case DOWNLOAD_STATUS_KINDS.downloading:
    case DOWNLOAD_STATUS_KINDS.paused:
    case DOWNLOAD_STATUS_KINDS.failed:
      return status.bytes
    default: {
      const unreachable: never = status
      return unreachable
    }
  }
}

type ButtonRef = RefObject<HTMLButtonElement | null>

// What focus moves between: the row's or tile's own item, its Delete and the question's Cancel.
type DeleteRefs = {
  holder: RefObject<HTMLLIElement | null>
  deleteButton: ButtonRef
  cancelButton: ButtonRef
}

type UseDeleteDownloadProps = {
  downloadId: string
  refs: DeleteRefs
  // The row or tile is gone with its buttons, so the page takes the focus.
  onDeleted: () => void
}

/**
 * Deleting one download, asked first: the mode to show and what each answer does. Focus follows
 * the swap: into the question, then back to Delete, unless the person moved on.
 */
export const useDeleteDownload = ({
  downloadId,
  refs: { holder, deleteButton, cancelButton },
  onDeleted,
}: UseDeleteDownloadProps) => {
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
  }, [mode, holder, deleteButton, cancelButton])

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
    mode,
    isDeleting,
    ask: () => setMode(DELETE_MODES.asking),
    back: () => setMode(DELETE_MODES.view),
    remove: () => handled(remove()),
  }
}

export type DeleteDownload = ReturnType<typeof useDeleteDownload>

type DeleteQuestionProps = {
  view: DownloadView
  deletion: Pick<DeleteDownload, 'isDeleting' | 'remove' | 'back'>
  cancelButton: ButtonRef
  // The container's class, which lays out the question and its answers.
  className: string
}

// The question before a download is deleted, with Delete and Cancel; Escape cancels.
export const DeleteQuestion = ({
  view,
  deletion: { isDeleting, remove, back },
  cancelButton,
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
