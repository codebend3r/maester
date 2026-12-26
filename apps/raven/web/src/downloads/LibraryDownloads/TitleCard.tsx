import {
  cardMarkOf,
  DOWNLOAD_KINDS,
  type DownloadView,
  downloadedEpisodeOf,
  isMusicGroup,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type ComponentType, useId } from 'react'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import { type RowPlay, useRowAction } from '@/downloads/DownloadsPage/rowActions'
import { useGroupPlay } from '@/downloads/DownloadsPage/useGroupPlay'
import { FileLine, PlayTitle, TitleHead } from '@/downloads/LibraryDownloads/cardFaces'
import { DeletableItem } from '@/downloads/LibraryDownloads/DeletableItem'
import type { DownloadedTitle } from '@/downloads/LibraryDownloads/downloadedTitles'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { COMMON_COPY } from '@/lib/copy'

type FileRowProps = {
  view: DownloadView
  play: RowPlay
  // Where the file stands in its title: "S3.E1", or a track's number.
  mark: string | null
  name: string
  // The file is gone with its buttons, so the section takes the focus.
  onDeleted: () => void
}

// One file under its title: its place, its name, its size, Play and Delete.
const FileRow = ({ view, play, mark, name, onDeleted }: FileRowProps) => {
  const { hasAction, act } = useRowAction({ view, play })
  return (
    <DeletableItem view={view} className={styles.file} onDeleted={onDeleted}>
      {(deleteButton) => (
        <FileLine mark={mark} name={name} size={view.size}>
          {hasAction && (
            <Button
              tone={BUTTON_TONES.ghost}
              icon="play"
              aria-label={DOWNLOAD_ROW_COPY.actionLabel({
                action: COMMON_COPY.play,
                label: view.label,
              })}
              onClick={act}
            />
          )}
          {deleteButton}
        </FileLine>
      )}
    </DeletableItem>
  )
}

type TitleCardProps = { title: DownloadedTitle; onDeleted: () => void }

type CardProps = TitleCardProps & { first: DownloadView }

// A movie: its one file is the card, so its Delete stands beside its Play.
const LoneCard = ({ title, first, onDeleted }: CardProps) => {
  const headingId = useId()
  const { playOf } = useGroupPlay(title)
  const { hasAction, act } = useRowAction({ view: first, play: playOf(first) })
  return (
    <DeletableItem
      view={first}
      className={styles.card}
      labelledBy={headingId}
      onDeleted={onDeleted}
    >
      {(deleteButton) => (
        <TitleHead title={title} first={first} headingId={headingId}>
          {hasAction && <PlayTitle title={title} onPlay={act} />}
          {deleteButton}
        </TitleHead>
      )}
    </DeletableItem>
  )
}

type FileWordsOfProps = { view: DownloadView; index: number }

// An album's track wears its own number, whichever of them are kept; any other file, its place in the list.
const numberOf = ({ view, index }: FileWordsOfProps): number =>
  (view.group.kind === DOWNLOAD_KINDS.album ? view.track?.number : null) ?? index + 1

// What a file's row says: an episode's place and name, or a track's or a film's number and label.
const fileWordsOf = ({ view, index }: FileWordsOfProps) => {
  const episode = downloadedEpisodeOf(view)
  return episode === null
    ? { mark: String(numberOf({ view, index })), name: view.label }
    : { mark: cardMarkOf(episode), name: episode.name }
}

// A season, an album, a playlist or a saga: Play for all of it, over a row a file.
const ListedCard = ({ title, first, onDeleted }: CardProps) => {
  const headingId = useId()
  const { playOf, playAll } = useGroupPlay(title)
  const { hasAction, act } = useRowAction({ view: first, play: playOf(first) })
  // Any track that can play offers all of it, the first one or not.
  const onPlay = playAll ?? (hasAction ? act : null)
  return (
    <li className={styles.card} aria-labelledby={headingId}>
      <TitleHead title={title} first={first} headingId={headingId}>
        {onPlay !== null && <PlayTitle title={title} onPlay={onPlay} />}
      </TitleHead>
      <ul className={styles.files}>
        {title.views.map((view, index) => (
          <FileRow
            key={view.downloadId}
            view={view}
            play={playOf(view)}
            onDeleted={onDeleted}
            {...fileWordsOf({ view, index })}
          />
        ))}
      </ul>
    </li>
  )
}

const CARD_KINDS = { lone: 'lone', listed: 'listed' } as const

type CardKind = (typeof CARD_KINDS)[keyof typeof CARD_KINDS]

const CARDS = {
  [CARD_KINDS.lone]: LoneCard,
  [CARD_KINDS.listed]: ListedCard,
} as const satisfies Record<CardKind, ComponentType<CardProps>>

// A season's and an album's files are listed however few; a movie is its one file.
const cardKindOf = ({ group, season, views }: DownloadedTitle): CardKind =>
  isMusicGroup(group) || season !== null || views.length > 1 ? CARD_KINDS.listed : CARD_KINDS.lone

// One title's downloads: a movie, a season with its episodes, or an album with its tracks.
export const TitleCard = ({ title, onDeleted }: TitleCardProps) => {
  const Card = CARDS[cardKindOf(title)]
  const [first] = title.views
  return first !== undefined && <Card title={title} first={first} onDeleted={onDeleted} />
}
