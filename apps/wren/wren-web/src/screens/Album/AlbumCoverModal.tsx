import { classNames } from '@raven/ui/headless'
import { ALBUM_COPY, WREN_ICONS } from '@raven/wren'
import {
  type AlbumCoverPicker,
  type PickerState,
  PICKER_STATES,
  useAlbumCoverPicker,
} from '@raven/wren-data'
import type { ComponentType, ReactNode } from 'react'
import { LoadingMark } from '@/components/LoadingMark/LoadingMark'
import { Notice } from '@/components/Notice/Notice'
import { api } from '@/lib/api'
import { queries } from '@/lib/queries'
import { useCovers } from '@/music/useCovers'
import styles from '@/screens/Album/AlbumCoverModal.module.scss'
import { SIZES } from '@/theme/tokens'
import { BottomSheet } from '@/ui/BottomSheet/BottomSheet'
import { WrenIcon } from '@/ui/WrenIcon/WrenIcon'

type PickerViewProps = AlbumCoverPicker & { albumId: number }

function PickerLoading() {
  return <LoadingMark label={ALBUM_COPY.coverLoading} size={SIZES.loadingMark} />
}

function PickerFailed() {
  return <Notice text={ALBUM_COPY.coverFailed} />
}

type OptionProps = Pick<AlbumCoverPicker, 'isChoosing' | 'onChoose'> & {
  // The option's key, or null for the best automatic cover.
  optionKey: string | null
  isWorn: boolean
  // What it is called aloud where what it draws does not say it all.
  label?: string
  children: ReactNode
}

// One choice in the grid, marked while it is the one worn.
function Option({ optionKey, isWorn, isChoosing, onChoose, label, children }: OptionProps) {
  return (
    <li className={styles.cell}>
      <button
        aria-label={label}
        aria-pressed={isWorn}
        className={classNames([styles.option, isWorn && styles.worn])}
        disabled={isChoosing}
        onClick={() => onChoose(optionKey)}
        type="button"
      >
        {children}
      </button>
    </li>
  )
}

function PickerReady({ albumId, isBestWorn, choices, ...choosing }: PickerViewProps) {
  const { coverOptionOf } = useCovers()
  return (
    <>
      <p className={styles.note}>{ALBUM_COPY.coverNote}</p>
      <ul aria-label={ALBUM_COPY.coverTitle} className={styles.grid}>
        <Option {...choosing} isWorn={isBestWorn} optionKey={null}>
          <span className={styles.plain}>
            <WrenIcon name={WREN_ICONS.image} />
            <span>{ALBUM_COPY.coverBest}</span>
          </span>
        </Option>
        {choices.map(({ option, isWorn, label }) => {
          const picture = coverOptionOf({ albumId, key: option.key })
          return (
            <Option
              {...choosing}
              isWorn={isWorn}
              key={option.key}
              label={label}
              optionKey={option.key}
            >
              <span className={styles.frame}>
                {picture !== null && (
                  <img
                    alt=""
                    className={styles.picture}
                    decoding="async"
                    loading="lazy"
                    src={picture.src}
                  />
                )}
                {isWorn && <span className={styles.badge}>{ALBUM_COPY.coverWorn}</span>}
              </span>
              <span className={styles.kind}>{ALBUM_COPY.coverKind(option.kind)}</span>
              <span className={styles.facts}>{ALBUM_COPY.coverSize(option)}</span>
              {!option.isClean && (
                <span className={styles.facts}>{ALBUM_COPY.coverPassedOver}</span>
              )}
            </Option>
          )
        })}
      </ul>
      {choices.length === 0 && <Notice text={ALBUM_COPY.coverEmpty} />}
    </>
  )
}

const PICKER_VIEWS = {
  [PICKER_STATES.loading]: PickerLoading,
  [PICKER_STATES.failed]: PickerFailed,
  [PICKER_STATES.ready]: PickerReady,
} as const satisfies Record<PickerState, ComponentType<PickerViewProps>>

type PickerProps = { albumId: number; onClose: () => void }

// The options, asked for while the sheet is up, and the choice sent when one is pressed.
function Picker({ albumId, onClose }: PickerProps) {
  const { state, ...picker } = useAlbumCoverPicker({ api, queries, albumId, onDone: onClose })
  const View = PICKER_VIEWS[state]
  return <View {...picker} albumId={albumId} />
}

type AlbumCoverModalProps = {
  albumId: number
  albumTitle: string
  isOpen: boolean
  onClose: () => void
}

/**
 * The owner's way to choose an album's cover: every picture Raven found for it in a grid, each
 * with where it comes from and its size, the one in use marked and the ones the automatic choice
 * passes over said so. A press on one sets it and closes the modal; Best automatic cover goes
 * back to the biggest one with nothing on the artwork.
 */
export function AlbumCoverModal({ albumId, albumTitle, isOpen, onClose }: AlbumCoverModalProps) {
  return (
    <BottomSheet
      head={{ title: ALBUM_COPY.coverTitle, subtitle: albumTitle }}
      isOpen={isOpen}
      isWide
      onClose={onClose}
    >
      <Picker albumId={albumId} onClose={onClose} />
    </BottomSheet>
  )
}
