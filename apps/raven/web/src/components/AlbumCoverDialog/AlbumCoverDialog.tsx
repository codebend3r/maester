import { useQuery } from '@tanstack/react-query'
import type { AlbumCoverOption, AlbumCoverOptions, AlbumSummary } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { useChooseAlbumCover } from '@raven/ui/headless'
import { messageOf } from '@shared/http'
import { type ComponentType, useState } from 'react'
import { ALERT_TONES, Alert } from '@/components/Alert/Alert'
import { ALBUM_COVER_DIALOG_COPY } from '@/components/AlbumCoverDialog/copy'
import styles from '@/components/AlbumCoverDialog/AlbumCoverDialog.module.scss'
import { MODAL_WIDTHS, Modal } from '@/components/Modal/Modal'
import { RavenLoader } from '@/components/RavenLoader/RavenLoader'
import { api } from '@/lib/api'
import { COMMON_COPY } from '@/lib/copy'
import { albumCoversQuery } from '@/lib/queries'

// What the dialog shows: the Raven while the covers are gathered, why they could not be, that there are none, or the covers.
const COVER_STATES = {
  loading: 'loading',
  failed: 'failed',
  empty: 'empty',
  listed: 'listed',
} as const

type CoverState = (typeof COVER_STATES)[keyof typeof COVER_STATES]

type CoverViewProps = {
  albumId: number
  // The covers once listed; none while they are gathered or when they could not be.
  covers: AlbumCoverOptions
  // Why the covers could not be listed; read only once they could not.
  error: string
  isBusy: boolean
  onChoose: (key: string | null) => void
}

const NO_COVERS: AlbumCoverOptions = { options: [], current: null, best: null, isChosen: false }

type CoverStateOfProps = { covers: AlbumCoverOptions | undefined; isError: boolean }

// Covers already listed stay up through a failed refetch; with none yet, the query's state says what shows.
const coverStateOf = ({ covers, isError }: CoverStateOfProps): CoverState => {
  if (covers !== undefined)
    return covers.options.length === 0 ? COVER_STATES.empty : COVER_STATES.listed
  return isError ? COVER_STATES.failed : COVER_STATES.loading
}

const CoverLoading = () => (
  <div className={styles.loading}>
    <RavenLoader label={ALBUM_COVER_DIALOG_COPY.gathering} />
  </div>
)

type CoverFailedProps = CoverViewProps

const CoverFailed = ({ error }: CoverFailedProps) => (
  <Alert tone={ALERT_TONES.error}>{ALBUM_COVER_DIALOG_COPY.failed(error)}</Alert>
)

const CoverEmpty = () => <p className={styles.hint}>{ALBUM_COVER_DIALOG_COPY.none}</p>

// Where a cover comes from and how big it is, as its caption reads.
const describe = (option: AlbumCoverOption): string =>
  [
    ALBUM_COVER_DIALOG_COPY.kinds[option.kind],
    option.width !== null && option.height !== null
      ? ALBUM_COVER_DIALOG_COPY.size({ width: option.width, height: option.height })
      : ALBUM_COVER_DIALOG_COPY.unknownSize,
  ].join(COMMON_COPY.listSeparator)

type CoverOptionProps = {
  albumId: number
  option: AlbumCoverOption
  isCurrent: boolean
  isBest: boolean
  isBusy: boolean
  onChoose: () => void
}

const CoverOption = ({
  albumId,
  option,
  isCurrent,
  isBest,
  isBusy,
  onChoose,
}: CoverOptionProps) => {
  const description = describe(option)
  const marks = [
    ...(isCurrent ? [ALBUM_COVER_DIALOG_COPY.current] : []),
    ...(isBest ? [ALBUM_COVER_DIALOG_COPY.best] : []),
    ...(option.isClean ? [] : [ALBUM_COVER_DIALOG_COPY.passedOver]),
  ]
  return (
    <li className={styles.item}>
      <button
        type="button"
        className={styles.option}
        aria-pressed={isCurrent}
        aria-label={ALBUM_COVER_DIALOG_COPY.optionLabel({ description, marks })}
        disabled={isBusy || isCurrent}
        onClick={onChoose}
      >
        <img
          src={api.albumCoverOptionUrl({ albumId, key: option.key })}
          alt=""
          loading="lazy"
          decoding="async"
        />
        <span className={styles.caption}>{description}</span>
        {marks.map((mark) => (
          <span key={mark} className={styles.mark}>
            {mark}
          </span>
        ))}
      </button>
    </li>
  )
}

type CoverListProps = CoverViewProps

const CoverList = ({ albumId, covers, isBusy, onChoose }: CoverListProps) => (
  <>
    <p className={styles.hint}>
      {covers.isChosen ? ALBUM_COVER_DIALOG_COPY.chosenHint : ALBUM_COVER_DIALOG_COPY.automaticHint}
    </p>
    <Button
      tone={BUTTON_TONES.quiet}
      icon="wand"
      className={styles.best}
      disabled={isBusy}
      onClick={() => onChoose(null)}
    >
      {ALBUM_COVER_DIALOG_COPY.backToBest}
    </Button>
    <ul className={styles.options}>
      {covers.options.map((option) => (
        <CoverOption
          key={option.key}
          albumId={albumId}
          option={option}
          isCurrent={option.key === covers.current}
          isBest={option.key === covers.best}
          isBusy={isBusy}
          onChoose={() => onChoose(option.key)}
        />
      ))}
    </ul>
  </>
)

const COVER_VIEWS = {
  [COVER_STATES.loading]: CoverLoading,
  [COVER_STATES.failed]: CoverFailed,
  [COVER_STATES.empty]: CoverEmpty,
  [COVER_STATES.listed]: CoverList,
} as const satisfies Record<CoverState, ComponentType<CoverViewProps>>

type AlbumCoverDialogProps = {
  album: Pick<AlbumSummary, 'id'>
  onClose: () => void
}

/**
 * Choose cover, for whoever manages the library: every picture the album
 * could wear, from its folder, its files and the Cover Art Archive, each
 * with where it comes from and its size, the one worn and the automatic
 * pick marked, and the ones the pick passes over said so. A pick closes
 * the dialog, and the album's page draws the new cover.
 */
export const AlbumCoverDialog = ({ album, onClose }: AlbumCoverDialogProps) => {
  const covers = useQuery(albumCoversQuery(album.id))
  const [failure, setFailure] = useState<string | null>(null)
  const choose = useChooseAlbumCover({
    api,
    albumId: album.id,
    onChosen: onClose,
    onFailure: (error) => setFailure(messageOf(error)),
  })
  const View = COVER_VIEWS[coverStateOf({ covers: covers.data, isError: covers.isError })]

  return (
    <Modal title={ALBUM_COVER_DIALOG_COPY.title} onClose={onClose} width={MODAL_WIDTHS.wide}>
      <div className={styles.body}>
        {failure !== null && (
          <Alert tone={ALERT_TONES.error}>{ALBUM_COVER_DIALOG_COPY.couldNotChange(failure)}</Alert>
        )}
        <View
          albumId={album.id}
          covers={covers.data ?? NO_COVERS}
          error={covers.error?.message ?? ''}
          isBusy={choose.isPending}
          onChoose={(key) => {
            setFailure(null)
            choose.mutate(key)
          }}
        />
      </div>
    </Modal>
  )
}
