import type { PlaylistSummary } from '@raven/core'
import { BUTTON_TONES, Button, useToasts } from '@raven/ui'
import { useModal } from '@/lib/useModal'
import { usePlaylistMutations } from '@/lib/usePlaylistMutations'
import { DELETE_PLAYLIST_COPY } from '@/pages/PlaylistPage/copy'
import styles from '@/pages/PlaylistPage/DeletePlaylistDialog.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { MODAL_WIDTHS, ModalFrame } from '@/components/Modal/Modal'

type DeletePlaylistDialogProps = {
  playlist: PlaylistSummary
  onClose: () => void
  onDeleted: () => void
}

/**
 * Asks before a playlist goes: it cannot be had back, though its tracks stay
 * in their libraries. Confirmed, it leaves the list and the page at once; a
 * refusal puts it back in the list and says so in a toast.
 */
export const DeletePlaylistDialog = ({
  playlist,
  onClose,
  onDeleted,
}: DeletePlaylistDialogProps) => {
  const modal = useModal()
  const { remove } = usePlaylistMutations()
  const show = useToasts((state) => state.show)
  return (
    <ModalFrame
      modal={modal}
      width={MODAL_WIDTHS.compact}
      title={DELETE_PLAYLIST_COPY.title(playlist.name)}
      onClose={onClose}
    >
      <div className={styles.body}>
        <p className={styles.hint}>{DELETE_PLAYLIST_COPY.hint}</p>
        <div className={styles.actions}>
          <Button onClick={modal.close}>{COMMON_COPY.cancel}</Button>
          <Button
            tone={BUTTON_TONES.danger}
            icon="trash"
            onClick={() => {
              remove.attempt({
                variables: playlist.id,
                onRefused: (error) =>
                  show(
                    DELETE_PLAYLIST_COPY.notDeleted({ name: playlist.name, why: error.message }),
                  ),
              })
              onDeleted()
            }}
          >
            {DELETE_PLAYLIST_COPY.confirm}
          </Button>
        </div>
      </div>
    </ModalFrame>
  )
}
