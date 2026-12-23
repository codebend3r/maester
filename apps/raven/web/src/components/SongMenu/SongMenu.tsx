import { KEYS, RADIO_SEED_KINDS, type Track, songRepeatOf } from '@raven/core'
import { BUTTON_TONES, Button, Icon, type IconName } from '@raven/ui'
import { useAudioQueue } from '@raven/ui/headless'
import {
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { AddToPlaylistDialog } from '@/components/AddToPlaylistDialog/AddToPlaylistDialog'
import { MODAL_WIDTHS, ModalFrame } from '@/components/Modal/Modal'
import { RepeatChoice } from '@/components/RepeatChoice/RepeatChoice'
import { SONG_MENU_COPY } from '@/components/SongMenu/copy'
import styles from '@/components/SongMenu/SongMenu.module.scss'
import { START_RADIO_COPY } from '@/components/StartRadio/copy'
import { useStartRadio } from '@/components/StartRadio/useStartRadio'
import { COMMON_COPY } from '@/lib/copy'
import { useBackdropClose } from '@/lib/useBackdropClose'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useMenu } from '@/lib/useMenu'
import { useModal } from '@/lib/useModal'

// Where the menu is a sheet at the foot, under the thumb: the width the song rows fold at.
const PHONE_SCREEN = '(max-width: 40rem)'

type ItemProps = { icon: IconName; label: string; onClick: () => void }

const Item = ({ icon, label, onClick }: ItemProps) => (
  <button type="button" className={styles.item} onClick={onClick}>
    <Icon name={icon} size={18} />
    {label}
  </button>
)

type MenuViewProps = {
  id: string
  track: Track
  // Whether it opens over its button, where there is no room under it.
  isAbove: boolean
  onClose: () => void
  children: ReactNode
}

// The menu hanging from its button, with the focus on its first line.
const MenuPopover = ({ id, track, isAbove, onClose, children }: MenuViewProps) => {
  const panel = useRef<HTMLDialogElement>(null)
  useEffect(() => panel.current?.querySelector('button')?.focus(), [])
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== KEYS.escape) return
    event.preventDefault()
    onClose()
  }
  return (
    <dialog
      ref={panel}
      id={id}
      open
      aria-label={SONG_MENU_COPY.more(track.title)}
      className={styles.popover}
      data-above={isAbove}
      onKeyDown={onKeyDown}
    >
      {children}
    </dialog>
  )
}

// The menu as a modal sheet at the foot of a phone, under the song's name.
const MenuSheet = ({ id, track, onClose, children }: MenuViewProps) => {
  const modal = useModal()
  useBackdropClose(modal.dialog)
  return (
    <ModalFrame
      modal={modal}
      width={MODAL_WIDTHS.compact}
      className={styles.sheet}
      title={track.title}
      onClose={onClose}
    >
      <div id={id} className={styles.sheetBody}>
        {children}
      </div>
    </ModalFrame>
  )
}

const MENU_VIEW_KEYS = { popover: 'popover', sheet: 'sheet' } as const
type MenuViewKey = (typeof MENU_VIEW_KEYS)[keyof typeof MENU_VIEW_KEYS]

const MENU_VIEWS = {
  [MENU_VIEW_KEYS.popover]: MenuPopover,
  [MENU_VIEW_KEYS.sheet]: MenuSheet,
} as const satisfies Record<MenuViewKey, ComponentType<MenuViewProps>>

type SongMenuProps = {
  track: Track
  // Whether it offers Add to playlist; off where a button of its own stands beside it.
  hasPlaylist?: boolean
}

/**
 * A song's ⋮ menu: Start radio, Add to playlist, and whether the song plays again when it ends.
 * It hangs from its button, over it in the lower half of the window, clear of the mini player;
 * on a phone it is a sheet at the foot. A pick of repeat leaves it open, as it may be stepped;
 * the rest close it, as do Escape, a press elsewhere and the focus leaving.
 */
export const SongMenu = ({ track, hasPlaylist = true }: SongMenuProps) => {
  const id = useId()
  const { isOpen, toggle, close, root, trigger } = useMenu()
  const isPhone = useMediaQuery(PHONE_SCREEN)
  const [isAbove, setAbove] = useState(false)
  const [isAdding, setAdding] = useState(false)
  const radio = useStartRadio({ seed: { kind: RADIO_SEED_KINDS.track, id: track.id } })
  const repeat = useAudioQueue((store) => songRepeatOf({ marks: store.marks, id: track.id }))
  const setSongRepeat = useAudioQueue((store) => store.setSongRepeat)
  const View = MENU_VIEWS[isPhone ? MENU_VIEW_KEYS.sheet : MENU_VIEW_KEYS.popover]
  const closeToTrigger = () => close({ refocus: true })

  // Which way it opens is read off the button as it is pressed.
  const toggleMenu = () => {
    const middle = window.innerHeight / 2
    setAbove((trigger.current?.getBoundingClientRect().top ?? 0) > middle)
    toggle()
  }

  // A press on the menu's own ground takes the focus nowhere, and is not a way out.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const { relatedTarget } = event
    if (!isOpen || relatedTarget === null || event.currentTarget.contains(relatedTarget)) return
    close({ refocus: false })
  }

  return (
    <div ref={root} className={styles.menu} onBlur={onBlur}>
      <Button
        ref={trigger}
        tone={BUTTON_TONES.ghost}
        icon="more"
        aria-label={SONG_MENU_COPY.more(track.title)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={toggleMenu}
      />
      {isOpen && (
        <View id={id} track={track} isAbove={isAbove} onClose={closeToTrigger}>
          <Item
            icon="headphones"
            label={START_RADIO_COPY.startRadio}
            onClick={() => {
              radio.mutate()
              closeToTrigger()
            }}
          />
          {hasPlaylist && (
            <Item
              icon="list"
              label={COMMON_COPY.addToPlaylist}
              onClick={() => {
                closeToTrigger()
                setAdding(true)
              }}
            />
          )}
          <div className={styles.repeat}>
            <RepeatChoice
              label={SONG_MENU_COPY.repeat}
              repeat={repeat}
              onPick={(picked) => setSongRepeat({ id: track.id, repeat: picked })}
            />
          </div>
        </View>
      )}
      {isAdding && <AddToPlaylistDialog tracks={[track]} onClose={() => setAdding(false)} />}
    </div>
  )
}
