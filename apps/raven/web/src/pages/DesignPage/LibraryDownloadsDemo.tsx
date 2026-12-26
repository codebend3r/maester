import { cardMarkOf } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { useId } from 'react'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import {
  FileLine,
  PlayTitle,
  TitleHead,
  UnderwayFace,
} from '@/downloads/LibraryDownloads/cardFaces'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { DESIGN_COPY } from '@/pages/DesignPage/copy'
import {
  SAMPLE_DOWNLOADED_EPISODES,
  SAMPLE_DOWNLOADED_MOVIE,
  SAMPLE_DOWNLOADED_SEASON,
  SAMPLE_UNDERWAY,
} from '@/pages/DesignPage/downloadSamples'

const COPY = DESIGN_COPY.components

const noop = () => undefined

type DeleteProps = { label: string }

const Delete = ({ label }: DeleteProps) => (
  <Button
    tone={BUTTON_TONES.ghost}
    icon="trash"
    aria-label={DOWNLOAD_ROW_COPY.deleteLabel(label)}
    onClick={noop}
  />
)

// A library's downloads as its own page draws them, with buttons that do nothing here.
export const LibraryDownloadsDemo = () => {
  const lineId = useId()
  const movieId = useId()
  const seasonId = useId()
  const [movie] = SAMPLE_DOWNLOADED_MOVIE.views
  const [episode] = SAMPLE_DOWNLOADED_SEASON.views
  return (
    <ul className={styles.cards} aria-label={COPY.libraryDownloadsCards}>
      <li className={styles.card}>
        <UnderwayFace
          view={SAMPLE_UNDERWAY}
          lineId={lineId}
          standing={<span>{COPY.standing}</span>}
        >
          <Button
            tone={BUTTON_TONES.ghost}
            icon="pause"
            aria-label={DOWNLOAD_ROW_COPY.actionLabel({
              action: COMMON_COPY.pause,
              label: SAMPLE_UNDERWAY.label,
            })}
            onClick={noop}
          />
          <Delete label={SAMPLE_UNDERWAY.label} />
        </UnderwayFace>
      </li>
      {movie !== undefined && (
        <li className={styles.card} aria-labelledby={movieId}>
          <TitleHead title={SAMPLE_DOWNLOADED_MOVIE} first={movie} headingId={movieId}>
            <PlayTitle title={SAMPLE_DOWNLOADED_MOVIE} onPlay={noop} />
            <Delete label={movie.label} />
          </TitleHead>
        </li>
      )}
      {episode !== undefined && (
        <li className={styles.card} aria-labelledby={seasonId}>
          <TitleHead title={SAMPLE_DOWNLOADED_SEASON} first={episode} headingId={seasonId}>
            <PlayTitle title={SAMPLE_DOWNLOADED_SEASON} onPlay={noop} />
          </TitleHead>
          <ul className={styles.files}>
            {SAMPLE_DOWNLOADED_EPISODES.map(({ place, name, view }) => (
              <li key={view.downloadId} className={styles.file}>
                <FileLine mark={cardMarkOf(place)} name={name} size={view.size}>
                  <Button
                    tone={BUTTON_TONES.ghost}
                    icon="play"
                    aria-label={DOWNLOAD_ROW_COPY.actionLabel({
                      action: COMMON_COPY.play,
                      label: view.label,
                    })}
                    onClick={noop}
                  />
                  <Delete label={view.label} />
                </FileLine>
              </li>
            ))}
          </ul>
        </li>
      )}
    </ul>
  )
}
