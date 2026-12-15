import { type MediaItem, mediaLabel } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { CONFIRM_DELETE_COPY } from '@/components/ConfirmDelete/copy'
import { useMediaMutations } from '@/lib/useMediaMutations'
import { useModal } from '@/lib/useModal'
import styles from '@/components/ConfirmDelete/ConfirmDelete.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { MODAL_WIDTHS, ModalFrame } from '@/components/Modal/Modal'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

type ConfirmDeleteProps = {
  media: MediaItem
  onClose: () => void
  onDeleted?: () => void
}

/**
 * Deleting is the one action here that cannot be undone, so it asks first,
 * naming the file since a movie's copies share a title. The delete is
 * held here, so a list of files holds one only while its dialog is open.
 */
export const ConfirmDelete = ({ media, onClose, onDeleted }: ConfirmDeleteProps) => {
  const modal = useModal()
  const { remove } = useMediaMutations({ media })

  return (
    <ModalFrame
      modal={modal}
      width={MODAL_WIDTHS.compact}
      title={CONFIRM_DELETE_COPY.title(mediaLabel(media))}
      onClose={onClose}
    >
      <div className={styles.body}>
        <p className={styles.fileName}>{media.fileName}</p>
        <p className={styles.hint}>{CONFIRM_DELETE_COPY.hint}</p>
        {remove.isError && <Alert tone={ALERT_TONES.callout}>{remove.error.message}</Alert>}
        <div className={styles.actions}>
          <Button onClick={onClose}>{COMMON_COPY.cancel}</Button>
          <Button
            tone={BUTTON_TONES.danger}
            icon="trash"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => {
                  onClose()
                  onDeleted?.()
                },
              })
            }
          >
            {COMMON_COPY.deleteForGood}
          </Button>
        </div>
      </div>
    </ModalFrame>
  )
}
