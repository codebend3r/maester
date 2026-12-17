import { useQuery } from '@tanstack/react-query'
import type { MediaItem, PictureItemType } from '@raven/core'
import { ImageEditor } from '@/components/ImageEditor/ImageEditor'
import { RavenLoader } from '@/components/RavenLoader/RavenLoader'
import { MODAL_WIDTHS, Modal } from '@/components/Modal/Modal'
import { itemQuery, librariesQuery } from '@/lib/queries'
import { IMAGE_EDITOR_COPY } from '@/components/ImageEditor/copy'
import styles from '@/components/ImageEditor/ImageEditor.module.scss'
import { COMMON_COPY } from '@/lib/copy'

type ImageEditorDialogProps = {
  itemId: number
  itemKind: PictureItemType
  // The library of the card or page that opened it, whose pictures it starts on; null for none.
  libraryId: number | null
  // The file that opened it; on a split card, it edits that card's cover.
  card?: MediaItem
  onClose: () => void
}

/**
 * Edit images away from the item's page, from a card's menu or a season's
 * poster: the same editor in the same modal, for a movie, a season, or an
 * episode's show, with the raven drawn while the item loads.
 */
export const ImageEditorDialog = ({
  itemId,
  itemKind,
  libraryId,
  card,
  onClose,
}: ImageEditorDialogProps) => {
  const details = useQuery(itemQuery(itemId))
  const libraries = useQuery(librariesQuery)

  return (
    <Modal title={COMMON_COPY.editImages} onClose={onClose} width={MODAL_WIDTHS.wide}>
      {details.data && (
        <ImageEditor
          details={details.data}
          libraries={libraries.data ?? []}
          libraryId={libraryId}
          itemKind={itemKind}
          card={card}
        />
      )}
      {details.isError && (
        <p className={styles.hint} role="alert">
          {details.error.message}
        </p>
      )}
      {details.isPending && (
        <div className={styles.loading}>
          <RavenLoader label={IMAGE_EDITOR_COPY.gathering} />
        </div>
      )}
    </Modal>
  )
}
