import type { DownloadView } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import type { ComponentType, ReactNode } from 'react'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import {
  type DeleteDownload,
  DELETE_MODES,
  type DeleteMode,
  DeleteQuestion,
  useDeleteDownload,
} from '@/downloads/DownloadsPage/DeleteDownload'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'

type ItemFaceProps = {
  view: DownloadView
  deletion: DeleteDownload
  // What the item shows, with its Delete to place among its buttons.
  children: (deleteButton: ReactNode) => ReactNode
}

const Shown = ({ view, deletion: { deleteButton, ask }, children }: ItemFaceProps) =>
  children(
    <Button
      ref={deleteButton}
      tone={BUTTON_TONES.ghost}
      icon="trash"
      aria-label={DOWNLOAD_ROW_COPY.deleteLabel(view.label)}
      onClick={ask}
    />,
  )

const Asking = ({ view, deletion }: ItemFaceProps) => (
  <DeleteQuestion view={view} deletion={deletion} className={styles.asking} />
)

const FACES = {
  [DELETE_MODES.view]: Shown,
  [DELETE_MODES.asking]: Asking,
} as const satisfies Record<DeleteMode, ComponentType<ItemFaceProps>>

type DeletableItemProps = Pick<ItemFaceProps, 'view' | 'children'> & {
  className: string | undefined
  // The heading that names the item, which the question takes the place of.
  labelledBy?: string
  // The item is gone with its buttons, so the section takes the focus.
  onDeleted: () => void
}

// One download in a library's list, with its Delete and the question that comes first in its place.
export const DeletableItem = ({
  view,
  className,
  labelledBy,
  onDeleted,
  children,
}: DeletableItemProps) => {
  const { holder, ...deletion } = useDeleteDownload({ downloadId: view.downloadId, onDeleted })
  const Face = FACES[deletion.mode]
  return (
    <li
      ref={holder}
      className={className}
      aria-labelledby={deletion.mode === DELETE_MODES.asking ? undefined : labelledBy}
    >
      <Face view={view} deletion={deletion}>
        {children}
      </Face>
    </li>
  )
}
