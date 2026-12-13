import { classNames } from '@raven/ui/headless'
import { KIT_COPY, WREN_ICONS } from '@raven/wren'
import { type ReactNode, useId, useState } from 'react'
import type { Cover } from '@/music/useCovers'
import { COLORS, RADII, SIZES } from '@/theme/tokens'
import { AlbumArt } from '@/ui/AlbumArt/AlbumArt'
import { ICON_BUTTON_VARIANTS, IconButton } from '@/ui/IconButton/IconButton'
import { useModalDialog } from '@/ui/useModalDialog'
import styles from '@/ui/BottomSheet/BottomSheet.module.scss'

// What a sheet is about, at its top: a track's cover, its title and its line.
type SheetHead = { title: string; subtitle?: string; cover?: Cover | null }

type BottomSheetProps = {
  // Whether the sheet is up.
  isOpen: boolean
  // Asked by a press on the scrim, Escape, or Close.
  onClose: () => void
  head: SheetHead
  // Whether the centred dialog takes the wide measure, for a grid of pictures; the narrow sheet is the same either way.
  isWide?: boolean
  children: ReactNode
}

type SheetBodyProps = Omit<BottomSheetProps, 'isOpen'> & { titleId: string }

// The size button at each of the centred dialog's two sizes: its own, or the whole window.
const SIZE_LOOKS = {
  framed: { icon: WREN_ICONS.expand, label: KIT_COPY.fullScreen },
  full: { icon: WREN_ICONS.collapse, label: KIT_COPY.leaveFullScreen },
} as const

function SheetBody({ onClose, head, isWide = false, titleId, children }: SheetBodyProps) {
  // Each opening starts at the dialog's own size, since the body mounts as the sheet opens.
  const [isFull, setIsFull] = useState(false)
  const look = isFull ? SIZE_LOOKS.full : SIZE_LOOKS.framed
  return (
    <>
      <button
        aria-label={KIT_COPY.close}
        className={styles.scrim}
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <section className={classNames([styles.sheet, isWide && styles.wide, isFull && styles.full])}>
        <span className={styles.grabber} />
        <header className={classNames([styles.header, head.cover !== undefined && styles.led])}>
          {head.cover !== undefined && (
            <AlbumArt cover={head.cover} radius={RADII.thumb} size={SIZES.sheetArt} />
          )}
          <div className={styles.headerText}>
            <h2 className={styles.title} id={titleId}>
              {head.title}
            </h2>
            {head.subtitle !== undefined && <p className={styles.subtitle}>{head.subtitle}</p>}
          </div>
          <div className={styles.controls}>
            <span className={styles.size}>
              <IconButton
                color={COLORS.text2}
                icon={look.icon}
                isSelected={isFull}
                label={look.label}
                onPress={() => setIsFull(!isFull)}
                size={SIZES.smallButton}
                variant={ICON_BUTTON_VARIANTS.filled}
              />
            </span>
            <IconButton
              color={COLORS.text2}
              icon={WREN_ICONS.close}
              label={KIT_COPY.close}
              onPress={onClose}
              size={SIZES.smallButton}
              variant={ICON_BUTTON_VARIANTS.filled}
            />
          </div>
        </header>
        {children}
      </section>
    </>
  )
}

/**
 * A sheet over a scrim: a head naming what it is about, and its actions. Under `48rem` it rises
 * from the bottom, with a grabber, as the apps' does; from there it is a centred dialog as wide
 * as a share of the window, which its size button takes to the whole window and back. It goes
 * with a press on the scrim, Escape or Close; it has no Cancel. It rises in about a third of a
 * second, or at once for a listener who asked for less motion.
 */
export function BottomSheet({ isOpen, onClose, head, isWide, children }: BottomSheetProps) {
  const { ref, onCancel } = useModalDialog({ isOpen, onClose })
  const titleId = useId()
  return (
    <dialog aria-labelledby={titleId} className={styles.dialog} onCancel={onCancel} ref={ref}>
      {isOpen && (
        <SheetBody head={head} isWide={isWide} onClose={onClose} titleId={titleId}>
          {children}
        </SheetBody>
      )}
    </dialog>
  )
}
