import { useQuery } from '@tanstack/react-query'
import { KINDS, type LibraryKind, METADATA_SERVICE_STATES, isLibraryKind } from '@raven/core'
import { type ComponentType, useId } from 'react'
import { EnvNote, SERVICE_STATES, type ServiceState } from '@/components/LibraryDialog/EnvNote'
import { LIBRARY_DIALOG_COPY } from '@/components/LibraryDialog/copy'
import styles from '@/components/LibraryDialog/LibraryDialog.module.scss'
import { metadataHealthQuery } from '@/lib/queries'

const TMDB_HINTS = {
  [SERVICE_STATES.off]: () => (
    <EnvNote name={LIBRARY_DIALOG_COPY.tmdbToken}>{LIBRARY_DIALOG_COPY.tmdbOff}</EnvNote>
  ),
  [SERVICE_STATES.on]: () => LIBRARY_DIALOG_COPY.tmdbOn,
} as const satisfies Record<ServiceState, ComponentType>

type LibraryKindFieldsProps = {
  kind: LibraryKind
  onPick: (kind: LibraryKind) => void
}

// The library's type, a radio each, with what TMDB and the AI lookup need said under them.
export const LibraryKindFields = ({ kind, onPick }: LibraryKindFieldsProps) => {
  const id = useId()
  const metadata = useQuery(metadataHealthQuery)
  // `off` is exactly "no key": a key that fails is the health check's to report.
  const isAiOff = (metadata.data?.ai ?? null) === METADATA_SERVICE_STATES.off
  const TmdbHint =
    TMDB_HINTS[
      (metadata.data?.tmdb ?? null) === METADATA_SERVICE_STATES.off
        ? SERVICE_STATES.off
        : SERVICE_STATES.on
    ]
  return (
    <fieldset
      className={styles.group}
      aria-describedby={isAiOff ? `${id}-hint ${id}-ai-hint` : `${id}-hint`}
    >
      <legend>{LIBRARY_DIALOG_COPY.type}</legend>
      <div className={styles.kinds}>
        {isLibraryKind.values.map((option) => (
          <div key={option} className={styles.kind}>
            <input
              id={`${id}-${option}`}
              type="radio"
              name={id}
              value={option}
              checked={kind === option}
              onChange={() => onPick(option)}
            />
            <label htmlFor={`${id}-${option}`}>{KINDS[option].label}</label>
          </div>
        ))}
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        <TmdbHint /> {LIBRARY_DIALOG_COPY.audioKinds}
      </p>
      {isAiOff && (
        <p id={`${id}-ai-hint`} className={styles.hint}>
          <EnvNote name={LIBRARY_DIALOG_COPY.anthropicKey}>{LIBRARY_DIALOG_COPY.aiOff}</EnvNote>
        </p>
      )}
    </fieldset>
  )
}
