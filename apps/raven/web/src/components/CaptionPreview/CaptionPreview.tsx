import { CAPTION_COLOUR_VALUES, CAPTION_SIZE_SCALES, type CaptionStyle } from '@raven/core'
import { classNames } from '@raven/ui'
import { useEffect, useRef } from 'react'
import styles from '@/components/CaptionPreview/CaptionPreview.module.scss'

type CaptionPreviewProps = {
  look: CaptionStyle
  // What the picture is called aloud, and the line of subtitle on it.
  label: string
  line: string
  // A class that sets `--caption-preview-height`, where the strip has more room.
  className?: string
}

// A strip of a little screen with one subtitle on it, drawn in the size and colour picked, as the player draws them.
export const CaptionPreview = ({ look, label, line, className }: CaptionPreviewProps) => {
  const screen = useRef<HTMLElement>(null)
  useEffect(() => {
    screen.current?.style.setProperty('--caption-scale', String(CAPTION_SIZE_SCALES[look.size]))
    screen.current?.style.setProperty('--caption-colour', CAPTION_COLOUR_VALUES[look.colour])
  }, [look])
  return (
    <figure ref={screen} className={classNames([styles.preview, className])} aria-label={label}>
      <p className={styles.cue}>{line}</p>
    </figure>
  )
}
