import { Icon, classNames } from '@raven/ui'
import { PICTURE_EDIT_COPY } from '@/components/PictureEditButton/copy'
import styles from '@/components/PictureEditButton/PictureEditButton.module.scss'

type PictureEditButtonProps = {
  // The title whose pictures it edits, for its label.
  title: string
  onEdit: () => void
  // Where the picture places it, and when it shows: a picture shows it on hover.
  className?: string
}

// A round edit mark on dark glass over a picture, opening Edit images for it.
export const PictureEditButton = ({ title, onEdit, className }: PictureEditButtonProps) => {
  const label = PICTURE_EDIT_COPY.editImagesOf(title)
  return (
    <button
      type="button"
      className={classNames([styles.button, className])}
      aria-label={label}
      aria-haspopup="dialog"
      title={label}
      onClick={onEdit}
    >
      <Icon name="edit" size={18} />
    </button>
  )
}
